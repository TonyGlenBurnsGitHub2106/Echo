package com.echo

// Story 6949: /api/daily-work -- a story's Files tab, Daily Work's own file categories and the files folder setting.

import java.nio.file.Files
import java.nio.file.Path

import org.spockframework.spring.SpringBean
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest
import org.springframework.http.HttpMethod
import org.springframework.http.MediaType
import org.springframework.mock.web.MockMultipartFile
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status

import com.echo.ApiClientModels.Credential
import com.echo.DailyWorkFileModels.FileRow

import spock.lang.TempDir
import spock.lang.Unroll

@WebMvcTest(DailyWorkFileController)
class DailyWorkFileControllerSpec extends EchoWebSpec {

    @SpringBean DailyWorkFileService service = Mock()

    @TempDir Path tmp

    private static FileRow row(int id) {
        new FileRow(id, 7, 'W-7', 'Spec', 'spec.txt', 'C:/secret/folder', '7/ab-spec.txt', 'text/plain', 3L, 'n', 1, 'tony', 'tony', null, null)
    }

    /** A signed-in person, for any request builder (a multipart one too). */
    def signedIn(AbstractMockHttpServletRequestBuilder<?> b) {
        b.header('Authorization', 'Bearer ' + jwt.issueAccess(new AppUser(1, 'tony', 'tony', null, true, true, 0, null, 0)))
    }

    private static AbstractMockHttpServletRequestBuilder<?> call(String method, String path, String body) {
        if (method == 'UPLOAD') return multipart(path).file(new MockMultipartFile('file', 'c.txt', 'text/plain', 'abc'.bytes))
        MockHttpServletRequestBuilder b = request(HttpMethod.valueOf(method), path)
        body == null ? b : b.contentType(MediaType.APPLICATION_JSON).content(body)
    }

    static final List PATHS = [
        ['GET',    '/api/daily-work/entries/7/files', null],
        ['GET',    '/api/daily-work/entries/7/files/filed', null],
        ['GET',    '/api/daily-work/entries/7/files/counts', null],
        ['UPLOAD', '/api/daily-work/entries/7/files', null],
        ['PUT',    '/api/daily-work/entries/7/files/3/filing', '{"staging":true}'],
        ['PUT',    '/api/daily-work/entries/7/files/3/important', '{"important":true}'],
        ['POST',   '/api/daily-work/entries/7/files/file', '{"fileIds":[3]}'],
        ['GET',    '/api/daily-work/files/3', null],
        ['PUT',    '/api/daily-work/files/3', '{"title":"T"}'],
        ['DELETE', '/api/daily-work/files/3', null],
        ['GET',    '/api/daily-work/files/3/content', null],
        ['GET',    '/api/daily-work/files/3/versions', null],
        ['GET',    '/api/daily-work/files/versions/2/content', null],
        ['POST',   '/api/daily-work/files/3/open-folder', null],
        ['GET',    '/api/daily-work/file-categories', null],
        ['POST',   '/api/daily-work/file-categories', '{"name":"A"}'],
        ['DELETE', '/api/daily-work/file-categories/4', null],
        ['GET',    '/api/daily-work/settings/files-folder', null],
        ['PUT',    '/api/daily-work/settings/files-folder', '{"folder":"C:/x"}']
    ]

    // ---- who may call --------------------------------------------------------------------------

    @Unroll
    def "#seq. #method #path should answer 401 when called signed out"() {

        when:
        mvc.perform(call(method, path, body)).andExpect(status().isUnauthorized())

        then:
        0 * service._

        where:
        [method, path, body] << PATHS
        seq = PATHS.collect { it[1] }.indexOf(path) + 1
    }

    @Unroll
    def "#seq. #method #path should answer 403 when an API client calls it"() {

        given:
        apiClients.authenticate('rex', 'k') >> new Credential(7, 'rex', 'h', true, '/api/solutions/')

        when:
        mvc.perform(call(method, path, body).header('X-Echo-Client', 'rex').header('X-Echo-Client-Key', 'k'))
            .andExpect(status().isForbidden())

        then:
        0 * service._

        where:
        [method, path, body] << PATHS
        seq = PATHS.collect { it[1] }.indexOf(path) + 1
    }

    // ---- the files -------------------------------------------------------------------------------

    def "an upload should pass the story, the file and the writer, and never answer where the bytes are"() {

        when:
        def r = mvc.perform(signedIn(multipart('/api/daily-work/entries/7/files')
                .file(new MockMultipartFile('file', 'c.txt', 'text/plain', 'abc'.bytes)).param('title', 'T')))
            .andExpect(status().isOk())
            .andExpect(jsonPath('$.id').value(3))
            .andReturn()

        then:
        1 * service.upload(7, 'T', null, 'c.txt', 'text/plain', 3L, _, 'tony') >> row(3)
        !r.response.contentAsString.contains('secret')
        !r.response.contentAsString.contains('storedFileName')
    }

    def "an upload with no file should answer 400"() {

        when:
        mvc.perform(signedIn(multipart('/api/daily-work/entries/7/files'))).andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"A file is required."}', true))

        then:
        0 * service._
    }

    def "content should always be an attachment that cannot run"() {

        given:
        Path p = tmp.resolve('spec.txt'); Files.writeString(p, 'abc')

        when:
        mvc.perform(asUser(get('/api/daily-work/files/3/content')))
            .andExpect(status().isOk())
            .andExpect(header().string('Content-Disposition', org.hamcrest.Matchers.startsWith('attachment')))
            .andExpect(header().string('X-Content-Type-Options', 'nosniff'))
            .andExpect(header().string('Content-Security-Policy', org.hamcrest.Matchers.endsWith('; sandbox')))   // the site policy, sandboxed
            .andExpect(content().string('abc'))

        then:
        1 * service.get(3) >> row(3)
        1 * service.pathOf(_ as FileRow) >> p
    }

    def "a file that is not in Echo should answer 404"() {

        when:
        mvc.perform(asUser(get('/api/daily-work/files/9'))).andExpect(status().isNotFound())
            .andExpect(content().json('{"error":"That file is not in Echo."}', true))

        then:
        1 * service.get(9) >> { throw new SolutionNotFoundException('File') }
    }

    def "delete should answer ok with the file's id"() {

        when:
        mvc.perform(asUser(delete('/api/daily-work/files/3'))).andExpect(status().isOk())
            .andExpect(content().json('{"ok":true,"deletedId":3}', true))

        then:
        1 * service.delete(3)
    }

    @Unroll
    def "#seq. filing should resolve #scenario and pass it with the writer"() {

        when:
        mvc.perform(asUser(put('/api/daily-work/entries/7/files/3/filing').contentType(MediaType.APPLICATION_JSON).content(body)))
            .andExpect(status().isOk())

        then:
        1 * service.resolveCategory(id, name, staging) >> cat
        1 * service.setFiling(7, 3, cat, date, important, 'tony') >> [fileId: 3]

        where:
        seq | scenario             | body                                                                   || id   | name   | staging | cat  | date         | important
        1   | 'a category id'      | '{"categoryId":4,"documentDate":"2026-11-30","important":true}'        || 4    | null   | null    | 4    | '2026-11-30' | true
        2   | 'a typed name'       | '{"categoryName":"Specs"}'                                             || null | 'Specs'| null    | 9    | null         | false
        3   | 'staging'            | '{"staging":true}'                                                     || null | null   | true    | null | null         | false
    }

    def "filing a file that is not on the story should answer 404"() {

        when:
        mvc.perform(asUser(put('/api/daily-work/entries/7/files/3/filing').contentType(MediaType.APPLICATION_JSON).content('{"staging":true}')))
            .andExpect(status().isNotFound())

        then:
        1 * service.setFiling(7, 3, null, null, false, 'tony') >> null
    }

    def "a proc refusal should answer 409 with its words"() {

        when:
        mvc.perform(asUser(put('/api/daily-work/files/3').contentType(MediaType.APPLICATION_JSON).content('{"title":"T"}')))
            .andExpect(status().isConflict())
            .andExpect(content().json('{"error":"A file needs a title. Nothing was saved."}', true))

        then:
        1 * service.update(3, 'T', null, 'tony') >> { throw new SaveRefusedException('A file needs a title. Nothing was saved.') }
    }

    // ---- the files folder ---------------------------------------------------------------------------

    def "setting the folder should pass it with the writer and answer the new folder"() {

        when:
        mvc.perform(asUser(put('/api/daily-work/settings/files-folder').contentType(MediaType.APPLICATION_JSON).content('{"folder":"D:/Work"}')))
            .andExpect(status().isOk())
            .andExpect(jsonPath('$.folder').value('D:\\Work'))

        then:
        1 * service.setFolder('D:/Work', 'tony') >> [folder: 'D:\\Work', defaultFolder: 'E', custom: true]
    }

    def "a folder Echo cannot write should answer 400 naming it"() {

        when:
        mvc.perform(asUser(put('/api/daily-work/settings/files-folder').contentType(MediaType.APPLICATION_JSON).content('{"folder":"Q:/x"}')))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath('$.error').value('Echo cannot save files in Q:\\x (no drive). Nothing was saved.'))

        then:
        1 * service.setFolder('Q:/x', 'tony') >> { throw new IllegalArgumentException('Echo cannot save files in Q:\\x (no drive). Nothing was saved.') }
    }
}
