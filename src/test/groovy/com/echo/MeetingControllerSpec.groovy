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
import com.echo.MeetingModels.AttendeesRequest
import com.echo.MeetingModels.Detail
import com.echo.MeetingModels.LinkDraft
import com.echo.MeetingModels.MinuteDraft
import com.echo.MeetingModels.Note
import com.echo.MeetingModels.NoteDraft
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

    // ---- Leonardo Story 7115: notes, who was there, minutes, links, files on notes ----------------------------------

    static final String NOTE = '{"noteDate":"2026-12-17","label":"Agenda","text":"Body"}'
    static final String MINUTE = '{"kind":"action","text":"Send the plan","contactId":7,"dueDate":"2026-12-20","done":false}'
    static final String LINK = '{"url":"https://example.test/plan","name":"Plan"}'

    @Unroll
    def "#seq. #scenario should answer 401 signed out (Story 7115)"() {
        when:
        mvc.perform(call(method, path, body)).andExpect(status().isUnauthorized())

        then:
        0 * service._

        where:
        seq | scenario     | method | path                                    | body
        1   | 'detail'     | 'GET'  | '/api/daily-work/meetings/12/detail'    | null
        2   | 'add a note' | 'POST' | '/api/daily-work/meetings/12/notes'     | NOTE
    }

    def "the detail answers the meeting and its parts, or 404 when gone"() {
        given:
        service.detail(12) >> new Detail(meeting(), [new Note(31, 12, LocalDate.of(2026, 12, 17), 'Agenda', 'Body', 'tony',
            LocalDateTime.of(2026, 12, 17, 9, 0), null, null)], [], [], [], [])
        service.detail(9) >> null

        expect:
        mvc.perform(asUser(get('/api/daily-work/meetings/12/detail'))).andExpect(status().isOk())
            .andExpect(jsonPath('$.meeting.id').value(12))
            .andExpect(jsonPath('$.notes[0].label').value('Agenda'))
            .andExpect(jsonPath('$.attendees').isArray())
        mvc.perform(asUser(get('/api/daily-work/meetings/9/detail'))).andExpect(status().isNotFound()).andExpect(jsonPath('$.error').exists())
    }

    def "a new note and a changed note answer their id"() {
        when:
        def added = mvc.perform(json(asUser(post('/api/daily-work/meetings/12/notes')), NOTE))
        def changed = mvc.perform(json(asUser(put('/api/daily-work/meetings/12/notes/31')), NOTE))

        then:
        1 * service.saveNote(12, 0, new NoteDraft('2026-12-17', 'Agenda', 'Body'), 'tony') >> 31
        1 * service.saveNote(12, 31, new NoteDraft('2026-12-17', 'Agenda', 'Body'), 'tony') >> 31
        added.andExpect(status().isOk()).andExpect(jsonPath('$.id').value(31))
        changed.andExpect(status().isOk()).andExpect(jsonPath('$.id').value(31))
    }

    def "a bad note is a 400 and a refused note a 409, with its words"() {
        given:
        service.saveNote(12, 0, _, _) >> { throw new IllegalArgumentException('A note needs its day.') }
        service.saveNote(12, 31, _, _) >> { throw new SaveRefusedException('That note is no longer in Echo. Nothing was saved.') }

        expect:
        mvc.perform(json(asUser(post('/api/daily-work/meetings/12/notes')), '{}'))
            .andExpect(status().isBadRequest()).andExpect(jsonPath('$.error').value('A note needs its day.'))
        mvc.perform(json(asUser(put('/api/daily-work/meetings/12/notes/31')), NOTE))
            .andExpect(status().isConflict()).andExpect(jsonPath('$.error').value('That note is no longer in Echo. Nothing was saved.'))
    }

    def "deleting a note answers ok, or 404 when it is gone"() {
        given:
        service.deleteNote(31) >> true
        service.deleteNote(39) >> false

        expect:
        mvc.perform(asUser(delete('/api/daily-work/meetings/notes/31'))).andExpect(status().isOk()).andExpect(jsonPath('$.ok').value(true))
        mvc.perform(asUser(delete('/api/daily-work/meetings/notes/39'))).andExpect(status().isNotFound())
    }

    def "who was there is set and answers how many"() {
        when:
        def res = mvc.perform(json(asUser(put('/api/daily-work/meetings/12/attendees')), '{"contactIds":[3,7]}'))

        then:
        1 * service.setAttendees(12, new AttendeesRequest([3, 7]), 'tony') >> 2
        res.andExpect(status().isOk()).andExpect(jsonPath('$.count').value(2))
    }

    def "who was there refused by the database is a 409"() {
        given:
        service.setAttendees(12, _, _) >> { throw new SaveRefusedException('That meeting is no longer in Echo. Nothing was saved.') }

        expect:
        mvc.perform(json(asUser(put('/api/daily-work/meetings/12/attendees')), '{"contactIds":[3]}'))
            .andExpect(status().isConflict()).andExpect(jsonPath('$.error').value('That meeting is no longer in Echo. Nothing was saved.'))
    }

    def "a new minute and a changed minute answer their id"() {
        when:
        def added = mvc.perform(json(asUser(post('/api/daily-work/meetings/12/minutes')), MINUTE))
        def changed = mvc.perform(json(asUser(put('/api/daily-work/meetings/12/minutes/40')), MINUTE))

        then:
        1 * service.saveMinute(12, 0, new MinuteDraft('action', 'Send the plan', 7, '2026-12-20', false), 'tony') >> 40
        1 * service.saveMinute(12, 40, _, 'tony') >> 40
        added.andExpect(status().isOk()).andExpect(jsonPath('$.id').value(40))
        changed.andExpect(status().isOk()).andExpect(jsonPath('$.id').value(40))
    }

    def "a bad minute is a 400 with its words"() {
        given:
        service.saveMinute(12, _, _, _) >> { throw new IllegalArgumentException('A minute is a note, a decision or an action item.') }

        expect:
        mvc.perform(json(asUser(post('/api/daily-work/meetings/12/minutes')), '{"kind":"todo","text":"A"}'))
            .andExpect(status().isBadRequest()).andExpect(jsonPath('$.error').value('A minute is a note, a decision or an action item.'))
        mvc.perform(json(asUser(put('/api/daily-work/meetings/12/minutes/40')), '{"kind":"todo","text":"A"}'))
            .andExpect(status().isBadRequest())
    }

    def "marking a minute done answers ok, or 404 when it is gone"() {
        given:
        service.setMinuteDone(40, true, 'tony') >> true
        service.setMinuteDone(49, true, 'tony') >> false

        expect:
        mvc.perform(json(asUser(put('/api/daily-work/meetings/minutes/40/done')), '{"done":true}'))
            .andExpect(status().isOk()).andExpect(jsonPath('$.ok').value(true))
        mvc.perform(json(asUser(put('/api/daily-work/meetings/minutes/49/done')), '{"done":true}')).andExpect(status().isNotFound())
    }

    def "deleting a minute answers ok, or 404 when it is gone"() {
        given:
        service.deleteMinute(40) >> true
        service.deleteMinute(49) >> false

        expect:
        mvc.perform(asUser(delete('/api/daily-work/meetings/minutes/40'))).andExpect(status().isOk()).andExpect(jsonPath('$.ok').value(true))
        mvc.perform(asUser(delete('/api/daily-work/meetings/minutes/49'))).andExpect(status().isNotFound())
    }

    def "a new link and a changed link answer their id"() {
        when:
        def added = mvc.perform(json(asUser(post('/api/daily-work/meetings/12/links')), LINK))
        def changed = mvc.perform(json(asUser(put('/api/daily-work/meetings/12/links/50')), LINK))

        then:
        1 * service.saveLink(12, 0, new LinkDraft('https://example.test/plan', 'Plan'), 'tony') >> 50
        1 * service.saveLink(12, 50, new LinkDraft('https://example.test/plan', 'Plan'), 'tony') >> 50
        added.andExpect(status().isOk()).andExpect(jsonPath('$.id').value(50))
        changed.andExpect(status().isOk()).andExpect(jsonPath('$.id').value(50))
    }

    def "a bad link is a 400 with its words"() {
        given:
        service.saveLink(12, _, _, _) >> { throw new IllegalArgumentException('A link cannot be a javascript:, vbscript: or data: address.') }

        expect:
        mvc.perform(json(asUser(post('/api/daily-work/meetings/12/links')), '{"url":"javascript:alert(1)"}'))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath('$.error').value('A link cannot be a javascript:, vbscript: or data: address.'))
        mvc.perform(json(asUser(put('/api/daily-work/meetings/12/links/50')), '{"url":"javascript:alert(1)"}'))
            .andExpect(status().isBadRequest())
    }

    def "deleting a link answers ok, or 404 when it is gone"() {
        given:
        service.deleteLink(50) >> true
        service.deleteLink(59) >> false

        expect:
        mvc.perform(asUser(delete('/api/daily-work/meetings/links/50'))).andExpect(status().isOk()).andExpect(jsonPath('$.ok').value(true))
        mvc.perform(asUser(delete('/api/daily-work/meetings/links/59'))).andExpect(status().isNotFound())
    }

    def "a file is linked to a note under the signed-in name"() {
        when:
        def res = mvc.perform(json(asUser(post('/api/daily-work/meetings/notes/31/files')), '{"fileId":900}'))

        then:
        1 * service.linkNoteFile(31, 900, 'tony')
        res.andExpect(status().isOk()).andExpect(jsonPath('$.ok').value(true))
    }

    def "linking no file is a 400 and a refused link a 409"() {
        given:
        service.linkNoteFile(31, null, 'tony') >> { throw new IllegalArgumentException('Pick the file.') }
        service.linkNoteFile(31, 999, 'tony') >> { throw new SaveRefusedException('That file is not on this meeting. Nothing was saved.') }

        expect:
        mvc.perform(json(asUser(post('/api/daily-work/meetings/notes/31/files')), '{}'))
            .andExpect(status().isBadRequest()).andExpect(jsonPath('$.error').value('Pick the file.'))
        mvc.perform(json(asUser(post('/api/daily-work/meetings/notes/31/files')), '{"fileId":999}'))
            .andExpect(status().isConflict()).andExpect(jsonPath('$.error').value('That file is not on this meeting. Nothing was saved.'))
    }

    def "unlinking a file from a note answers ok, or 404 when it was not linked"() {
        given:
        service.unlinkNoteFile(31, 900) >> true
        service.unlinkNoteFile(31, 901) >> false

        expect:
        mvc.perform(asUser(delete('/api/daily-work/meetings/notes/31/files/900'))).andExpect(status().isOk())
            .andExpect(jsonPath('$.ok').value(true))
        mvc.perform(asUser(delete('/api/daily-work/meetings/notes/31/files/901'))).andExpect(status().isNotFound())
    }

    private static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder b, String body) {
        b.contentType(MediaType.APPLICATION_JSON).content(body)
    }

    private static MockHttpServletRequestBuilder call(String method, String path, String body) {
        MockHttpServletRequestBuilder b = request(HttpMethod.valueOf(method), path)
        body == null ? b : json(b, body)
    }

    // ---- Story 7118: attendance ----------------------------------------------------------------------------------------

    def "attendance answers the meeting, 404 when gone, 400 when refused"() {
        given:
        service.setAttendance(12, 'declined', 'tony') >> meeting()
        service.setAttendance(9, 'attended', 'tony') >> null
        service.setAttendance(12, 'maybe', 'tony') >> { throw new IllegalArgumentException('Attendance is attended, declined, or open.') }

        expect:
        mvc.perform(json(asUser(put('/api/daily-work/meetings/12/attendance')), '{"attendance":"declined"}')).andExpect(status().isOk())
        mvc.perform(json(asUser(put('/api/daily-work/meetings/9/attendance')), '{"attendance":"attended"}')).andExpect(status().isNotFound())
        mvc.perform(json(asUser(put('/api/daily-work/meetings/12/attendance')), '{"attendance":"maybe"}'))
            .andExpect(status().isBadRequest()).andExpect(jsonPath('$.error').value('Attendance is attended, declined, or open.'))
    }

    def "attendance the database refuses is a 409"() {
        given:
        service.setAttendance(12, 'attended', 'tony') >> { throw new SaveRefusedException('That meeting has not happened yet. Nothing was saved.') }

        expect:
        mvc.perform(json(asUser(put('/api/daily-work/meetings/12/attendance')), '{"attendance":"attended"}')).andExpect(status().isConflict())
    }
}