package com.echo

import java.nio.file.Files
import java.nio.file.Path

import com.echo.ReviewFileModels.FileRow
import com.echo.ReviewFileModels.FileVersion

import spock.lang.TempDir
import spock.lang.Unroll

/**
 * Story 7091: the files on a review, on disk. Tony (2026-12-13): "reviews needs a 'files' group like other things in
 * echo have." The bytes go to the Daily Work files folder (its setting), under reviews/<reviewId>/. Everything happens
 * inside a @TempDir. Opening Explorer is never exercised: it would start explorer.exe on this machine.
 */
class ReviewFileServiceSpec extends EchoSpockBaseSpec {

    @TempDir Path tmp

    ReviewFileRepository repo = Mock()
    DailyWorkFileService dailyWorkFiles = Mock()
    ReviewFileService service
    Map<Integer, FileRow> rows = [:]
    Path folder

    def setup() {
        folder = tmp.resolve('EchoFiles').resolve('DailyWork').toAbsolutePath().normalize()
        dailyWorkFiles.folder() >> { folder }
        service = new ReviewFileService(repo, dailyWorkFiles)
        repo.find(_) >> { int id -> rows[id] }
    }

    private static FileRow row(int id, int reviewId, String base, String stored, String name = 'a.txt', int version = 1) {
        new FileRow(id, reviewId, 'R-' + reviewId, 'Title ' + id, name, base, stored, 'text/plain', 3L, null, version, 'tony', 'tony', null, null)
    }

    private static List<String> tree(Path base) {
        if (!Files.exists(base)) return []
        Files.walk(base).filter { Path it -> Files.isRegularFile(it) }.collect { Path it -> base.relativize(it).toString().replace('\\', '/') }.sort()
    }

    private static InputStream bytes(String s) { new ByteArrayInputStream(s.bytes) }

    // ---- where the bytes go ---------------------------------------------------------------------------

    def "the folder should be the Daily Work files folder"() {

        expect:
        service.folder() == folder
    }

    def "an upload should land under reviews and the review's id, and record the folder"() {

        given:
        String stored = null

        when:
        service.upload(12, 'T', 'n', 'spec.txt', 'text/plain', 3, bytes('abc'), 'tony')

        then:
        1 * repo.insert(12, 'T', 'spec.txt', folder.toString(), _, 'text/plain', 3L, 'n', 'tony') >> { args -> stored = args[4]; 11 }
        stored ==~ /reviews\/12\/[0-9a-f]{8}-spec\.txt/
        tree(folder) == [stored]
    }

    def "an upload should rebuild the name from a safe alphabet"() {

        when:
        service.upload(12, null, null, '..\\..\\evil <x>.txt', 'text/plain', 1, bytes('x'), 'tony')

        then:
        1 * repo.insert(12, null, 'evil _x_.txt', _, { it ==~ /reviews\/12\/[0-9a-f]{8}-evil _x_\.txt/ }, _, _, _, _) >> 1
    }

    def "a refused upload should leave no orphan: its bytes go to the trash"() {

        given:
        repo.insert(*_) >> { throw new SaveRefusedException('That review is not in Echo. Nothing was saved.') }

        when:
        service.upload(12, null, null, 'x.txt', 'text/plain', 1, bytes('x'), 'tony')

        then:
        thrown(SaveRefusedException)
        tree(folder).size() == 1
        tree(folder).every { it.startsWith('trash/') }
    }

    @Unroll
    def "#seq. upload should refuse when #scenario"() {

        when:
        service.upload(12, null, null, 'x.txt', 'text/plain', size, bytes(text), 'tony')

        then:
        IllegalArgumentException ex = thrown()
        ex.message == message
        0 * repo.insert(*_)

        where:
        seq | scenario                | size                             | text || message
        1   | 'the size is zero'      | 0                                | ''   || 'The file is empty.'
        2   | 'the size is too large' | ReviewFileService.MAX_BYTES + 1  | 'x'  || 'A file may be at most 50 MB.'
        3   | 'the stream is empty'   | 5                                | ''   || 'The file is empty.'
    }

    // ---- versions, delete -----------------------------------------------------------------------------

    def "a new version should go under the review and keep the old bytes where they are"() {

        given:
        Files.createDirectories(folder.resolve('reviews/12'))
        Files.writeString(folder.resolve('reviews/12/aa-a.txt'), 'v1')
        rows[3] = row(3, 12, folder.toString(), 'reviews/12/aa-a.txt')

        when:
        service.newVersion(3, ' numbers added ', 'a2.txt', 'text/plain', 2, bytes('v2'), 'tony')

        then:
        1 * repo.newVersion(3, 'a2.txt', folder.toString(), { it ==~ /reviews\/12\/[0-9a-f]{8}-a2\.txt/ }, 'text/plain', 2L, 'numbers added', 'tony') >> 2
        Files.readString(folder.resolve('reviews/12/aa-a.txt')) == 'v1'
    }

    def "delete should move the file and its earlier versions to the trash"() {

        given:
        Files.createDirectories(folder.resolve('reviews/12'))
        Files.writeString(folder.resolve('reviews/12/v1-x.txt'), '1')
        Files.writeString(folder.resolve('reviews/12/v2-x.txt'), '2')
        rows[4] = row(4, 12, folder.toString(), 'reviews/12/v2-x.txt', 'x.txt', 2)
        repo.versions(4) >> [new FileVersion(1, 4, 1, 'x.txt', folder.toString(), 'reviews/12/v1-x.txt', 'text/plain', 1L, null, null, 'tony', 'tony', 12)]

        when:
        service.delete(4)

        then:
        1 * repo.delete(4) >> true
        tree(folder) == ['trash/v1-x.txt', 'trash/v2-x.txt']
    }

    def "a review's delete should send every byte of its files to the trash"() {

        given:
        Files.createDirectories(folder.resolve('reviews/12'))
        Files.writeString(folder.resolve('reviews/12/f-x.txt'), '1')
        Files.writeString(folder.resolve('reviews/12/v-x.txt'), '0')
        repo.listForReview(12) >> [row(5, 12, folder.toString(), 'reviews/12/f-x.txt')]
        repo.versionsForReview(12) >> [new FileVersion(2, 5, 1, 'x.txt', folder.toString(), 'reviews/12/v-x.txt', 'text/plain', 1L, null, null, 'tony', 'tony', 12)]

        when:
        service.trash(service.bytesOf(12))

        then:
        tree(folder) == ['trash/f-x.txt', 'trash/v-x.txt']
    }

    def "a stored name that climbs out of its folder should be refused as not found"() {

        given:
        rows[6] = row(6, 12, folder.toString(), '../../outside.txt')

        when:
        service.pathOf(service.get(6))

        then:
        thrown(SolutionNotFoundException)
    }

    // ---- categories -----------------------------------------------------------------------------------

    @Unroll
    def "#seq. a category should be refused when #scenario"() {

        when:
        service.saveCategory(0, name, color, null)

        then:
        IllegalArgumentException ex = thrown()
        ex.message == message
        0 * repo.saveCategory(*_)

        where:
        seq | scenario             | name       | color     || message
        1   | 'it has no name'     | '  '       | null      || 'A category needs a name.'
        2   | 'the name is long'   | 'x' * 101  | null      || 'A category name is 100 characters at most.'
        3   | 'the color is wrong' | 'Specs'    | 'blue'    || 'Color must look like #1D4ED8.'
    }

    def "a category's color should be kept in capitals"() {

        when:
        def c = service.saveCategory(0, ' Specs ', '#1d4ed8', null)

        then:
        1 * repo.saveCategory(0, 'Specs', '#1D4ED8', null) >> [FileCategoryID: 4, CategoryName: 'Specs', ColorHex: '#1D4ED8', SortOrder: 1]
        c == [id: 4, name: 'Specs', color: '#1D4ED8', sortOrder: 1]
    }
}
