package com.echo

import java.nio.file.Files
import java.nio.file.Path
import java.util.jar.Attributes
import java.util.jar.JarOutputStream
import java.util.jar.Manifest

import spock.lang.TempDir

/** Story 7015 (Echo): which versions this Echo has run, so the release notes know what an update brought. */
class VersionHistorySpec extends EchoSpockBaseSpec {

    @TempDir Path home

    private VersionHistory history() { new VersionHistory(home.toString()) }

    private void previousJar(String name, String version) {
        Path dir = home.resolve('target/previous')
        Files.createDirectories(dir)
        Manifest m = new Manifest()
        m.mainAttributes.put(Attributes.Name.MANIFEST_VERSION, '1.0')
        if (version) m.mainAttributes.put(Attributes.Name.IMPLEMENTATION_VERSION, version)
        new JarOutputStream(Files.newOutputStream(dir.resolve(name)), m).close()
    }

    def "record should start the history with the running version on a fresh install"() {

        when:
        List<Map<String, Object>> runs = history().record('1.35.0')

        then:
        runs*.version == ['1.35.0']
        Files.isRegularFile(home.resolve('config/version-history.json'))
        history().previous('1.35.0') == null
    }

    def "record should add a version only when it differs from the last run"() {

        given:
        VersionHistory h = history()
        h.record('1.32.0')

        when:
        h.record('1.32.0')
        h.record('1.35.0')
        h.record('1.35.0')

        then:
        h.runs()*.version == ['1.32.0', '1.35.0']
        h.previous('1.35.0').version == '1.32.0'
        h.since('1.35.0') != ''
    }

    def "the first record should take the version before it from the program the last update put aside"() {

        given:
        previousJar('echo-20261201-100000.jar', '1.30.0')
        previousJar('echo-20261207-100000.jar', '1.34.0')
        Files.setLastModifiedTime(home.resolve('target/previous/echo-20261201-100000.jar'), java.nio.file.attribute.FileTime.fromMillis(1000))

        when:
        history().record('1.35.0')

        then:
        history().runs()*.version == ['1.34.0', '1.35.0']
        history().previous('1.35.0').version == '1.34.0'
    }

    def "a put-aside program that did not start, or has no version, should be passed over"() {

        given:
        previousJar('echo-1.36.0-did-not-start-x.jar', '1.36.0')
        previousJar('echo-nover.jar', null)

        when:
        history().record('1.35.0')

        then:
        history().runs()*.version == ['1.35.0']
    }

    def "a history file that cannot be read should count as no history and never throw"() {

        given:
        Files.createDirectories(home.resolve('config'))
        Files.writeString(home.resolve('config/version-history.json'), 'not json')

        when:
        List<Map<String, Object>> runs = history().record('1.35.0')

        then:
        runs*.version == ['1.35.0']
    }

    def "record should ignore something that is not a version"() {

        when:
        List<Map<String, Object>> runs = history().record('dev')

        then:
        runs.isEmpty()
        !Files.exists(home.resolve('config/version-history.json'))
    }
}
