package com.echo
// Story 7051 (Echo, Story 5653): /api/reviews -- Reviews, their rounds, findings, links and kinds.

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
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import com.echo.ApiClientModels.Credential
import com.echo.ReviewModels.Detail
import com.echo.ReviewModels.FindingDraft
import com.echo.ReviewModels.Kind
import com.echo.ReviewModels.Review
import com.echo.ReviewModels.ReviewDraft
import com.echo.ReviewModels.RoundDraft
import spock.lang.Unroll

@WebMvcTest(ReviewController)
class ReviewControllerSpec extends EchoWebSpec {

    @SpringBean ReviewService service = Mock()
    @SpringBean ReviewFileService files = Mock()   // Story 7091: a deleted review's files go to the trash

    static final String BODY = '{"title":"Retry cap","subjectKey":"CB-1","kindId":1,"authorContactId":3}'
    static final String FINDING = '{"severity":"must","location":"A.java:1","what":"Cap it","why":"It looped"}'

    static Review review(int id = 4) {
        new Review(id, 'Retry cap', 'CB-1', null, 1, 'Code review', 'code', 3, 'Matt', null, null, null, null, 'open',
            null, null, null, null, 'tony', LocalDateTime.of(2026, 12, 9, 9, 0), null, null, 1, 2, 1, 1, 1, null, 'changes')
    }

    @Unroll
    def "#seq. #scenario should answer 401 signed out"() {
        when:
        mvc.perform(call(method, path, body)).andExpect(status().isUnauthorized())

        then:
        0 * service._

        where:
        seq | scenario         | method   | path                              | body
        1   | 'search'         | 'GET'    | '/api/reviews'                    | null
        2   | 'one review'     | 'GET'    | '/api/reviews/4'                  | null
        3   | 'create'         | 'POST'   | '/api/reviews'                    | BODY
        4   | 'start a round'  | 'POST'   | '/api/reviews/4/rounds'           | '{}'
        5   | 'add a finding'  | 'POST'   | '/api/reviews/rounds/3/findings'  | FINDING
        6   | 'find findings'  | 'GET'    | '/api/reviews/findings'           | null
        7   | 'delete'         | 'DELETE' | '/api/reviews/4'                  | null
        8   | 'kinds'          | 'GET'    | '/api/reviews/kinds'              | null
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
        seq | scenario        | method | path                     | body
        1   | 'search'        | 'GET'  | '/api/reviews'           | null
        2   | 'create'        | 'POST' | '/api/reviews'           | BODY
        3   | 'find findings' | 'GET'  | '/api/reviews/findings'  | null
    }

    // Story 7060 (Tony, 2026-12-10): an agent whose key allows /api/reviews/ works Reviews like a signed-in person.
    def "an API client whose key allows /api/reviews/ is let in, and saves as itself"() {
        given:
        apiClients.authenticate('rex', 'k') >> new Credential(7, 'rex', 'h', true, '/api/solutions/;/api/reviews/')

        when:
        def res = mvc.perform(call('POST', '/api/reviews/4/rounds', '{}').header('X-Echo-Client', 'rex').header('X-Echo-Client-Key', 'k'))

        then:
        1 * service.startRound(4, _, ApiClientPrincipal.nameOf('rex')) >> new Detail(review(), [], [], [])
        res.andReturn().response.status == 200
    }

    // Story 7061: a Daily Work story's reviews
    def "a story's reviews answer the list for that story"() {
        when:
        def res = mvc.perform(asUser(get('/api/reviews/story/142')))

        then:
        1 * service.forStory(142) >> [review()]
        res.andExpect(status().isOk()).andExpect(jsonPath('$[0].id').value(4))
    }
    def "search passes every filter on"() {
        when:
        def res = mvc.perform(asUser(get('/api/reviews?q=retry&status=all&contactId=3&kindId=1&top=20')))

        then:
        1 * service.search('retry', 'all', 3, 1, 20) >> [review()]
        res.andExpect(status().isOk()).andExpect(jsonPath('$[0].id').value(4)).andExpect(jsonPath('$[0].openMust').value(1))
    }

    def "one review answers the page, or 404 when gone"() {
        given:
        service.detail(4) >> new Detail(review(), [], [], [])
        service.detail(9) >> null

        expect:
        mvc.perform(asUser(get('/api/reviews/4'))).andExpect(status().isOk()).andExpect(jsonPath('$.review.title').value('Retry cap'))
        mvc.perform(asUser(get('/api/reviews/9'))).andExpect(status().isNotFound())
    }

    def "a new review is saved under the signed-in name; a change goes to that review"() {
        when:
        def res = mvc.perform(json(asUser(post('/api/reviews')), BODY))
        def res2 = mvc.perform(json(asUser(put('/api/reviews/4')), BODY))

        then:
        1 * service.save(0, new ReviewDraft('Retry cap', 'CB-1', null, 1, 3, null, null, null, null), 'tony') >> review()
        1 * service.save(4, _, 'tony') >> review()
        res.andExpect(status().isOk()).andExpect(jsonPath('$.id').value(4))
        res2.andExpect(status().isOk())
    }

    def "bad input answers 400 and a refusal by the database 409, with its words"() {
        given:
        service.save(0, _, _) >> { throw new IllegalArgumentException('Give the review a title.') } >>
            { throw new SaveRefusedException('There is already an open review named "Retry cap" for that subject. Nothing was saved.') }

        expect:
        mvc.perform(json(asUser(post('/api/reviews')), BODY))
            .andExpect(status().isBadRequest()).andExpect(jsonPath('$.error').value('Give the review a title.'))
        mvc.perform(json(asUser(post('/api/reviews')), BODY))
            .andExpect(status().isConflict()).andExpect(jsonPath('$.error').value('There is already an open review named "Retry cap" for that subject. Nothing was saved.'))
    }

    def "a status change answers the review, or 404 when gone"() {
        given:
        service.setStatus(4, 'closed', 'tony') >> review()
        service.setStatus(9, 'closed', 'tony') >> null

        expect:
        mvc.perform(json(asUser(put('/api/reviews/4/status')), '{"status":"closed"}')).andExpect(status().isOk())
        mvc.perform(json(asUser(put('/api/reviews/9/status')), '{"status":"closed"}')).andExpect(status().isNotFound())
    }

    def "starting a round answers the page; a round with no verdict before it is a 409"() {
        given:
        service.startRound(4, new RoundDraft('2026-12-09', null, null), 'tony') >> new Detail(review(), [], [], [])
        service.startRound(5, _, 'tony') >> { throw new SaveRefusedException('Round 1 has no verdict yet. Give it one first. Nothing was saved.') }

        expect:
        mvc.perform(json(asUser(post('/api/reviews/4/rounds')), '{"roundDate":"2026-12-09"}')).andExpect(status().isOk())
        mvc.perform(json(asUser(post('/api/reviews/5/rounds')), '{}')).andExpect(status().isConflict())
            .andExpect(jsonPath('$.error').value('Round 1 has no verdict yet. Give it one first. Nothing was saved.'))
    }

    def "a round's verdict is saved; a gone round is 404"() {
        given:
        service.saveRound(3, new RoundDraft('2026-12-09', 'changes', 'x'), 'tony') >> true
        service.saveRound(8, _, 'tony') >> false

        expect:
        mvc.perform(json(asUser(put('/api/reviews/rounds/3')), '{"roundDate":"2026-12-09","verdict":"changes","summary":"x"}')).andExpect(status().isOk())
        mvc.perform(json(asUser(put('/api/reviews/rounds/8')), '{"roundDate":"2026-12-09"}')).andExpect(status().isNotFound())
    }

    def "a finding is added to its round and answers its id; a change goes to that finding"() {
        when:
        def res = mvc.perform(json(asUser(post('/api/reviews/rounds/3/findings')), FINDING))
        def res2 = mvc.perform(json(asUser(put('/api/reviews/findings/8')), FINDING))

        then:
        1 * service.saveFinding(0, 3, new FindingDraft('must', 'A.java:1', 'Cap it', 'It looped', null, null), 'tony') >> 8
        1 * service.saveFinding(8, 0, _, 'tony') >> 8
        res.andExpect(status().isOk()).andExpect(jsonPath('$.id').value(8))
        res2.andExpect(status().isOk())
    }

    def "a finding with no why is a 400 with the words"() {
        given:
        service.saveFinding(*_) >> { throw new IllegalArgumentException('Say why. A must fix or a should always carries its reason.') }

        expect:
        mvc.perform(json(asUser(post('/api/reviews/rounds/3/findings')), FINDING)).andExpect(status().isBadRequest())
            .andExpect(jsonPath('$.error').value('Say why. A must fix or a should always carries its reason.'))
    }

    def "the finding search passes its filters on"() {
        when:
        def res = mvc.perform(asUser(get('/api/reviews/findings?q=loop&status=open&severity=must&contactId=3')))

        then:
        1 * service.searchFindings('loop', 'open', 'must', 3, 500) >> []
        res.andExpect(status().isOk())
    }

    def "the kinds come back, and a kind is saved"() {
        given:
        service.kinds() >> [new Kind(1, 'code', 'Code review', '## Overall', 10, true)]

        when:
        def list = mvc.perform(asUser(get('/api/reviews/kinds')))
        def saved = mvc.perform(json(asUser(put('/api/reviews/kinds/1')), '{"name":"Code review","roundTemplate":"## Overall","active":true}'))

        then:
        1 * service.saveKind(1, _, 'tony') >> new Kind(1, 'code', 'Code review', '## Overall', 10, true)
        list.andExpect(status().isOk()).andExpect(jsonPath('$[0].roundTemplate').value('## Overall'))
        saved.andExpect(status().isOk())
    }

    def "delete answers ok, or 404 when the review is gone"() {
        given:
        service.delete(4) >> true
        service.delete(9) >> false

        expect:
        mvc.perform(asUser(delete('/api/reviews/4'))).andExpect(status().isOk())
        mvc.perform(asUser(delete('/api/reviews/9'))).andExpect(status().isNotFound())
    }

    private static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder b, String body) {
        b.contentType(MediaType.APPLICATION_JSON).content(body)
    }

    private static MockHttpServletRequestBuilder call(String method, String path, String body) {
        MockHttpServletRequestBuilder b = request(HttpMethod.valueOf(method), path)
        body == null ? b : json(b, body)
    }
}
