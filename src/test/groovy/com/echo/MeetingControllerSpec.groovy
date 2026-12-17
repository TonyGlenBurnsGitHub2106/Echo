package com.echo
// Leonardo Story 7114 (Echo, Story 5653): /api/daily-work/meetings -- Daily Work's Meetings tab.

import java.time.LocalDate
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
import com.echo.MeetingModels.FromStoriesRequest
import com.echo.MeetingModels.FromStoriesResult
import com.echo.MeetingModels.Meeting
import com.echo.MeetingModels.MeetingDraft
import com.echo.MeetingModels.MeetingType
import com.echo.MeetingModels.StoryCandidate
import spock.lang.Unroll

@WebMvcTest(MeetingController)
class MeetingControllerSpec extends EchoWebSpec {

    @SpringBean MeetingService service = Mock()

    static final String BODY = '{"title":"Stand-up","meetingDate":"2026-12-17","startTime":"09:30","typeId":1,"teamId":2,"rating":4}'

    static Meeting meeting(int id = 12) {
        new Meeting(id, 'Stand-up', LocalDate.of(2026, 12, 17), '09:30', 1, 'Stand-up', 2, 'Claims', 4, false, null,
            'Talked retries', false, null, null, null, 'held', false, null, null, 'tony',
            LocalDateTime.of(2026, 12, 17, 9, 0), null, null)
    }

    @Unroll
    def "#seq. #scenario should answer 401 signed out"() {
        when:
        mvc.perform(call(method, path, body)).andExpect(status().isUnauthorized())

        then:
        0 * service._

        where:
        seq | scenario       | method   | path                                   | body
        1   | 'search'       | 'GET'    | '/api/daily-work/meetings'             | null
        2   | 'one meeting'  | 'GET'    | '/api/daily-work/meetings/12'          | null
        3   | 'create'       | 'POST'   | '/api/daily-work/meetings'             | BODY
        4   | 'delete'       | 'DELETE' | '/api/daily-work/meetings/12'          | null
        5   | 'types'        | 'GET'    | '/api/daily-work/meetings/types'       | null
    }

    // ---- search and one meeting -------------------------------------------------------------------------------------

    def "search passes every filter on"() {
        when:
        def res = mvc.perform(asUser(get('/api/daily-work/meetings?q=standup&from=2026-12-01&to=2026-12-17&when=held'
            + '&typeId=1&teamId=2&entryId=3&cancelled=false&deleted=true&notes=true&top=50')))

        then:
        1 * service.search('standup', '2026-12-01', '2026-12-17', 'held', 1, 2, 3, false, true, true, 50) >> [meeting()]
        res.andExpect(status().isOk()).andExpect(jsonPath('$[0].id').value(12)).andExpect(jsonPath('$[0].title').value('Stand-up'))
    }

    def "search with no filters passes nulls on"() {
        when:
        def res = mvc.perform(asUser(get('/api/daily-work/meetings')))

        then:
        1 * service.search(null, null, null, null, null, null, null, null, null, null, null) >> []
        res.andExpect(status().isOk())
    }

    def "a search the service refuses is a 400 with its words"() {
        given:
        service.search(*_) >> { throw new IllegalArgumentException('When is all, upcoming, past or held.') }

        expect:
        mvc.perform(asUser(get('/api/daily-work/meetings?when=someday')))
            .andExpect(status().isBadRequest()).andExpect(jsonPath('$.error').value('When is all, upcoming, past or held.'))
    }

    def "one meeting answers it, or 404 when gone"() {
        given:
        service.get(12) >> meeting()
        service.get(9) >> null

        expect:
        mvc.perform(asUser(get('/api/daily-work/meetings/12'))).andExpect(status().isOk()).andExpect(jsonPath('$.notes').value('Talked retries'))
        mvc.perform(asUser(get('/api/daily-work/meetings/9'))).andExpect(status().isNotFound()).andExpect(jsonPath('$.error').exists())
    }

    // ---- save -------------------------------------------------------------------------------------------------------

    def "a new meeting is saved under the signed-in name; a change goes to that meeting"() {
        when:
        def res = mvc.perform(json(asUser(post('/api/daily-work/meetings')), BODY))
        def res2 = mvc.perform(json(asUser(put('/api/daily-work/meetings/12')), BODY))

        then:
        1 * service.save(0, new MeetingDraft('Stand-up', '2026-12-17', '09:30', 1, 2, 4, null, null, null, null), 'tony') >> meeting()
        1 * service.save(12, _, 'tony') >> meeting()
        res.andExpect(status().isOk()).andExpect(jsonPath('$.id').value(12))
        res2.andExpect(status().isOk())
    }

    def "bad input answers 400 and a refusal by the database 409, with its words"() {
        given:
        service.save(0, _, _) >> { throw new IllegalArgumentException('Give the meeting a title.') } >>
            { throw new SaveRefusedException('That meeting is already in Echo. Nothing was saved.') }

        expect:
        mvc.perform(json(asUser(post('/api/daily-work/meetings')), BODY))
            .andExpect(status().isBadRequest()).andExpect(jsonPath('$.error').value('Give the meeting a title.'))
        mvc.perform(json(asUser(post('/api/daily-work/meetings')), BODY))
            .andExpect(status().isConflict()).andExpect(jsonPath('$.error').value('That meeting is already in Echo. Nothing was saved.'))
    }

    def "a change the database refuses is a 409"() {
        given:
        service.save(12, _, _) >> { throw new SaveRefusedException('That meeting is no longer in Echo. Nothing was saved.') }

        expect:
        mvc.perform(json(asUser(put('/api/daily-work/meetings/12')), BODY))
            .andExpect(status().isConflict()).andExpect(jsonPath('$.error').value('That meeting is no longer in Echo. Nothing was saved.'))
    }

    // ---- rating -----------------------------------------------------------------------------------------------------

    def "a rating answers the meeting, or 404 when gone"() {
        given:
        service.setRating(12, 5, 'tony') >> meeting()
        service.setRating(9, 5, 'tony') >> null

        expect:
        mvc.perform(json(asUser(put('/api/daily-work/meetings/12/rating')), '{"rating":5}')).andExpect(status().isOk())
            .andExpect(jsonPath('$.id').value(12))
        mvc.perform(json(asUser(put('/api/daily-work/meetings/9/rating')), '{"rating":5}')).andExpect(status().isNotFound())
    }

    def "a rating of null clears it, and a bad rating is a 400"() {
        when:
        def cleared = mvc.perform(json(asUser(put('/api/daily-work/meetings/12/rating')), '{"rating":null}'))
        def bad = mvc.perform(json(asUser(put('/api/daily-work/meetings/12/rating')), '{"rating":6}'))

        then:
        1 * service.setRating(12, null, 'tony') >> meeting()
        1 * service.setRating(12, 6, 'tony') >> { throw new IllegalArgumentException('A rating is 1 to 5 stars.') }
        cleared.andExpect(status().isOk())
        bad.andExpect(status().isBadRequest()).andExpect(jsonPath('$.error').value('A rating is 1 to 5 stars.'))
    }

    // ---- delete and restore -----------------------------------------------------------------------------------------

    def "delete answers ok, or 404 when the meeting is gone"() {
        given:
        service.delete(12, 'tony') >> true
        service.delete(9, 'tony') >> false

        expect:
        mvc.perform(asUser(delete('/api/daily-work/meetings/12'))).andExpect(status().isOk()).andExpect(jsonPath('$.ok').value(true))
        mvc.perform(asUser(delete('/api/daily-work/meetings/9'))).andExpect(status().isNotFound())
    }

    def "restore answers ok, or 404 when the meeting is gone"() {
        given:
        service.restore(12, 'tony') >> true
        service.restore(9, 'tony') >> false

        expect:
        mvc.perform(asUser(post('/api/daily-work/meetings/12/restore'))).andExpect(status().isOk()).andExpect(jsonPath('$.ok').value(true))
        mvc.perform(asUser(post('/api/daily-work/meetings/9/restore'))).andExpect(status().isNotFound())
    }

    // ---- types ------------------------------------------------------------------------------------------------------

    def "the kinds of meeting come back"() {
        given:
        service.types() >> [new MeetingType(1, 'Stand-up'), new MeetingType(2, 'Planning')]

        expect:
        mvc.perform(asUser(get('/api/daily-work/meetings/types'))).andExpect(status().isOk())
            .andExpect(jsonPath('$[1].name').value('Planning'))
    }

    def "a kind of meeting is added under the signed-in name"() {
        when:
        def res = mvc.perform(json(asUser(post('/api/daily-work/meetings/types')), '{"name":"Retro"}'))

        then:
        1 * service.addType('Retro', 'tony') >> new MeetingType(5, 'Retro')
        res.andExpect(status().isOk()).andExpect(jsonPath('$.id').value(5)).andExpect(jsonPath('$.name').value('Retro'))
    }

    def "a kind of meeting with no name is a 400"() {
        given:
        service.addType(_, _) >> { throw new IllegalArgumentException('Give the kind of meeting a name.') }

        expect:
        mvc.perform(json(asUser(post('/api/daily-work/meetings/types')), '{}'))
            .andExpect(status().isBadRequest()).andExpect(jsonPath('$.error').value('Give the kind of meeting a name.'))
    }

    // ---- bring in from stories --------------------------------------------------------------------------------------

    def "story candidates pass the text on"() {
        when:
        def res = mvc.perform(asUser(get('/api/daily-work/meetings/story-candidates?q=sync')))

        then:
        1 * service.storyCandidates('sync') >> [new StoryCandidate(42, 'Weekly sync', LocalDateTime.of(2026, 12, 1, 0, 0),
            3, 'Meeting', 2, 'Claims', 'open', 4, 3)]
        res.andExpect(status().isOk()).andExpect(jsonPath('$[0].entryId').value(42)).andExpect(jsonPath('$[0].noteDays').value(3))
    }

    def "bringing in from stories passes the request on and answers what was done"() {
        when:
        def res = mvc.perform(json(asUser(post('/api/daily-work/meetings/from-stories')), '{"entryIds":[42,43],"typeId":1,"perDay":false}'))

        then:
        1 * service.fromStories(new FromStoriesRequest([42, 43], 1, false), 'tony') >>
            new FromStoriesResult([20, 21], 1, ['W-43: That story has no notes. Nothing was saved.'])
        res.andExpect(status().isOk())
            .andExpect(jsonPath('$.meetingIds[1]').value(21))
            .andExpect(jsonPath('$.storiesMoved').value(1))
            .andExpect(jsonPath('$.refused[0]').value('W-43: That story has no notes. Nothing was saved.'))
    }

    def "bringing in no stories is a 400"() {
        given:
        service.fromStories(_, _) >> { throw new IllegalArgumentException('Pick the stories to bring in.') }

        expect:
        mvc.perform(json(asUser(post('/api/daily-work/meetings/from-stories')), '{"entryIds":[]}'))
            .andExpect(status().isBadRequest()).andExpect(jsonPath('$.error').value('Pick the stories to bring in.'))
    }

    private static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder b, String body) {
        b.contentType(MediaType.APPLICATION_JSON).content(body)
    }

    private static MockHttpServletRequestBuilder call(String method, String path, String body) {
        MockHttpServletRequestBuilder b = request(HttpMethod.valueOf(method), path)
        body == null ? b : json(b, body)
    }
}
