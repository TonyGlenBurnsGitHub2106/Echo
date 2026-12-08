package com.echo

import spock.lang.Unroll

/** Story 7015 (Echo): the release notes that travel inside the program. */
class ReleaseNotesSpec extends EchoSpockBaseSpec {

    def "parse should read each version's heading, date and notes, newest first"() {

        given:
        String text = '''# Echo release notes
<!-- a comment
## 9.9.9 (2000-01-01)
- not a note -->
## 1.9.0 (2026-11-13)
- Security fixes.
## 1.10.0 (2026-11-26)
- Daily Work.
- On Quick Launch.
'''

        when:
        ReleaseNotes notes = ReleaseNotes.parse(text)

        then:
        notes.versions()*.version() == ['1.10.0', '1.9.0']
        notes.versions()[0].date() == '2026-11-26'
        notes.versions()[0].notes() == ['Daily Work.', 'On Quick Launch.']
        notes.newest() == '1.10.0'
    }

    def "parse should give no versions for empty or null text"() {

        expect:
        ReleaseNotes.parse(text).versions().isEmpty()
        ReleaseNotes.parse(text).newest() == ''

        where:
        text << ['', null, '# just a title']
    }

    @Unroll
    def "compare should order #a and #b by their numbers"() {

        expect:
        Integer.signum(ReleaseNotes.compare(a, b)) == expected

        where:
        a        | b        | expected
        '1.9.0'  | '1.10.0' | -1
        '1.10.0' | '1.9.0'  | 1
        '1.35.0' | '1.35.0' | 0
        '1.35'   | '1.35.0' | 0
        '1.34.1' | '1.35.0' | -1
    }

    @Unroll
    def "isVersion should say #ok for '#v'"() {

        expect:
        ReleaseNotes.isVersion(v) == ok

        where:
        v        | ok
        '1.35.0' | true
        ' 1.2 '  | true
        'dev'    | false
        ''       | false
        null     | false
    }

    def "the notes shipped in Echo should have a dated section with notes for the version in pom.xml"() {

        given:
        String pom = new File('pom.xml').text
        String version = (pom =~ /(?s)<artifactId>echo<\/artifactId>.*?<version>([0-9.]+)<\/version>/)[0][1]

        when:
        ReleaseNotes notes = ReleaseNotes.load()

        then:
        notes.newest() == version
        notes.versions().every { it.date() ==~ /\d{4}-\d{2}-\d{2}/ && !it.notes().isEmpty() }
        notes.versions()*.version().toUnique().size() == notes.versions().size()
    }
}
