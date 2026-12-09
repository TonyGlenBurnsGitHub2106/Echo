package com.echo

import spock.lang.Unroll

import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.nio.file.Path

/** Story 7043 (Echo): the Reading Nook -- Inbox, Notifications, Archive, as files in folders. */
class ReadingNookServiceSpec extends EchoSpockBaseSpec {

    Path tmp
    ReadingNookService nook

    def setup() {
        tmp = Files.createTempDirectory('echo-nook-spec')
        nook = new ReadingNookService(tmp.toString())
    }

    def "write should save a Markdown note with its title, from line and body, and list it in its nook"() {

        when:
        ReadingNookService.NookFile f = nook.write('notifications', ' Update Echo set changes aside ', 'Two files.', 'Update Echo')

        then:
        f.view() == 'notifications'
        f.title() == 'Update Echo set changes aside'
        f.name() ==~ /\d{4}-\d{2}-\d{2}-\d{6}-update-echo-set-changes-aside\.md/
        f.text()
        String md = Files.readString(tmp.resolve('reading-nook/notifications/' + f.name()), StandardCharsets.UTF_8)
        md.startsWith('# Update Echo set changes aside\n*From Update Echo - ')
        md.contains('Two files.')
        nook.list('notifications')*.name() == [f.name()]
        nook.counts() == [inbox: 0, notifications: 1, archive: 0]
    }

    def "a nook that has no folder yet should list nothing and count zero"() {

        expect:
        nook.list('inbox').isEmpty()
        nook.count('archive') == 0
    }

    def "move should take a file to another nook, and a second file of the same name gets a number"() {

        given:
        Path inbox = Files.createDirectories(tmp.resolve('reading-nook/inbox'))
        Path archive = Files.createDirectories(tmp.resolve('reading-nook/archive'))
        Files.writeString(inbox.resolve('a.txt'), 'new')
        Files.writeString(archive.resolve('a.txt'), 'old')

        when:
        ReadingNookService.NookFile moved = nook.move('inbox', 'a.txt', 'archive')

        then:
        moved.view() == 'archive'
        moved.name() == 'a (2).txt'
        !Files.exists(inbox.resolve('a.txt'))
        Files.readString(archive.resolve('a (2).txt')) == 'new'
        Files.readString(archive.resolve('a.txt')) == 'old'
    }

    def "delete should move the file to the trash, never off the disk"() {

        given:
        Path inbox = Files.createDirectories(tmp.resolve('reading-nook/inbox'))
        Files.writeString(inbox.resolve('gone.md'), '# Gone')

        when:
        nook.delete('inbox', 'gone.md')

        then:
        !Files.exists(inbox.resolve('gone.md'))
        Files.readString(tmp.resolve('reading-nook/trash/gone.md')) == '# Gone'
        nook.count('inbox') == 0
    }

    def "archiveAll should move every notification to Archive and answer how many"() {

        given:
        nook.write('notifications', 'One', '', null)
        nook.write('notifications', 'Two', '', null)

        when:
        int n = nook.archiveAll('notifications')

        then:
        n == 2
        nook.count('notifications') == 0
        nook.count('archive') == 2
    }

    @Unroll
    def "a file name #scenario should be refused before anything is touched"() {

        given:
        Files.createDirectories(tmp.resolve('reading-nook/inbox'))
        Files.writeString(tmp.resolve('secret.txt'), 'outside')

        when:
        nook.text('inbox', name)

        then:
        thrown(IllegalArgumentException)

        where:
        scenario                     | name
        "that climbs out of the nook" | '../../secret.txt'
        "with a folder in it"         | 'sub/file.txt'
        "with a backslash"            | '..\\secret.txt'
        "that starts with a dot"      | '.hidden'
        "that is empty"               | ''
    }

    @Unroll
    def "a nook named #view should be refused (the nooks are Inbox, Notifications and Archive)"() {

        when:
        nook.list(view)

        then:
        IllegalArgumentException ex = thrown()
        ex.message.contains('Inbox, Notifications and Archive')

        where:
        view << ['trash', '..', 'drafts', '', null]
    }

    def "a file that is not there should be not found"() {

        given:
        Files.createDirectories(tmp.resolve('reading-nook/inbox'))

        when:
        nook.text('inbox', 'missing.md')

        then:
        thrown(SolutionNotFoundException)
    }

    def "upload should keep only a safe file name and refuse an empty file"() {

        when:
        ReadingNookService.NookFile f = nook.upload('inbox', 'C:\\Users\\x\\Report <final>.pdf', 3, new ByteArrayInputStream('pdf'.bytes))

        then:
        f.name() == 'Report _final_.pdf'
        !f.text()
        Files.readString(tmp.resolve('reading-nook/inbox/Report _final_.pdf')) == 'pdf'

        when:
        nook.upload('inbox', 'empty.txt', 0, new ByteArrayInputStream(new byte[0]))

        then:
        thrown(IllegalArgumentException)
    }

    def "text should refuse a file that is not text or Markdown"() {

        given:
        Path inbox = Files.createDirectories(tmp.resolve('reading-nook/inbox'))
        Files.write(inbox.resolve('pic.png'), [1, 2, 3] as byte[])

        when:
        nook.text('inbox', 'pic.png')

        then:
        IllegalArgumentException ex = thrown()
        ex.message.contains('Download it instead')
    }

    def "a Markdown file's title should be its first heading, other files' their name without the stamp"() {

        given:
        Path inbox = Files.createDirectories(tmp.resolve('reading-nook/inbox'))
        Files.writeString(inbox.resolve('2026-12-09-101500-x.md'), '# The real title\n\nbody')
        Files.writeString(inbox.resolve('2026-12-09-101500-plain-notes.txt'), 'hi')

        expect:
        nook.list('inbox').collect { it.title() }.toSet() == ['The real title', 'plain notes'] as Set
    }
}
