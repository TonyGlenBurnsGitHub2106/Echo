package com.echo

import java.nio.file.Files
import java.nio.file.Path

import com.echo.DailyWorkFileModels.FileRow
import com.echo.DailyWorkFileModels.FileVersion

import spock.lang.TempDir
import spock.lang.Unroll

/**
 * Story 6949: the files on a Daily Work story, on disk, and the Daily Work files folder (a setting). Everything happens
 * inside a @TempDir. Tony: "We need a files tab also, much like solutions has, with the same features." and "We will need
 * a place to save the files, so this should be configurable." Opening Explorer is never exercised: it would start
 * explorer.exe on this machine.
 */
class DailyWorkFileServiceSpec extends spock.lang.Specification {

    @TempDir Path tmp

    DailyWorkFileRepository repo = Mock()
    DailyWorkFileService service
    Map<Integer, FileRow> rows = [:]
    String folderSetting = null

    def setup() {
        service = new DailyWorkFileService(repo, tmp.resolve('EchoFiles').toString(), '')
        repo.setting('FilesFolder') >> { folderSetting }
        repo.saveSetting('FilesFolder', _, _) >> { String k, String v, String by -> folderSetting = v }
        repo.find(_) >> { int id -> rows[id] }
    }

    private static FileRow row(int id, int entryId, String folder, String stored, String name = 'a.txt', int version = 1) {
        new FileRow(id, entryId, 'W-' + entryId, 'Title ' + id, name, folder, stored, 'text/plain', 3L, null, version, 'tony', 'tony', null, null)
    }

    private static List<String> tree(Path base) {
        if (!Files.exists(base)) return []
        Files.walk(base).filter { Path it -> Files.isRegularFile(it) }.collect { Path it -> base.relativize(it).toString().replace('\\', '/') }.sort()
    }

    private InputStream bytes(String s) { new ByteArrayInputStream(s.bytes) }

    // ---- the folder -------------------------------------------------------------------------------

    def "the folder should be a DailyWork folder inside the Echo files folder when nothing is set"() {

        expect:
        service.folder() == tmp.resolve('EchoFiles').resolve('DailyWork').toAbsolutePath().normalize()
        service.folderInfo() == [folder: service.folder().toString(), defaultFolder: service.folder().toString(), custom: false]
    }

    def "the property echo.dailywork.files.path should be the default when it is given"() {

        given:
        def s = new DailyWorkFileService(repo, tmp.resolve('EchoFiles').toString(), tmp.resolve('Elsewhere').toString())

        expect:
        s.folder() == tmp.resolve('Elsewhere').toAbsolutePath().normalize()
    }

    def "setFolder should make the folder, write its marker, save it and answer the new folder"() {

        given:
        Path alt = tmp.resolve('Alt').resolve('Daily Work Files')

        when:
        Map<String, Object> out = service.setFolder('  ' + alt + '  ', 'tony')

        then:
        Files.isDirectory(alt)
        Files.isRegularFile(alt.resolve(DailyWorkFileService.MARKER))
        folderSetting == alt.normalize().toString()
        out.folder == alt.normalize().toString()
        out.custom == true
    }

    // Story 7063 (security review 7062, M5): a drive of this computer only
    @spock.lang.Unroll
    def "setFolder should refuse #what and save nothing"() {
        when:
        service.setFolder(path, 'tony')

        then:
        IllegalArgumentException ex = thrown()
        ex.message.contains('network share is not allowed')
        0 * repo.saveSetting(*_)

        where:
        what                    | path
        'a network share'       | '\\\\server\\share\\files'
        'a forward-slash share' | '//server/share/files'
        'a device path'         | '\\\\?\\C:\\files'
    }
    def "setFolder with a blank folder should go back to the default"() {

        given:
        folderSetting = tmp.resolve('Old').toString()

        when:
        Map<String, Object> out = service.setFolder('  ', 'tony')

        then:
        folderSetting == null
        out.custom == false
        out.folder == tmp.resolve('EchoFiles').resolve('DailyWork').toAbsolutePath().normalize().toString()
    }

    @Unroll
    def "#seq. setFolder should refuse, naming the folder, and save nothing when #scenario"() {

        given:
        Files.writeString(tmp.resolve('afile.txt'), 'x')
        String folder = value.replace('TMP', tmp.toString())

        when:
        service.setFolder(folder, 'tony')

        then:
        IllegalArgumentException ex = thrown()
        ex.message.contains(named.replace('TMP', tmp.toString()))
        ex.message.endsWith('Nothing was saved.')
        folderSetting == null

        where:
        seq | scenario                               | value                     || named
        1   | 'the folder is not a full path'        | 'relative\\folder'        || 'relative\\folder'
        2   | 'the folder would sit inside a file'   | 'TMP\\afile.txt\\sub'     || 'TMP\\afile.txt\\sub'
        3   | 'the folder is a file'                 | 'TMP\\afile.txt'          || 'TMP\\afile.txt'
    }

    // ---- upload, and the folder changing under it --------------------------------------------------

    def "an upload should land in the folder of now, under the story, and record that folder"() {

        given:
        Path f = service.folder()
        String stored = null

        when:
        service.upload(7, 'T', null, 'spec.txt', 'text/plain', 3, bytes('abc'), 'tony')

        then:
        1 * repo.insert(7, 'T', 'spec.txt', f.toString(), _, 'text/plain', 3L, null, 'tony') >> { args -> stored = args[4]; 11 }
        stored ==~ /7\/[0-9a-f]{8}-spec\.txt/
        tree(f) == [stored]
    }

    def "changing the folder should send new files to the new folder while an older file still opens from the old one"() {

        given: 'a file saved in the default folder'
        Path oldFolder = service.folder()
        Path alt = tmp.resolve('Alt')
        String newStored = null
        String oldStored = null
        1 * repo.insert(7, _, 'old.txt', oldFolder.toString(), _, _, _, _, _) >> { args -> oldStored = args[4]; 1 }
        service.upload(7, null, null, 'old.txt', 'text/plain', 3, bytes('old'), 'tony')
        rows[1] = row(1, 7, oldFolder.toString(), oldStored, 'old.txt')

        when: 'the folder changes and a new file is uploaded'
        service.setFolder(alt.toString(), 'tony')
        service.upload(7, null, null, 'new.txt', 'text/plain', 3, bytes('new'), 'tony')

        then:
        1 * repo.insert(7, _, 'new.txt', alt.toString(), _, _, _, _, _) >> { args -> newStored = args[4]; 2 }
        tree(alt).contains(newStored)
        !tree(oldFolder).contains(newStored)

        and: 'the older file still opens, from where it was saved'
        Files.readString(service.pathOf(service.get(1))) == 'old'
    }

    def "a refused upload should leave no orphan: its bytes go to the trash"() {

        given:
        Path f = service.folder()
        repo.insert(*_) >> { throw new SaveRefusedException('That story is not in Echo. Nothing was saved.') }

        when:
        service.upload(7, null, null, 'x.txt', 'text/plain', 1, bytes('x'), 'tony')

        then:
        thrown(SaveRefusedException)
        tree(f).every { it.startsWith('trash/') }
        tree(f).size() == 1
    }

    @Unroll
    def "#seq. upload should refuse when #scenario"() {

        when:
        service.upload(7, null, null, 'x.txt', 'text/plain', size, bytes(text), 'tony')

        then:
        IllegalArgumentException ex = thrown()
        ex.message == message
        0 * repo.insert(*_)

        where:
        seq | scenario                 | size                              | text || message
        1   | 'the size is zero'       | 0                                 | ''   || 'The file is empty.'
        2   | 'the size is too large'  | DailyWorkFileService.MAX_BYTES + 1 | 'x' || 'A file may be at most 50 MB.'
        3   | 'the stream is empty'    | 5                                 | ''   || 'The file is empty.'
    }

    // ---- versions, delete -----------------------------------------------------------------------------

    def "a new version should go to the folder of now and keep the old bytes where they are"() {

        given:
        Path oldFolder = service.folder()
        Files.createDirectories(oldFolder.resolve('7'))
        Files.writeString(oldFolder.resolve('7/aa-a.txt'), 'v1')
        rows[3] = row(3, 7, oldFolder.toString(), '7/aa-a.txt')
        Path alt = tmp.resolve('Alt2')
        service.setFolder(alt.toString(), 'tony')

        when:
        service.newVersion(3, ' numbers added ', 'a2.txt', 'text/plain', 2, bytes('v2'), 'tony')

        then:
        1 * repo.newVersion(3, 'a2.txt', alt.toString(), { it ==~ /7\/[0-9a-f]{8}-a2\.txt/ }, 'text/plain', 2L, 'numbers added', 'tony') >> 2
        Files.readString(oldFolder.resolve('7/aa-a.txt')) == 'v1'
        tree(alt).any { it.endsWith('-a2.txt') }
    }

    def "delete should move the file and its earlier versions to the trash inside the folder that holds each"() {

        given:
        Path a = tmp.resolve('A')
        Path bee = tmp.resolve('B')
        Files.createDirectories(a.resolve('7')); Files.createDirectories(bee.resolve('7'))
        Files.writeString(a.resolve('7/v1-x.txt'), '1')
        Files.writeString(bee.resolve('7/v2-x.txt'), '2')
        rows[4] = row(4, 7, bee.toString(), '7/v2-x.txt', 'x.txt', 2)
        repo.versions(4) >> [new FileVersion(1, 4, 1, 'x.txt', a.toString(), '7/v1-x.txt', 'text/plain', 1L, null, null, 'tony', 'tony', 7)]

        when:
        service.delete(4)

        then:
        1 * repo.delete(4) >> true
        tree(a) == ['trash/v1-x.txt']
        tree(bee) == ['trash/v2-x.txt']
    }

    def "a story's delete should send every byte of its files to the trash"() {

        given:
        Path a = tmp.resolve('A')
        Files.createDirectories(a.resolve('7'))
        Files.writeString(a.resolve('7/f-x.txt'), '1')
        Files.writeString(a.resolve('7/v-x.txt'), '0')
        repo.listForEntry(7) >> [row(5, 7, a.toString(), '7/f-x.txt')]
        repo.versionsForEntry(7) >> [new FileVersion(2, 5, 1, 'x.txt', a.toString(), '7/v-x.txt', 'text/plain', 1L, null, null, 'tony', 'tony', 7)]

        when:
        service.trash(service.bytesOf(7))

        then:
        tree(a) == ['trash/f-x.txt', 'trash/v-x.txt']
    }

    @Unroll
    def "#seq. pathOf should answer not found when #scenario"() {

        given:
        Path a = tmp.resolve('A')
        Files.createDirectories(a)
        Files.writeString(tmp.resolve('outside.txt'), 'secret')

        when:
        service.pathOf(row(1, 7, a.toString(), stored))

        then:
        thrown(SolutionNotFoundException)

        where:
        seq | scenario                         | stored
        1   | 'the bytes are missing'          | '7/gone.txt'
        2   | 'the name climbs out'            | '../outside.txt'
        3   | 'the name is empty'              | ''
    }

    // ---- the safe name ---------------------------------------------------------------------------------

    @Unroll
    def "#seq. safeName should answer '#expected' when #scenario"() {

        expect:
        DailyWorkFileService.safeName(original) == expected

        where:
        seq | scenario                         | original                         || expected
        1   | 'the name is null'               | null                             || 'file'
        2   | 'the name is plain'              | 'report.pdf'                     || 'report.pdf'
        3   | 'the name climbs'                | '..\\..\\Windows\\win.ini'       || 'win.ini'
        4   | 'the name is a dot file'         | '.env'                           || 'env'
        5   | 'the name carries markup'        | '<b>x</b>.html'                  || 'b_.html'
    }

    // ---- filing -----------------------------------------------------------------------------------------

    @Unroll
    def "#seq. resolveCategory should answer #expected when #scenario"() {

        given:
        repo.findOrCreateCategory('Specs') >> [FileCategoryID: 9, CategoryName: 'Specs', ColorHex: '', SortOrder: 10, WasCreated: 1]

        expect:
        service.resolveCategory(id, name, staging) == expected

        where:
        seq | scenario                    | id   | name    | staging || expected
        1   | 'staging is asked'          | 4    | 'Specs' | true    || null
        2   | 'an id is given'            | 4    | 'Specs' | null    || 4
        3   | 'a name is typed'           | null | 'Specs' | null    || 9
        4   | 'nothing is given'          | null | ' '     | null    || null
    }

    def "list should pass a safe grouping and sort and say when there is more"() {

        when:
        Map<String, Object> out = service.list(7, 'bogus', 'nope', true, '  q  ', 0, 2)

        then:
        1 * repo.listFiled(7, 'category', 'added', true, 'q', 0, 3) >> [[DailyWorkFileID: 1], [DailyWorkFileID: 2], [DailyWorkFileID: 3]]
        1 * repo.countsFiled(7, 'category', 'q') >> [[GroupKey: 'staging', GroupLabel: 'Staging', Cnt: 3, StagedCnt: 3]]
        out.rows*.id == [1, 2]
        out.hasMore == true
        out.total == 3
        out.staged == 3
    }

    @Unroll
    def "#seq. a document date '#value' should be #scenario"() {

        expect:
        DailyWorkFileService.parseDate(value) == expected

        where:
        seq | scenario           | value         || expected
        1   | 'blank: cleared'   | ' '           || null
        2   | 'ISO'              | '2026-11-30'  || java.time.LocalDate.of(2026, 11, 30)
        3   | 'U.S.'             | '11/30/2026'  || java.time.LocalDate.of(2026, 11, 30)
    }
}
