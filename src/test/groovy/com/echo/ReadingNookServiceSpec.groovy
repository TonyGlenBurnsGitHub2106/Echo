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
        nook.counts() == [inbox: 0, notifications: 1, archive: 0, trash: 0]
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
    def "a nook named #view should be refused (no such nook, and no folder climbing)"() {

        when:
        nook.list(view)

        then:
        IllegalArgumentException ex = thrown()
        ex.message.contains('There is no nook named')

        where:
        view << ['..', 'drafts', 'reading-nook', '', null]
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

    // ---- Story 7047 ----

    def "the Trash should be a nook you can see, and Delete in the Trash should point to Empty Trash"() {

        given:
        nook.write('inbox', 'Old', 'x', null)
        String name = nook.list('inbox')[0].name()
        nook.delete('inbox', name)

        expect:
        nook.nooks()*.key() == ['inbox', 'notifications', 'archive', 'trash']
        nook.count('trash') == 1

        when:
        nook.delete('trash', name)

        then:
        IllegalArgumentException ex = thrown()
        ex.message.contains('Empty Trash')
    }

    def "rename should keep the extension and refuse a name already in the nook"() {

        given:
        Path inbox = Files.createDirectories(tmp.resolve('reading-nook/inbox'))
        Files.writeString(inbox.resolve('a.md'), '# A')
        Files.writeString(inbox.resolve('b.md'), '# B')

        when:
        ReadingNookService.NookFile f = nook.rename('inbox', 'a.md', 'Better name')

        then:
        f.name() == 'Better name.md'
        Files.exists(inbox.resolve('Better name.md'))

        when:
        nook.rename('inbox', 'Better name.md', 'b')

        then:
        thrown(IllegalArgumentException)
    }

    def "copy should leave the file where it was and add one to the other nook"() {

        given:
        Path inbox = Files.createDirectories(tmp.resolve('reading-nook/inbox'))
        Files.writeString(inbox.resolve('c.txt'), 'words')

        when:
        nook.copy('inbox', 'c.txt', 'archive')

        then:
        Files.exists(inbox.resolve('c.txt'))
        Files.readString(tmp.resolve('reading-nook/archive/c.txt')) == 'words'
    }

    def "saveText should rewrite a note and refuse a file that is not text"() {

        given:
        Path inbox = Files.createDirectories(tmp.resolve('reading-nook/inbox'))
        Files.writeString(inbox.resolve('n.md'), '# N\n\nold')
        Files.write(inbox.resolve('p.png'), [1] as byte[])

        when:
        nook.saveText('inbox', 'n.md', '# N\r\n\r\nnew words')

        then:
        Files.readString(inbox.resolve('n.md')) == '# N\n\nnew words'

        when:
        nook.saveText('inbox', 'p.png', 'x')

        then:
        thrown(IllegalArgumentException)
    }

    def "search should look through every nook, names and words, every word must match"() {

        given:
        nook.write('inbox', 'Budget plan', 'The quarterly numbers for the team.', null)
        nook.write('archive', 'Old minutes', 'Quarterly review notes.', null)
        nook.write('notifications', 'Unrelated', 'Nothing here.', null)

        expect:
        nook.search('quarterly')*.file()*.view().toSet() == ['inbox', 'archive'] as Set
        nook.search('quarterly team')*.file()*.title() == ['Budget plan']
        nook.search('budget')[0].file().title() == 'Budget plan'
        nook.search('quarterly team')[0].snippet().toLowerCase().contains('quarterly')
        nook.search('').isEmpty()
    }

    def "zip should hold every named file, each checked first"() {

        given:
        Path inbox = Files.createDirectories(tmp.resolve('reading-nook/inbox'))
        Files.writeString(inbox.resolve('one.txt'), '1')
        Files.writeString(inbox.resolve('two.txt'), '2')
        ByteArrayOutputStream out = new ByteArrayOutputStream()

        when:
        nook.zip('inbox', ['one.txt', 'two.txt'], out)
        java.util.zip.ZipInputStream z = new java.util.zip.ZipInputStream(new ByteArrayInputStream(out.toByteArray()))
        List<String> names = []
        for (java.util.zip.ZipEntry e = z.nextEntry; e != null; e = z.nextEntry) names << e.name

        then:
        names == ['one.txt', 'two.txt']
    }

    // ---- Story 7052: Resolve ----

    def "resolve should keep the file in its nook, mark it resolved, and take it out of the open count"() {

        given:
        Path inbox = Files.createDirectories(tmp.resolve('reading-nook/inbox'))
        Files.writeString(inbox.resolve('a.md'), '# A')
        Files.writeString(inbox.resolve('b.md'), '# B')

        when:
        ReadingNookService.NookFile f = nook.resolve('inbox', 'a.md', true)

        then:
        f.resolved()
        nook.list('inbox').collectEntries { [(it.name()): it.resolved()] } == ['a.md': true, 'b.md': false]
        nook.count('inbox') == 1
        Files.exists(inbox.resolve('a.md'))
    }

    def "the resolved list should never show up as a file, and cannot be opened"() {

        given:
        Path inbox = Files.createDirectories(tmp.resolve('reading-nook/inbox'))
        Files.writeString(inbox.resolve('a.md'), '# A')
        nook.resolve('inbox', 'a.md', true)

        when:
        nook.text('inbox', '.resolved')

        then:
        Files.exists(inbox.resolve('.resolved'))
        nook.list('inbox')*.name() == ['a.md']
        thrown(IllegalArgumentException)
    }

    def "reopening should bring a resolved file back into the open count"() {

        given:
        Path inbox = Files.createDirectories(tmp.resolve('reading-nook/inbox'))
        Files.writeString(inbox.resolve('a.md'), '# A')
        nook.resolve('inbox', 'a.md', true)

        when:
        ReadingNookService.NookFile f = nook.resolve('inbox', 'a.md', false)

        then:
        !f.resolved()
        nook.count('inbox') == 1
    }

    def "a resolved file should stay resolved through a move and a rename, but come back open from the Trash"() {

        given:
        Path inbox = Files.createDirectories(tmp.resolve('reading-nook/inbox'))
        Files.writeString(inbox.resolve('a.md'), '# A')
        nook.resolve('inbox', 'a.md', true)

        when:
        ReadingNookService.NookFile moved = nook.move('inbox', 'a.md', 'archive')
        ReadingNookService.NookFile renamed = nook.rename('archive', moved.name(), 'kept')
        nook.delete('archive', renamed.name())
        ReadingNookService.NookFile back = nook.move('trash', renamed.name(), 'inbox')

        then:
        moved.resolved()
        renamed.resolved()
        renamed.name() == 'kept.md'
        !back.resolved()
        nook.count('inbox') == 1
        !nook.resolvedIn(inbox).contains('a.md')
    }

    def "a file in the Trash cannot be resolved"() {

        given:
        Path trash = Files.createDirectories(tmp.resolve('reading-nook/trash'))
        Files.writeString(trash.resolve('t.md'), '# T')

        when:
        nook.resolve('trash', 't.md', true)

        then:
        IllegalArgumentException ex = thrown()
        ex.message.contains('Restore it first')
    }
}