package com.echo
// Story 6961 (Echo, Story 5653): /api/daily-work/saved-reports -- the Saved Reports tab.

import java.time.LocalDateTime
import org.spockframework.spring.SpringBean
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest
import org.springframework.http.HttpMethod
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import com.echo.ApiClientModels.Credential
import com.echo.DailyWorkSavedReportModels.SavedReport
import com.echo.DailyWorkSavedReportModels.SavedReportDraft
import spock.lang.Unroll

@WebMvcTest(DailyWorkSavedReportController)
class DailyWorkSavedReportControllerSpec extends EchoWebSpec {

    @SpringBean DailyWorkSavedReportService service = Mock()

    static final String BODY = '{"name":"Claims week","description":"For Matt","reportKey":"week-done","params":"{\\"kind\\":\\"week-done\\"}"}'

    static SavedReport report(int id = 4) {
        new SavedReport(id, 'Claims week', 'For Matt', 'week-done', '{"kind":"week-done"}', 1, 'tony',
            LocalDateTime.of(2026, 12, 5, 9, 0), null, null)
    }

    @Unroll
    def "#seq. #scenario should answer 401 signed out"() {
        when:
        mvc.perform(call(method, path, body)).andExpect(status().isUnauthorized())

        then:
        0 * service._

        where:
        seq | scenario | method   | path                                  | body
        1   | 'list'   | 'GET'    | '/api/daily-work/saved-reports'       | null
        2   | 'create' | 'POST'   | '/api/daily-work/saved-reports'       | BODY
        3   | 'update' | 'PUT'    | '/api/daily-work/saved-reports/4'     | BODY
        4   | 'delete' | 'DELETE' | '/api/daily-work/saved-reports/4'     | null
    }

    @Unroll
    def "#seq. the fence should answer 403 when an API client calls #scenario"() {
        given:
        apiClients.authenticate('rex', 'k') >> new Credential(7, 'rex', 'h', true, '/api/solutions/')

        when:
        mvc.perform(call(method, path, body).header('X-Echo-Client', 'rex').header('X-Echo-Client-Key', 'k'))
            .andExpect(status().isForbidden())

        then:
        0 * service._

        where:
        seq | scenario | method   | path                                  | body
        1   | 'list'   | 'GET'    | '/api/daily-work/saved-reports'       | null
        2   | 'create' | 'POST'   | '/api/daily-work/saved-reports'       | BODY
        3   | 'update' | 'PUT'    | '/api/daily-work/saved-reports/4'     | BODY
        4   | 'delete' | 'DELETE' | '/api/daily-work/saved-reports/4'     | null
    }

    def "the list answers every saved report"() {
        given:
        service.list() >> [report()]

        expect:
        mvc.perform(asUser(get('/api/daily-work/saved-reports')))
            .andExpect(status().isOk())
            .andExpect(jsonPath('$[0].id').value(4))
            .andExpect(jsonPath('$[0].name').value('Claims week'))
            .andExpect(jsonPath('$[0].reportKey').value('week-done'))
            .andExpect(jsonPath('$[0].params').value('{"kind":"week-done"}'))
    }

    def "a new report is saved under the signed-in name and answered"() {
        when:
        def res = mvc.perform(json(asUser(post('/api/daily-work/saved-reports')), BODY))

        then:
        1 * service.save(0, new SavedReportDraft('Claims week', 'For Matt', 'week-done', '{"kind":"week-done"}'), 'tony') >> report()
        res.andExpect(status().isOk()).andExpect(jsonPath('$.id').value(4))
    }

    def "a change goes to that report"() {
        when:
        def res = mvc.perform(json(asUser(put('/api/daily-work/saved-reports/4')), BODY))

        then:
        1 * service.save(4, _, 'tony') >> report()
        res.andExpect(status().isOk())
    }

    def "bad input answers 400 and a refusal by the database 409, with its words"() {
        given:
        service.save(0, _, _) >> { throw new IllegalArgumentException('Give the report a name.') } >>
            { throw new SaveRefusedException('There is already a saved report named "Claims week". Nothing was saved.') }

        expect:
        mvc.perform(json(asUser(post('/api/daily-work/saved-reports')), BODY))
            .andExpect(status().isBadRequest()).andExpect(jsonPath('$.error').value('Give the report a name.'))
        mvc.perform(json(asUser(post('/api/daily-work/saved-reports')), BODY))
            .andExpect(status().isConflict()).andExpect(jsonPath('$.error').value('There is already a saved report named "Claims week". Nothing was saved.'))
    }

    def "delete answers ok, or 404 when the report is gone"() {
        given:
        service.delete(4) >> true
        service.delete(9) >> false

        expect:
        mvc.perform(asUser(delete('/api/daily-work/saved-reports/4'))).andExpect(status().isOk())
        mvc.perform(asUser(delete('/api/daily-work/saved-reports/9'))).andExpect(status().isNotFound())
            .andExpect(content().json('{"error":"That saved report is no longer in Echo."}'))
    }

    private static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder b, String body) {
        b.contentType(MediaType.APPLICATION_JSON).content(body)
    }

    private static MockHttpServletRequestBuilder call(String method, String path, String body) {
        MockHttpServletRequestBuilder b = request(HttpMethod.valueOf(method), path)
        body == null ? b : json(b, body)
    }
}
