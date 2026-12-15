package com.echo

// Story 6852: /api/daily-work -- lookups, find-or-create teams / contacts / kinds, and the entries.
// Story 6934: ?activity on the search, GET /notes, named links and dated notes in the bodies.
// Story 6936: ?status on the search, resolve / reopen, and the checklist item endpoints.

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
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status

import com.echo.ApiClientModels.Credential
import com.echo.DailyWorkModels.Contact
import com.echo.DailyWorkModels.Entry
import com.echo.DailyWorkModels.EntryContact
import com.echo.DailyWorkModels.EntryDraft
import com.echo.DailyWorkModels.Filter
import com.echo.DailyWorkModels.Item
import com.echo.DailyWorkModels.ItemDraft
import com.echo.DailyWorkModels.ItemOrder
import com.echo.DailyWorkModels.ItemStatus
import com.echo.DailyWorkModels.Kind
import com.echo.DailyWorkModels.Lookups
import com.echo.DailyWorkModels.Note
import com.echo.DailyWorkModels.NoteDraft
import com.echo.DailyWorkModels.Team
import com.echo.DailyWorkModels.WebLink

import spock.lang.Unroll

@WebMvcTest(DailyWorkController)
class DailyWorkControllerSpec extends EchoWebSpec {

    @SpringBean DailyWorkService service = Mock()
    @SpringBean DailyWorkFileService files = Mock()   // Story 6949: a deleted story's files go to the trash

    static final String DRAFT = '{"workDone":"Fixed the batch"}'

    // ---- who may call --------------------------------------------------------------------------

    @Unroll
    def "#seq. the endpoints should answer 401 when #scenario is called signed out"() {

        when:
        mvc.perform(call(method, path, body)).andExpect(status().isUnauthorized())
            .andExpect(content().json('{"error":"Not signed in"}', true))

        then:
        0 * service._

        where:
        seq | scenario      | method   | path                                 | body
        1   | 'lookups'     | 'GET'    | '/api/daily-work/lookups'            | null
        2   | 'add team'    | 'POST'   | '/api/daily-work/teams'              | '{"name":"A"}'
        3   | 'add contact' | 'POST'   | '/api/daily-work/contacts'           | '{"name":"A"}'
        4   | 'add kind'    | 'POST'   | '/api/daily-work/kinds'              | '{"name":"A"}'
        5   | 'search'      | 'GET'    | '/api/daily-work/entries'            | null
        6   | 'get'         | 'GET'    | '/api/daily-work/entries/3'          | null
        7   | 'create'      | 'POST'   | '/api/daily-work/entries'            | '{"workDone":"W"}'
        8   | 'update'      | 'PUT'    | '/api/daily-work/entries/3'          | '{"workDone":"W"}'
        9   | 'follow-up'   | 'PUT'    | '/api/daily-work/entries/3/follow-up'| '{"followUp":true}'
        10  | 'delete'      | 'DELETE' | '/api/daily-work/entries/3'          | null
        11  | 'add note'    | 'POST'   | '/api/daily-work/entries/3/notes'    | '{"text":"N"}'
        12  | 'resolve'     | 'PUT'    | '/api/daily-work/entries/3/resolved' | '{"resolved":true}'
        13  | 'list items'  | 'GET'    | '/api/daily-work/items?entryIds=3'   | null
        14  | 'add item'    | 'POST'   | '/api/daily-work/entries/3/items'    | '{"title":"T"}'
        15  | 'edit item'   | 'PUT'    | '/api/daily-work/entries/3/items/5'  | '{"title":"T"}'
        16  | 'arrange'     | 'PUT'    | '/api/daily-work/entries/3/items/order' | '{"itemIds":[5]}'
        17  | 'item status' | 'PUT'    | '/api/daily-work/items/5/status'     | '{"status":"done"}'
        18  | 'delete item' | 'DELETE' | '/api/daily-work/items/5'            | null
        19  | 'todo order'  | 'PUT'    | '/api/daily-work/entries/todo-order' | '{"entryIds":[3,1]}'
        20  | 'reader'      | 'GET'    | '/api/daily-work/entries/3/reader'   | null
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
        seq | scenario      | method   | path                                 | body
        1   | 'lookups'     | 'GET'    | '/api/daily-work/lookups'            | null
        2   | 'add team'    | 'POST'   | '/api/daily-work/teams'              | '{"name":"A"}'
        3   | 'add contact' | 'POST'   | '/api/daily-work/contacts'           | '{"name":"A"}'
        4   | 'add kind'    | 'POST'   | '/api/daily-work/kinds'              | '{"name":"A"}'
        5   | 'search'      | 'GET'    | '/api/daily-work/entries'            | null
        6   | 'get'         | 'GET'    | '/api/daily-work/entries/3'          | null
        7   | 'create'      | 'POST'   | '/api/daily-work/entries'            | '{"workDone":"W"}'
        8   | 'update'      | 'PUT'    | '/api/daily-work/entries/3'          | '{"workDone":"W"}'
        9   | 'follow-up'   | 'PUT'    | '/api/daily-work/entries/3/follow-up'| '{"followUp":true}'
        10  | 'delete'      | 'DELETE' | '/api/daily-work/entries/3'          | null
        11  | 'add note'    | 'POST'   | '/api/daily-work/entries/3/notes'    | '{"text":"N"}'
        12  | 'resolve'     | 'PUT'    | '/api/daily-work/entries/3/resolved' | '{"resolved":true}'
        13  | 'list items'  | 'GET'    | '/api/daily-work/items?entryIds=3'   | null
        14  | 'add item'    | 'POST'   | '/api/daily-work/entries/3/items'    | '{"title":"T"}'
        15  | 'edit item'   | 'PUT'    | '/api/daily-work/entries/3/items/5'  | '{"title":"T"}'
        16  | 'arrange'     | 'PUT'    | '/api/daily-work/entries/3/items/order' | '{"itemIds":[5]}'
        17  | 'item status' | 'PUT'    | '/api/daily-work/items/5/status'     | '{"status":"done"}'
        18  | 'delete item' | 'DELETE' | '/api/daily-work/items/5'            | null
        19  | 'todo order'  | 'PUT'    | '/api/daily-work/entries/todo-order' | '{"entryIds":[3,1]}'
        20  | 'reader'      | 'GET'    | '/api/daily-work/entries/3/reader'   | null
    }

    def "create should record the writer as service when the house key calls it"() {

        when:
        mvc.perform(asService(json(post('/api/daily-work/entries'), DRAFT))).andExpect(status().isOk())

        then:
        1 * service.save(0, _, 'service') >> 3
    }

    // ---- Story 6958: the whole story for the Reader ------------------------------------------------

    def "reader should answer the story as markdown when it is in Echo"() {

        given:
        service.readerMarkdown(3) >> Optional.of('# W-3: Fix it\n')

        expect:
        mvc.perform(asUser(get('/api/daily-work/entries/3/reader')))
            .andExpect(status().isOk())
            .andExpect(content().contentTypeCompatibleWith('text/markdown'))
            .andExpect(content().string('# W-3: Fix it\n'))
    }

    def "reader should answer 404 when the story is not in Echo"() {

        given:
        service.readerMarkdown(9) >> Optional.empty()

        expect:
        mvc.perform(asUser(get('/api/daily-work/entries/9/reader')))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath('$.error').value('That story is not in Echo.'))
    }

    def "reader should answer one note as markdown when noteId names a note of the story (Story 6959)"() {

        given:
        service.readerNoteMarkdown(3, 7) >> Optional.of('# 12/04/2026\n')

        expect:
        mvc.perform(asUser(get('/api/daily-work/entries/3/reader').param('noteId', '7')))
            .andExpect(status().isOk())
            .andExpect(content().contentTypeCompatibleWith('text/markdown'))
            .andExpect(content().string('# 12/04/2026\n'))
    }

    def "reader should answer 404 when the note is not on the story (Story 6959)"() {

        given:
        service.readerNoteMarkdown(3, 99) >> Optional.empty()

        expect:
        mvc.perform(asUser(get('/api/daily-work/entries/3/reader').param('noteId', '99')))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath('$.error').value('That note is not on the story.'))
    }

    // ---- lookups -------------------------------------------------------------------------------

    def "lookups should answer the teams, contacts and kinds when they exist"() {

        given:
        service.lookups() >> new Lookups([new Team(1, 'Claims')], [new Contact(2, 'Jill', 1, 'Claims'), new Contact(3, 'Ron', null, null)],
                                         [new Kind(4, 'Jira')])

        expect:
        mvc.perform(asUser(get('/api/daily-work/lookups')))
            .andExpect(status().isOk())
            .andExpect(content().json('''{"teams":[{"id":1,"name":"Claims"}],
                "contacts":[{"id":2,"name":"Jill","teamId":1,"teamName":"Claims"},{"id":3,"name":"Ron","teamId":null,"teamName":null}],
                "kinds":[{"id":4,"name":"Jira"}]}''', true))
    }

    // ---- teams, contacts, kinds ----------------------------------------------------------------

    def "add team should pass the name as sent and answer the team when the body is valid"() {

        when:
        mvc.perform(json(asUser(post('/api/daily-work/teams')), '{"name":" Claims "}'))
            .andExpect(status().isOk())
            .andExpect(content().json('{"id":5,"name":"Claims"}', true))

        then:
        1 * service.addTeam(' Claims ') >> new Team(5, 'Claims')
    }

    def "add contact should pass the name and team and answer the contact when the body is valid"() {

        when:
        mvc.perform(json(asUser(post('/api/daily-work/contacts')), '{"name":"Jill","teamId":5}'))
            .andExpect(status().isOk())
            .andExpect(content().json('{"id":8,"name":"Jill","teamId":5,"teamName":"Claims"}', true))

        then:
        1 * service.addContact('Jill', 5) >> new Contact(8, 'Jill', 5, 'Claims')
    }

    def "add contact should pass a null team when the team is left out"() {

        when:
        mvc.perform(json(asUser(post('/api/daily-work/contacts')), '{"name":"Jill"}')).andExpect(status().isOk())

        then:
        1 * service.addContact('Jill', null) >> new Contact(8, 'Jill', null, null)
    }

    def "add kind should pass the name and answer the kind when the body is valid"() {

        when:
        mvc.perform(json(asUser(post('/api/daily-work/kinds')), '{"name":"Jira"}'))
            .andExpect(status().isOk())
            .andExpect(content().json('{"id":6,"name":"Jira"}', true))

        then:
        1 * service.addKind('Jira') >> new Kind(6, 'Jira')
    }

    @Unroll
    def "#what should pass a null name to the service when #scenario"() {

        given:
        MockHttpServletRequestBuilder b = asUser(post(path)).contentType(MediaType.APPLICATION_JSON)
        if (body != null) b.content(body)

        when:
        mvc.perform(b).andExpect(status().isBadRequest()).andExpect(content().json('{"error":"needs a name"}', true))

        then:
        1 * service./add.*/(*_) >> { throw new IllegalArgumentException('needs a name') }

        where:
        what          | scenario               | path                        | body
        'add team'    | 'the body is empty'    | '/api/daily-work/teams'     | '{}'
        'add team'    | 'there is no body'     | '/api/daily-work/teams'     | null
        'add contact' | 'there is no body'     | '/api/daily-work/contacts'  | null
        'add kind'    | 'the name is null'     | '/api/daily-work/kinds'     | '{"name":null}'
    }

    @Unroll
    def "#what should answer 400 with the message when the service refuses the input"() {

        when:
        mvc.perform(json(asUser(post(path)), '{"name":"   "}'))
            .andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"A team needs a name."}', true))

        then:
        1 * service./add.*/(*_) >> { throw new IllegalArgumentException('A team needs a name.') }

        where:
        what          | path
        'add team'    | '/api/daily-work/teams'
        'add contact' | '/api/daily-work/contacts'
        'add kind'    | '/api/daily-work/kinds'
    }

    @Unroll
    def "#what should answer 409 with the proc's message when the proc refuses"() {

        when:
        mvc.perform(json(asUser(post(path)), '{"name":"A","teamId":99}'))
            .andExpect(status().isConflict())
            .andExpect(content().json('{"error":"That team is not in Echo. Nothing was saved."}', true))

        then:
        1 * service./add.*/(*_) >> { throw new SaveRefusedException('That team is not in Echo. Nothing was saved.') }

        where:
        what          | path
        'add team'    | '/api/daily-work/teams'
        'add contact' | '/api/daily-work/contacts'
        'add kind'    | '/api/daily-work/kinds'
    }

    // ---- GET /entries --------------------------------------------------------------------------

    def "search should pass every filter through when all are given"() {

        when:
        mvc.perform(asUser(get('/api/daily-work/entries')
                .param('from', '2026-11-01').param('to', '2026-11-25').param('q', 'claims batch')
                .param('contactId', '12').param('teamId', '3').param('followUp', 'true').param('top', '50')))
            .andExpect(status().isOk())
            .andExpect(content().json('[]', true))

        then:
        1 * service.search(new Filter(getLocalDate('11/01/2026'), getLocalDate('11/25/2026'), 'claims batch', 12, 3, true, 50)) >> []
    }

    def "search should use no filters, followUp false and top 500 when no parameters are sent"() {

        when:
        mvc.perform(asUser(get('/api/daily-work/entries'))).andExpect(status().isOk())

        then:
        1 * service.search(new Filter(null, null, null, null, null, false, 500)) >> []
    }

    def "search should answer each entry with every field when entries are found"() {

        given:
        service.search(_) >> [entry(4, null, 'abc', true)]

        expect:
        mvc.perform(asUser(get('/api/daily-work/entries')))
            .andExpect(status().isOk())
            .andExpect(jsonPath('$.length()').value(1))
            .andExpect(jsonPath('$[0].id').value(4))
            .andExpect(jsonPath('$[0].workDate').value('2026-11-25T09:30:00'))
            .andExpect(jsonPath('$[0].workDone').value('Fixed the batch'))
            .andExpect(jsonPath('$[0].storyRef').value('CLM-1'))
            .andExpect(jsonPath('$[0].teamId').value(2))
            .andExpect(jsonPath('$[0].teamName').value('Claims'))
            .andExpect(jsonPath('$[0].kindId').value(3))
            .andExpect(jsonPath('$[0].kindName').value('Jira'))
            .andExpect(jsonPath('$[0].minutesSpent').value(45))
            .andExpect(jsonPath('$[0].followUp').value(true))
            .andExpect(jsonPath('$[0].notes').value(null))
            .andExpect(jsonPath('$[0].notesPreview').value('abc'))
            .andExpect(jsonPath('$[0].notesCut').value(true))
            .andExpect(jsonPath('$[0].contacts[0].id').value(12))
            .andExpect(jsonPath('$[0].contacts[0].name').value('Jill'))
            .andExpect(jsonPath('$[0].contacts[1].name').value('Ron'))
            .andExpect(jsonPath('$[0].links[0]').value('https://a.example'))
            .andExpect(jsonPath('$[0].createdBy').value('tony'))
    }

    def "search should answer 400 with the message when To is before From"() {

        when:
        mvc.perform(asUser(get('/api/daily-work/entries').param('from', '2026-11-25').param('to', '2026-11-01')))
            .andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"The To date is before the From date."}', true))

        then:
        1 * service.search(_) >> { throw new IllegalArgumentException('The To date is before the From date.') }
    }

    @Unroll
    def "search should answer 400 when #scenario"() {

        when:
        mvc.perform(asUser(get('/api/daily-work/entries').param(name, value))).andExpect(status().isBadRequest())

        then:
        0 * service._

        where:
        scenario                      | name        | value
        'from is not a date'          | 'from'      | '11/25/2026'
        'to is not a date'            | 'to'        | 'soon'
        'top is not a number'         | 'top'       | 'all'
        'contactId is not a number'   | 'contactId' | 'jill'
    }

    @Unroll
    def "search should pass activity #expected when the activity parameter is #scenario"() {

        given:
        MockHttpServletRequestBuilder b = asUser(get('/api/daily-work/entries').param('from', '2026-12-01').param('to', '2026-12-03'))
        if (value != null) b.param('activity', value)

        when:
        mvc.perform(b).andExpect(status().isOk())

        then:
        1 * service.search(new Filter(getLocalDate('12/01/2026'), getLocalDate('12/03/2026'), null, null, null, false, 500, expected)) >> []

        where:
        scenario      | value   || expected
        'left out'    | null    || false
        'true'        | 'true'  || true
        'false'       | 'false' || false
    }

    def "search should answer 400 when the activity parameter is not a boolean"() {

        when:
        mvc.perform(asUser(get('/api/daily-work/entries').param('activity', 'maybe'))).andExpect(status().isBadRequest())

        then:
        0 * service._
    }

    def "search should answer the named links, note count and last activity when an entry has them"() {

        given:
        LocalDateTime t = getLocalDateTime('11/25/2026 09:30')
        LocalDateTime last = getLocalDateTime('12/02/2026 00:00')
        service.search(_) >> [new Entry(4, t, 'W', null, null, null, null, null, null, false, null, null, false, [],
                                        ['https://a.example'], 'tony', t, null, null, 'T',
                                        [new WebLink('https://a.example', 'Jira')], null, 3, last)]

        expect:
        mvc.perform(asUser(get('/api/daily-work/entries').param('activity', 'true')))
            .andExpect(status().isOk())
            .andExpect(jsonPath('$[0].webLinks[0].url').value('https://a.example'))
            .andExpect(jsonPath('$[0].webLinks[0].name').value('Jira'))
            .andExpect(jsonPath('$[0].noteItems').value(null))
            .andExpect(jsonPath('$[0].noteCount').value(3))
            .andExpect(jsonPath('$[0].lastActivity').value('2026-12-02T00:00:00'))
    }

    // ---- GET /notes (Story 6934) ---------------------------------------------------------------

    def "notes should pass the days and top and answer the notes when the request is good"() {

        given:
        LocalDateTime made = getLocalDateTime('12/02/2026 10:15')
        Note n = new Note(5, 9, getLocalDate('12/02/2026'), 'Called Jill', true, 'tony', made, null, null)

        when:
        mvc.perform(asUser(get('/api/daily-work/notes').param('from', '2026-12-01').param('to', '2026-12-03').param('top', '50')))
            .andExpect(status().isOk())
            .andExpect(content().json('''[{"id":5,"entryId":9,"noteDate":"2026-12-02","text":"Called Jill","cut":true,
                "createdBy":"tony","createdDate":"2026-12-02T10:15:00","modifiedBy":null,"modifiedDate":null,
                "itemId":null,"itemTitle":null,"label":null}]''', true))

        then:
        1 * service.searchNotes(getLocalDate('12/01/2026'), getLocalDate('12/03/2026'), null, 50) >> [n]
    }

    def "notes should pass no days, no ids and top 2000 when no parameters are sent"() {

        when:
        mvc.perform(asUser(get('/api/daily-work/notes'))).andExpect(status().isOk())

        then:
        1 * service.searchNotes(null, null, null, 2000) >> []
    }

    @Unroll
    def "notes should read the entry ids as #expected when they are sent as #scenario"() {

        given:
        MockHttpServletRequestBuilder b = asUser(get('/api/daily-work/notes'))
        values.each { String v -> b.param('entryIds', v) }

        when:
        mvc.perform(b).andExpect(status().isOk())

        then:
        1 * service.searchNotes(null, null, expected, 2000) >> []

        where:
        scenario                       | values         || expected
        'one parameter'                | ['7']          || [7]
        'a repeated parameter'         | ['1', '2']     || [1, 2]
        'one comma-separated value'    | ['1,2']        || [1, 2]
        'one value with spaces'        | ['1, 2']       || [1, 2]
    }

    def "notes should answer 400 with the message when the service refuses the request"() {

        when:
        mvc.perform(asUser(get('/api/daily-work/notes')))
            .andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"Give a day, a span of days or the stories."}', true))

        then:
        1 * service.searchNotes(*_) >> { throw new IllegalArgumentException('Give a day, a span of days or the stories.') }
    }

    @Unroll
    def "notes should answer 400 and never reach the service when #scenario"() {

        when:
        mvc.perform(asUser(get('/api/daily-work/notes').param(name, value))).andExpect(status().isBadRequest())

        then:
        0 * service._

        where:
        scenario                      | name        | value
        'from is not a date'          | 'from'      | '12/01/2026'
        'to is not a date'            | 'to'        | 'soon'
        'top is not a number'         | 'top'       | 'all'
        'an entry id is not a number' | 'entryIds'  | '1,x'
    }

    def "notes should answer 401 when it is called signed out"() {

        when:
        mvc.perform(get('/api/daily-work/notes')).andExpect(status().isUnauthorized())

        then:
        0 * service._
    }

    def "notes should answer 403 when an API client calls it"() {

        given:
        apiClients.authenticate('rex', 'k') >> new Credential(7, 'rex', 'h', true, '/api/solutions/')

        when:
        mvc.perform(get('/api/daily-work/notes').header('X-Echo-Client', 'rex').header('X-Echo-Client-Key', 'k'))
            .andExpect(status().isForbidden())

        then:
        0 * service._
    }

    def "get should answer the entry's dated notes when it has them"() {

        given:
        LocalDateTime t = getLocalDateTime('11/25/2026 09:30')
        Note n = new Note(5, 4, getLocalDate('11/26/2026'), 'full text', false, 'tony', t, null, null)
        service.get(4) >> Optional.of(new Entry(4, t, 'W', null, null, null, null, null, null, false, null, null, false, [],
                                                [], 'tony', t, null, null, null, [], [n], 1, t))

        expect:
        mvc.perform(asUser(get('/api/daily-work/entries/4')))
            .andExpect(status().isOk())
            .andExpect(jsonPath('$.noteItems.length()').value(1))
            .andExpect(jsonPath('$.noteItems[0].id').value(5))
            .andExpect(jsonPath('$.noteItems[0].noteDate').value('2026-11-26'))
            .andExpect(jsonPath('$.noteItems[0].text').value('full text'))
            .andExpect(jsonPath('$.noteCount').value(1))
    }

    def "create should read the webLinks and noteItems from the body"() {

        given:
        EntryDraft sent = null
        String body = '''{"workDone":"W","webLinks":[{"url":"https://a.example","name":"Jira"},{"url":"https://b.example"}],
            "noteItems":[{"id":7,"noteDate":"2026-12-02","text":"edited"},{"noteDate":"2026-12-03","text":"new"}]}'''

        when:
        mvc.perform(json(asUser(post('/api/daily-work/entries')), body)).andExpect(status().isOk())

        then:
        1 * service.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.webLinks() == [new WebLink('https://a.example', 'Jira'), new WebLink('https://b.example', null)]
        sent.noteItems() == [new NoteDraft(7, getLocalDate('12/02/2026'), 'edited'),
                             new NoteDraft(null, getLocalDate('12/03/2026'), 'new')]
    }

    // ---- GET /entries/{id} ---------------------------------------------------------------------

    def "get should answer the entry with its full notes when it exists"() {

        given:
        service.get(4) >> Optional.of(entry(4, 'the whole story', 'the whole story', false))

        expect:
        mvc.perform(asUser(get('/api/daily-work/entries/4')))
            .andExpect(status().isOk())
            .andExpect(jsonPath('$.id').value(4))
            .andExpect(jsonPath('$.notes').value('the whole story'))
            .andExpect(jsonPath('$.notesCut').value(false))
            .andExpect(jsonPath('$.contacts.length()').value(2))
            .andExpect(jsonPath('$.links.length()').value(1))
    }

    @Unroll
    def "get should answer 404 when the entry is #scenario"() {

        given:
        service.get(id) >> Optional.empty()

        expect:
        mvc.perform(asUser(get('/api/daily-work/entries/' + id)))
            .andExpect(status().isNotFound())
            .andExpect(content().json('{"error":"That entry is not in Echo."}', true))

        where:
        scenario          | id
        'missing'         | 404
        'id zero'         | 0
    }

    def "get should answer 400 when the id is not a number"() {

        when:
        mvc.perform(asUser(get('/api/daily-work/entries/abc'))).andExpect(status().isBadRequest())

        then:
        0 * service._
    }

    // ---- POST /entries -------------------------------------------------------------------------

    def "create should read every field, sign it with the user and answer the new id when the body is full"() {

        given:
        EntryDraft sent = null
        String body = '''{"workDate":"2026-11-25T09:30:00","workDone":"Fixed the batch","storyRef":"CLM-1","teamId":2,
            "kindId":3,"minutesSpent":45,"followUp":true,"notes":"n","contactIds":[12,7],"links":["https://a.example"]}'''

        when:
        mvc.perform(json(asUser(post('/api/daily-work/entries')), body))
            .andExpect(status().isOk())
            .andExpect(content().json('{"id":12}', true))

        then:
        1 * service.save(0, _, 'tony') >> { args -> sent = args[1]; 12 }
        sent == new EntryDraft(getLocalDateTime('11/25/2026 09:30'), 'Fixed the batch', 'CLM-1', 2, 3, 45, true, 'n',
                               [12, 7], ['https://a.example'])
    }

    def "create should read the body with followUp null when the body leaves followUp out"() {

        given:
        EntryDraft sent = null

        when:
        mvc.perform(json(asUser(post('/api/daily-work/entries')), DRAFT)).andExpect(status().isOk())

        then:
        1 * service.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.workDone() == 'Fixed the batch'
        sent.followUp() == null
        !sent.isFollowUp()
        sent.workDate() == null
        sent.contactIds() == null
        sent.links() == null
    }

    def "create should pass a null draft to the service and answer 400 when there is no body"() {

        when:
        mvc.perform(asUser(post('/api/daily-work/entries')).contentType(MediaType.APPLICATION_JSON))
            .andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"Say what you did."}', true))

        then:
        1 * service.save(0, null, 'tony') >> { throw new IllegalArgumentException('Say what you did.') }
    }

    def "create should answer 400 with the message when the service refuses the input"() {

        when:
        mvc.perform(json(asUser(post('/api/daily-work/entries')), '{"workDone":"W","minutesSpent":5000}'))
            .andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"Minutes spent should be between 0 and 1440."}', true))

        then:
        1 * service.save(*_) >> { throw new IllegalArgumentException('Minutes spent should be between 0 and 1440.') }
    }

    def "create should answer 409 with the proc's message when the proc refuses a double tap"() {

        when:
        mvc.perform(json(asUser(post('/api/daily-work/entries')), DRAFT))
            .andExpect(status().isConflict())
            .andExpect(content().json('{"error":"That entry was just saved. Nothing was saved."}', true))

        then:
        1 * service.save(*_) >> { throw new SaveRefusedException('That entry was just saved. Nothing was saved.') }
    }

    @Unroll
    def "create should answer 400 when the body is #scenario"() {

        when:
        mvc.perform(json(asUser(post('/api/daily-work/entries')), body)).andExpect(status().isBadRequest())

        then:
        0 * service._

        where:
        scenario                  | body
        'broken JSON'             | '{"workDone":'
        'an array'                | '[]'
        'a bad date'              | '{"workDone":"W","workDate":"yesterday"}'
        'a contact id as words'   | '{"workDone":"W","contactIds":["jill"]}'
    }

    // ---- PUT /entries/{id} ---------------------------------------------------------------------

    def "update should save under the id and answer the id when the body is valid"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/entries/9')), DRAFT))
            .andExpect(status().isOk())
            .andExpect(content().json('{"id":9}', true))

        then:
        1 * service.save(9, { EntryDraft d -> d.workDone() == 'Fixed the batch' }, 'tony') >> 9
    }

    @Unroll
    def "update should answer 400 invalid id when the id is #scenario"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/entries/' + id)), DRAFT))
            .andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"invalid id"}', true))

        then:
        0 * service._

        where:
        scenario    | id
        'zero'      | 0
        'negative'  | -1
    }

    def "update should answer 409 with the proc's message when the entry is gone"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/entries/9')), DRAFT))
            .andExpect(status().isConflict())
            .andExpect(content().json('{"error":"That entry is no longer in Echo. Nothing was saved."}', true))

        then:
        1 * service.save(9, _, 'tony') >> { throw new SaveRefusedException('That entry is no longer in Echo. Nothing was saved.') }
    }

    def "update should answer 400 with the message when the service refuses the input"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/entries/9')), '{"workDone":" "}'))
            .andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"Say what you did."}', true))

        then:
        1 * service.save(9, _, 'tony') >> { throw new IllegalArgumentException('Say what you did.') }
    }

    // ---- PUT /entries/{id}/follow-up -----------------------------------------------------------

    @Unroll
    def "follow-up should set the flag to #flag and answer ok when the entry exists"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/entries/9/follow-up')), '{"followUp":' + flag + '}'))
            .andExpect(status().isOk())
            .andExpect(content().json('{"ok":true}', true))

        then:
        1 * service.setFollowUp(9, flag, 'tony') >> true

        where:
        scenario  | flag
        'on'      | true
        'off'     | false
    }

    def "follow-up should answer 404 when the entry is gone"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/entries/9/follow-up')), '{"followUp":true}'))
            .andExpect(status().isNotFound())
            .andExpect(content().json('{"error":"That entry is not in Echo."}', true))

        then:
        1 * service.setFollowUp(9, true, 'tony') >> false
    }

    @Unroll
    def "follow-up should answer 400 followUp is required when #scenario"() {

        given:
        MockHttpServletRequestBuilder b = asUser(put('/api/daily-work/entries/9/follow-up')).contentType(MediaType.APPLICATION_JSON)
        if (body != null) b.content(body)

        when:
        mvc.perform(b).andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"followUp is required"}', true))

        then:
        0 * service._

        where:
        scenario                  | body
        'the body is empty'       | '{}'
        'followUp is null'        | '{"followUp":null}'
        'there is no body'        | null
    }

    // ---- PUT / DELETE /notes/{noteId} (Story 6949) ---------------------------------------------

    def "update note should pass the note id, the day, the text and the writer"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/notes/41')), '{"noteDate":"2026-12-03","text":"Called Jill back"}'))
            .andExpect(status().isOk())
            .andExpect(content().json('{"ok":true}', true))

        then:
        1 * service.updateNote(41, { NoteDraft d -> d.noteDate() == LocalDate.of(2026, 12, 3) && d.text() == 'Called Jill back' }, 'tony') >> true
    }

    @Unroll
    def "update note should answer #code when the service #scenario"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/notes/41')), '{"noteDate":"2026-12-03","text":"N"}'))
            .andExpect(status().is(code))
            .andExpect(content().json('{"error":"' + message + '"}', true))

        then:
        1 * service.updateNote(41, _, 'tony') >> { answer instanceof Closure ? answer.call() : answer }

        where:
        scenario               | answer                                                                                                  || code | message
        'does not find it'     | false                                                                                                   || 404  | 'That note is no longer in Echo.'
        'refuses the input'    | { throw new IllegalArgumentException('Write the note, or give it a label.') }                                         || 400  | 'Write the note, or give it a label.'
        'refuses a repeat'     | { throw new SaveRefusedException('That note is already on this story for that day. Nothing was saved.') } || 409  | 'That note is already on this story for that day. Nothing was saved.'
    }

    def "delete note should pass the note id and the writer"() {

        when:
        mvc.perform(asUser(delete('/api/daily-work/notes/41')))
            .andExpect(status().isOk())
            .andExpect(content().json('{"ok":true}', true))

        then:
        1 * service.deleteNote(41, 'tony') >> true
    }

    def "delete note should answer 404 when the note is not in Echo"() {

        when:
        mvc.perform(asUser(delete('/api/daily-work/notes/41')))
            .andExpect(status().isNotFound())
            .andExpect(content().json('{"error":"That note is no longer in Echo."}', true))

        then:
        1 * service.deleteNote(41, 'tony') >> false
    }

    // ---- PUT / DELETE /entries/{id}/links (Story 7090) -------------------------------------------

    def "update link should pass the story, the old address, the new link and the writer"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/entries/7/links')), '{"oldUrl":"https://old","url":"https://new","name":"Spec"}'))
            .andExpect(status().isOk())
            .andExpect(content().json('{"ok":true}', true))

        then:
        1 * service.updateLink(7, 'https://old', { WebLink l -> l.url() == 'https://new' && l.name() == 'Spec' }, 'tony') >> true
    }

    @Unroll
    def "update link should answer #code when the service #scenario"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/entries/7/links')), '{"oldUrl":"https://old","url":"https://new"}'))
            .andExpect(status().is(code))
            .andExpect(content().json('{"error":"' + message + '"}', true))

        then:
        1 * service.updateLink(7, 'https://old', _, 'tony') >> { answer instanceof Closure ? answer.call() : answer }

        where:
        scenario            | answer                                                                                   || code | message
        'does not find it'  | false                                                                                    || 404  | 'That link is no longer on the story.'
        'refuses the input' | { throw new IllegalArgumentException('The link needs its address.') }                   || 400  | 'The link needs its address.'
        'refuses a repeat'  | { throw new SaveRefusedException('That link is already on the story. Nothing was saved.') } || 409 | 'That link is already on the story. Nothing was saved.'
    }

    def "delete link should pass the story, the address and the writer"() {

        when:
        mvc.perform(asUser(delete('/api/daily-work/entries/7/links').param('url', '\\\\server\\share\\spec.docx')))
            .andExpect(status().isOk())
            .andExpect(content().json('{"ok":true}', true))

        then:
        1 * service.deleteLink(7, '\\\\server\\share\\spec.docx', 'tony') >> true
    }

    // ---- Leonardo Story 7099: stories linked to stories ------------------------------------------

    def "related should answer the linked stories of a story"() {

        when:
        mvc.perform(asUser(get('/api/daily-work/entries/7/related')))
            .andExpect(status().isOk())
            .andExpect(jsonPath('$[0].relationId').value(3))
            .andExpect(jsonPath('$[0].id').value(12))
            .andExpect(jsonPath('$[0].title').value('Spec review'))

        then:
        1 * service.listRelated(7) >> [new DailyWorkModels.RelatedStory(3, 12, 'Spec review', null, null, null, 2, 1, 'tony', null)]
    }

    def "add related should pass the story, the picked stories and the writer and answer how many were added"() {

        when:
        mvc.perform(json(asUser(post('/api/daily-work/entries/7/related')), '{"storyIds":[12,30]}'))
            .andExpect(status().isOk())
            .andExpect(content().json('{"added":2}', true))

        then:
        1 * service.addRelated(7, { DailyWorkModels.RelatedAdd r -> r.storyIds() == [12, 30] }, 'tony') >> 2
    }

    @Unroll
    def "add related should answer #code when the service #scenario"() {

        when:
        mvc.perform(json(asUser(post('/api/daily-work/entries/7/related')), '{"storyIds":[7]}'))
            .andExpect(status().is(code))
            .andExpect(content().json('{"error":"' + message + '"}', true))

        then:
        1 * service.addRelated(7, _, 'tony') >> { throw failure }

        where:
        scenario            | failure                                                                                          || code | message
        'refuses the input' | new IllegalArgumentException('A story cannot be linked to itself.')                             || 400  | 'A story cannot be linked to itself.'
        'refuses a repeat'  | new SaveRefusedException('Those stories are already linked to this one. Nothing was saved.')    || 409  | 'Those stories are already linked to this one. Nothing was saved.'
    }

    def "delete related should pass the story and the link and answer ok"() {

        when:
        mvc.perform(asUser(delete('/api/daily-work/entries/7/related/3')))
            .andExpect(status().isOk())
            .andExpect(content().json('{"ok":true}', true))

        then:
        1 * service.deleteRelated(7, 3) >> true
    }

    def "delete related should answer 404 when the stories are no longer linked"() {

        when:
        mvc.perform(asUser(delete('/api/daily-work/entries/7/related/3')))
            .andExpect(status().isNotFound())
            .andExpect(content().json('{"error":"Those stories are no longer linked."}', true))

        then:
        1 * service.deleteRelated(7, 3) >> false
    }

    def "delete link should answer 404 when the link is already gone"() {

        when:
        mvc.perform(asUser(delete('/api/daily-work/entries/7/links').param('url', 'https://gone')))
            .andExpect(status().isNotFound())
            .andExpect(content().json('{"error":"That link is no longer on the story."}', true))

        then:
        1 * service.deleteLink(7, 'https://gone', 'tony') >> false
    }

    // ---- POST /entries/{id}/notes (Story 6935) --------------------------------------------------

    def "add note should pass the day, the text and the writer and answer the new id"() {

        when:
        mvc.perform(json(asUser(post('/api/daily-work/entries/9/notes')), '{"noteDate":"2026-12-04","text":"Called Jill"}'))
            .andExpect(status().isOk())
            .andExpect(content().json('{"id":41}', true))

        then:
        1 * service.addNote(9, { NoteDraft d -> d.noteDate() == LocalDate.of(2026, 12, 4) && d.text() == 'Called Jill' }, 'tony') >> 41
    }

    @Unroll
    def "add note should answer #code when the service #scenario"() {

        when:
        mvc.perform(json(asUser(post('/api/daily-work/entries/9/notes')), '{"text":"N"}'))
            .andExpect(status().is(code))
            .andExpect(content().json('{"error":"' + message + '"}', true))

        then:
        1 * service.addNote(9, _, 'tony') >> { throw thrown }

        where:
        scenario               | thrown                                                                                          || code | message
        'refuses the input'    | new IllegalArgumentException('Write the note, or give it a label.')                                             || 400  | 'Write the note, or give it a label.'
        'refuses a repeat'     | new SaveRefusedException('That note is already on this story for that day. Nothing was saved.')  || 409  | 'That note is already on this story for that day. Nothing was saved.'
    }

    def "add note should answer 400 invalid id and not call the service when the id is not positive"() {

        when:
        mvc.perform(json(asUser(post('/api/daily-work/entries/0/notes')), '{"text":"N"}'))
            .andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"invalid id"}', true))

        then:
        0 * service._
    }

    // ---- Story 6947: the To Do order -------------------------------------------------------------

    def "todo order should pass the ids in order and the writer and answer how many moved"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/entries/todo-order')), '{"entryIds":[7,3,9]}'))
            .andExpect(status().isOk())
            .andExpect(content().json('{"arranged":2}', true))

        then:
        1 * service.arrangeTodo({ it.entryIds() == [7, 3, 9] }, 'tony') >> 2
    }

    def "todo order should answer 400 with the message when the service refuses it"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/entries/todo-order')), '{"entryIds":[]}'))
            .andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"entryIds is required"}', true))

        then:
        1 * service.arrangeTodo(_, 'tony') >> { throw new IllegalArgumentException('entryIds is required') }
    }

    @Unroll
    def "search should pass sort #expected in the filter when the sort parameter is #scenario"() {

        given:
        def b = asUser(get('/api/daily-work/entries'))
        if (value != null) b.param('sort', value)

        when:
        mvc.perform(b).andExpect(status().isOk())

        then:
        1 * service.search({ it.sort() == expected }) >> []

        where:
        scenario      | value  || expected
        'todo'        | 'todo' || 'todo'
        'left out'    | null   || null
    }

    // ---- DELETE /entries/{id} ------------------------------------------------------------------

    def "delete should soft delete the entry as the signed-in user, move no files, and answer ok when it exists"() {

        when: 'Leonardo Story 7101: the delete is soft, so every file stays where it is'
        mvc.perform(asUser(delete('/api/daily-work/entries/9')))
            .andExpect(status().isOk())
            .andExpect(content().json('{"ok":true}', true))

        then:
        1 * service.delete(9, 'tony') >> true
        0 * files.bytesOf(_)
        0 * files.trash(_)
    }

    @Unroll
    def "delete should answer 404 when the entry is #scenario"() {

        when:
        mvc.perform(asUser(delete('/api/daily-work/entries/' + id)))
            .andExpect(status().isNotFound())
            .andExpect(content().json('{"error":"That entry is not in Echo."}', true))

        then:
        1 * service.delete(id, 'tony') >> false
        0 * files.trash(_)

        where:
        scenario          | id
        'already gone'    | 9
        'id zero'         | 0
    }

    // ---- Leonardo Story 7101: POST /entries/{id}/restore, PUT /entries/{id}/status ----------------

    def "restore should bring the story back as the signed-in user and answer ok"() {

        when:
        mvc.perform(asUser(post('/api/daily-work/entries/9/restore')))
            .andExpect(status().isOk())
            .andExpect(content().json('{"ok":true}', true))

        then:
        1 * service.restore(9, 'tony') >> true
    }

    def "restore should answer 404 when the story is not deleted"() {

        when:
        mvc.perform(asUser(post('/api/daily-work/entries/9/restore')))
            .andExpect(status().isNotFound())
            .andExpect(content().json('{"error":"That story is not in Deleted stories."}', true))

        then:
        1 * service.restore(9, 'tony') >> false
    }

    def "status should pass the status to the service and answer ok"() {

        when:
        mvc.perform(asUser(put('/api/daily-work/entries/9/status').contentType(MediaType.APPLICATION_JSON).content('{"status":"inprogress"}')))
            .andExpect(status().isOk())
            .andExpect(content().json('{"ok":true}', true))

        then:
        1 * service.setStatus(9, 'inprogress', 'tony') >> true
    }

    @Unroll
    def "status should answer #code when the service #scenario"() {

        when:
        def result = mvc.perform(asUser(put('/api/daily-work/entries/9/status').contentType(MediaType.APPLICATION_JSON).content('{"status":"done"}')))

        then:
        1 * service.setStatus(9, 'done', 'tony') >> { if (thrown) throw thrown; answer }
        result.andReturn().response.status == code

        where:
        scenario                 | answer | thrown                                                   || code
        'finds no story'         | false  | null                                                     || 404
        'refuses the status'     | false  | new IllegalArgumentException('status is open, inprogress, done or closed') || 400
        'proc refuses'           | false  | new SaveRefusedException('Nothing was saved.')           || 409
    }

    def "status should pass a null status when there is no body"() {

        when:
        mvc.perform(asUser(put('/api/daily-work/entries/9/status')))
            .andExpect(status().isBadRequest())

        then:
        1 * service.setStatus(9, null, 'tony') >> { throw new IllegalArgumentException('status is open, inprogress, done or closed') }
    }
    // ---- GET /entries?status (Story 6936) ------------------------------------------------------

    def "search should pass status open in the filter when the status parameter is open"() {

        when:
        mvc.perform(asUser(get('/api/daily-work/entries').param('status', 'open'))).andExpect(status().isOk())

        then:
        1 * service.search(new Filter(null, null, null, null, null, false, 500, false, 'open')) >> []
    }

    def "search should pass a null status in the filter when the status parameter is left out"() {

        when:
        mvc.perform(asUser(get('/api/daily-work/entries'))).andExpect(status().isOk())

        then:
        1 * service.search({ Filter f -> f.status() == null }) >> []
    }

    @Unroll
    def "search should pass the status as sent, '#value', and leave the rules to the service"() {

        when:
        mvc.perform(asUser(get('/api/daily-work/entries').param('status', value))).andExpect(status().isOk())

        then:
        1 * service.search({ Filter f -> f.status() == value }) >> []

        where:
        value << ['resolved', 'all', 'ALL', ' Open ']
    }

    def "search should answer 400 with the message when the service refuses the status"() {

        when:
        mvc.perform(asUser(get('/api/daily-work/entries').param('status', 'bogus')))
            .andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"status is open, resolved or all"}', true))

        then:
        1 * service.search({ Filter f -> f.status() == 'bogus' }) >> { throw new IllegalArgumentException('status is open, resolved or all') }
    }

    def "search should answer the resolve state and checklist counts when an entry has them"() {

        given:
        LocalDateTime t = getLocalDateTime('11/25/2026 09:30')
        LocalDateTime done = getLocalDateTime('12/04/2026 16:45')
        service.search(_) >> [new Entry(4, t, 'W', null, null, null, null, null, null, false, null, null, false, [],
                                        [], 'tony', t, null, null, 'T', null, null, 0, t, done, 'Fixed the batch', 3, 1, null)]

        expect:
        mvc.perform(asUser(get('/api/daily-work/entries').param('status', 'resolved')))
            .andExpect(status().isOk())
            .andExpect(jsonPath('$[0].resolvedDate').value('2026-12-04T16:45:00'))
            .andExpect(jsonPath('$[0].resolution').value('Fixed the batch'))
            .andExpect(jsonPath('$[0].itemCount').value(3))
            .andExpect(jsonPath('$[0].itemOpenCount').value(1))
            .andExpect(jsonPath('$[0].items').value(null))
    }

    // ---- POST /entries/{id}/notes on a checklist item (Story 6936) -----------------------------

    def "add note should read the item id from the body when the note is written on a checklist item"() {

        when:
        mvc.perform(json(asUser(post('/api/daily-work/entries/9/notes')), '{"noteDate":"2026-12-04","text":"N","itemId":21}'))
            .andExpect(status().isOk())
            .andExpect(content().json('{"id":41}', true))

        then:
        1 * service.addNote(9, new NoteDraft(null, LocalDate.of(2026, 12, 4), 'N', 21), 'tony') >> 41
    }

    // ---- PUT /entries/{id}/resolved (Story 6936) -----------------------------------------------

    @Unroll
    def "resolve should pass resolved #resolved and resolution #resolution and answer ok when #scenario"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/entries/9/resolved')), body))
            .andExpect(status().isOk())
            .andExpect(content().json('{"ok":true}', true))

        then:
        1 * service.setResolved(9, resolved, resolution, 'tony') >> true

        where:
        scenario                         | body                                                 || resolved | resolution
        'it is resolved with a line'     | '{"resolved":true,"resolution":"Fixed the batch"}'   || true     | 'Fixed the batch'
        'it is resolved with no line'    | '{"resolved":true}'                                  || true     | null
        'it is reopened'                 | '{"resolved":false}'                                 || false    | null
        'it is reopened with a line'     | '{"resolved":false,"resolution":"x"}'                || false    | 'x'
    }

    @Unroll
    def "resolve should answer 404 when the entry is #scenario"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/entries/' + id + '/resolved')), '{"resolved":true}'))
            .andExpect(status().isNotFound())
            .andExpect(content().json('{"error":"That entry is not in Echo."}', true))

        then:
        1 * service.setResolved(id, true, null, 'tony') >> false

        where:
        scenario          | id
        'already gone'    | 9
        'id zero'         | 0
    }

    @Unroll
    def "resolve should answer 400 resolved is required and never reach the service when #scenario"() {

        given:
        MockHttpServletRequestBuilder b = asUser(put('/api/daily-work/entries/9/resolved')).contentType(MediaType.APPLICATION_JSON)
        if (body != null) b.content(body)

        when:
        mvc.perform(b).andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"resolved is required"}', true))

        then:
        0 * service._

        where:
        scenario                      | body
        'the body is empty'           | '{}'
        'resolved is null'            | '{"resolved":null}'
        'only a line is sent'         | '{"resolution":"Fixed"}'
        'there is no body'            | null
    }

    def "resolve should answer 400 with the message when the service refuses the line"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/entries/9/resolved')), '{"resolved":true,"resolution":"long"}'))
            .andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"Keep the line to 400 characters."}', true))

        then:
        1 * service.setResolved(9, true, 'long', 'tony') >> { throw new IllegalArgumentException('Keep the line to 400 characters.') }
    }

    def "resolve should answer 400 and never reach the service when the id is not a number"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/entries/abc/resolved')), '{"resolved":true}')).andExpect(status().isBadRequest())

        then:
        0 * service._
    }

    // ---- GET /items (Story 6936) ---------------------------------------------------------------

    def "items should pass the entry ids and answer every field of each item when items are found"() {

        given:
        Item item = new Item(21, 3, 20, 'Call Jill', 'done', getLocalDate('12/10/2026'), getLocalDateTime('12/04/2026 10:15'), 1, 2,
                           'tony', getLocalDateTime('12/01/2026 09:00'), null, null)

        when:
        mvc.perform(asUser(get('/api/daily-work/items').param('entryIds', '3').param('entryIds', '7')))
            .andExpect(status().isOk())
            .andExpect(content().json('''[{"id":21,"entryId":3,"parentId":20,"title":"Call Jill","status":"done",
                "dueDate":"2026-12-10","completedDate":"2026-12-04T10:15:00","sortOrder":1,"noteCount":2,
                "createdBy":"tony","createdDate":"2026-12-01T09:00:00","modifiedBy":null,"modifiedDate":null,
                "detail":null,"detailCut":false,"priority":3,"assigneeId":null,"assigneeName":null,
                "reviewedCode":null,"qaCode":null,"automatedCode":null}]''', true))

        then:
        1 * service.listItems([3, 7]) >> [item]
    }

    def "items should pass null ids and answer an empty list when no ids are sent"() {

        when:
        mvc.perform(asUser(get('/api/daily-work/items')))
            .andExpect(status().isOk())
            .andExpect(content().json('[]', true))

        then:
        1 * service.listItems(null) >> []
    }

    def "items should read one comma-separated value as several ids"() {

        when:
        mvc.perform(asUser(get('/api/daily-work/items').param('entryIds', '3,7'))).andExpect(status().isOk())

        then:
        1 * service.listItems([3, 7]) >> []
    }

    def "items should answer 400 with the message when the service refuses the ids"() {

        when:
        mvc.perform(asUser(get('/api/daily-work/items').param('entryIds', '1')))
            .andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"Ask for the action items of up to 2000 stories at a time."}', true))

        then:
        1 * service.listItems(_) >> { throw new IllegalArgumentException('Ask for the action items of up to 2000 stories at a time.') }
    }

    def "items should answer 400 and never reach the service when an entry id is not a number"() {

        when:
        mvc.perform(asUser(get('/api/daily-work/items').param('entryIds', '1,x'))).andExpect(status().isBadRequest())

        then:
        0 * service._
    }

    // ---- POST /entries/{id}/items (Story 6936) -------------------------------------------------

    def "add item should read every field, sign it with the user and answer the new id when the body is full"() {

        given:
        String body = '{"parentId":4,"title":"Call Jill","dueDate":"2026-12-10","day":"2026-12-04"}'

        when:
        mvc.perform(json(asUser(post('/api/daily-work/entries/9/items')), body))
            .andExpect(status().isOk())
            .andExpect(content().json('{"id":21}', true))

        then:
        1 * service.saveItem(9, 0, new ItemDraft(4, 'Call Jill', getLocalDate('12/10/2026'), getLocalDate('12/04/2026')), 'tony') >> 21
    }

    def "add item should pass a null draft to the service and answer 400 when there is no body"() {

        when:
        mvc.perform(asUser(post('/api/daily-work/entries/9/items')).contentType(MediaType.APPLICATION_JSON))
            .andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"Give the item a title."}', true))

        then:
        1 * service.saveItem(9, 0, null, 'tony') >> { throw new IllegalArgumentException('Give the item a title.') }
    }

    @Unroll
    def "add item should answer 400 invalid id and never reach the service when the id is #scenario"() {

        when:
        mvc.perform(json(asUser(post('/api/daily-work/entries/' + id + '/items')), '{"title":"T"}'))
            .andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"invalid id"}', true))

        then:
        0 * service._

        where:
        scenario    | id
        'zero'      | 0
        'negative'  | -1
    }

    @Unroll
    def "add item should answer #code when the service #scenario"() {

        when:
        mvc.perform(json(asUser(post('/api/daily-work/entries/9/items')), '{"title":"T"}'))
            .andExpect(status().is(code))
            .andExpect(content().json('{"error":"' + message + '"}', true))

        then:
        1 * service.saveItem(9, 0, _, 'tony') >> { throw thrown }

        where:
        scenario               | thrown                                                                                   || code | message
        'refuses the input'    | new IllegalArgumentException('Keep an item to 300 characters. Put the rest in a note on it.') || 400  | 'Keep an item to 300 characters. Put the rest in a note on it.'
        'refuses a repeat'     | new SaveRefusedException('That item is already on this story. Nothing was saved.')        || 409  | 'That item is already on this story. Nothing was saved.'
    }

    @Unroll
    def "add item should answer 400 and never reach the service when the body is #scenario"() {

        when:
        mvc.perform(json(asUser(post('/api/daily-work/entries/9/items')), body)).andExpect(status().isBadRequest())

        then:
        0 * service._

        where:
        scenario                  | body
        'broken JSON'             | '{"title":'
        'an array'                | '[]'
        'a bad due date'          | '{"title":"T","dueDate":"next week"}'
        'a parent id as words'    | '{"title":"T","parentId":"four"}'
    }

    // ---- PUT /entries/{id}/items/{itemId} (Story 6936) -----------------------------------------

    def "edit item should save under the item id and answer the id when the body is valid"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/entries/9/items/21')), '{"title":"Call Ron","dueDate":"2026-12-11"}'))
            .andExpect(status().isOk())
            .andExpect(content().json('{"id":21}', true))

        then:
        1 * service.saveItem(9, 21, new ItemDraft(null, 'Call Ron', getLocalDate('12/11/2026'), null), 'tony') >> 21
    }

    @Unroll
    def "edit item should answer 400 invalid id and never reach the service when #scenario"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/entries/' + id + '/items/' + itemId)), '{"title":"T"}'))
            .andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"invalid id"}', true))

        then:
        0 * service._

        where:
        scenario                      | id | itemId
        'the story id is zero'        | 0  | 21
        'the story id is negative'    | -1 | 21
        'the item id is zero'         | 9  | 0
        'the item id is negative'     | 9  | -1
    }

    @Unroll
    def "edit item should answer #code when the service #scenario"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/entries/9/items/21')), '{"title":"T"}'))
            .andExpect(status().is(code))
            .andExpect(content().json('{"error":"' + message + '"}', true))

        then:
        1 * service.saveItem(9, 21, _, 'tony') >> { throw thrown }

        where:
        scenario               | thrown                                                                               || code | message
        'refuses the input'    | new IllegalArgumentException('Give the item a title.')                               || 400  | 'Give the item a title.'
        'finds the item gone'  | new SaveRefusedException('That item is no longer in Echo. Nothing was saved.')       || 409  | 'That item is no longer in Echo. Nothing was saved.'
    }

    // ---- PUT /entries/{id}/items/order (Story 6936) --------------------------------------------

    def "arrange should pass the parent and the ids in order and answer the count arranged"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/entries/9/items/order')), '{"parentId":4,"itemIds":[3,1,2]}'))
            .andExpect(status().isOk())
            .andExpect(content().json('{"arranged":3}', true))

        then:
        1 * service.arrangeItems(9, new ItemOrder(4, [3, 1, 2]), 'tony') >> 3
        0 * service.saveItem(*_)
    }

    def "arrange should pass a null order to the service and answer 400 when there is no body"() {

        when:
        mvc.perform(asUser(put('/api/daily-work/entries/9/items/order')).contentType(MediaType.APPLICATION_JSON))
            .andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"itemIds is required"}', true))

        then:
        1 * service.arrangeItems(9, null, 'tony') >> { throw new IllegalArgumentException('itemIds is required') }
    }

    @Unroll
    def "arrange should answer #code when the service #scenario"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/entries/' + id + '/items/order')), '{"itemIds":[1]}'))
            .andExpect(status().is(code))
            .andExpect(content().json('{"error":"' + message + '"}', true))

        then:
        1 * service.arrangeItems(id, new ItemOrder(null, [1]), 'tony') >> { throw thrown }

        where:
        scenario                   | id | thrown                                                                         || code | message
        'refuses a zero id'        | 0  | new IllegalArgumentException('invalid id')                                     || 400  | 'invalid id'
        'refuses too many ids'     | 9  | new IllegalArgumentException('Arrange up to 500 items at a time.')             || 400  | 'Arrange up to 500 items at a time.'
        'finds the story gone'     | 9  | new SaveRefusedException('That story is no longer in Echo. Nothing was saved.') || 409  | 'That story is no longer in Echo. Nothing was saved.'
    }

    // ---- PUT /items/{itemId}/status (Story 6936) -----------------------------------------------

    def "item status should pass the status, the day and the writer and answer the story's id"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/items/21/status')), '{"status":"done","day":"2026-12-04"}'))
            .andExpect(status().isOk())
            .andExpect(content().json('{"entryId":9}', true))

        then:
        1 * service.setItemStatus(21, new ItemStatus('done', getLocalDate('12/04/2026')), 'tony') >> 9
    }

    def "item status should pass a null body to the service and answer 400 when there is no body"() {

        when:
        mvc.perform(asUser(put('/api/daily-work/items/21/status')).contentType(MediaType.APPLICATION_JSON))
            .andExpect(status().isBadRequest())
            .andExpect(content().json('{"error":"status is open, done or skipped"}', true))

        then:
        1 * service.setItemStatus(21, null, 'tony') >> { throw new IllegalArgumentException('status is open, done or skipped') }
    }

    @Unroll
    def "item status should answer #code when the service #scenario"() {

        when:
        mvc.perform(json(asUser(put('/api/daily-work/items/' + itemId + '/status')), '{"status":"done"}'))
            .andExpect(status().is(code))
            .andExpect(content().json('{"error":"' + message + '"}', true))

        then:
        1 * service.setItemStatus(itemId, new ItemStatus('done', null), 'tony') >> { throw thrown }

        where:
        scenario                 | itemId | thrown                                                                         || code | message
        'refuses a zero id'      | 0      | new IllegalArgumentException('invalid id')                                     || 400  | 'invalid id'
        'finds the item gone'    | 21     | new SaveRefusedException('That item is no longer in Echo. Nothing was saved.') || 409  | 'That item is no longer in Echo. Nothing was saved.'
    }

    @Unroll
    def "item status should answer 400 and never reach the service when #scenario"() {

        when:
        mvc.perform(json(asUser(put(path)), body)).andExpect(status().isBadRequest())

        then:
        0 * service._

        where:
        scenario                  | path                                  | body
        'the id is not a number'  | '/api/daily-work/items/abc/status'    | '{"status":"done"}'
        'the day is not a date'   | '/api/daily-work/items/21/status'     | '{"status":"done","day":"today"}'
        'the JSON is broken'      | '/api/daily-work/items/21/status'     | '{"status":'
    }

    // ---- DELETE /items/{itemId} (Story 6936) ---------------------------------------------------

    @Unroll
    def "delete item should pass day #day and answer ok when the item exists and the day is #scenario"() {

        given:
        MockHttpServletRequestBuilder b = asUser(delete('/api/daily-work/items/21'))
        if (value != null) b.param('day', value)

        when:
        mvc.perform(b)
            .andExpect(status().isOk())
            .andExpect(content().json('{"ok":true}', true))

        then:
        1 * service.deleteItem(21, day, 'tony') >> true

        where:
        scenario      | value        || day
        'sent'        | '2026-12-04' || LocalDate.of(2026, 12, 4)
        'left out'    | null         || null
    }

    @Unroll
    def "delete item should answer 404 when the item is #scenario"() {

        when:
        mvc.perform(asUser(delete('/api/daily-work/items/' + id)))
            .andExpect(status().isNotFound())
            .andExpect(content().json('{"error":"That action item is not in Echo."}', true))

        then:
        1 * service.deleteItem(id, null, 'tony') >> false

        where:
        scenario          | id
        'already gone'    | 21
        'id zero'         | 0
    }

    @Unroll
    def "delete item should answer 400 and never reach the service when #scenario"() {

        when:
        mvc.perform(asUser(delete(path))).andExpect(status().isBadRequest())

        then:
        0 * service._

        where:
        scenario                  | path
        'the id is not a number'  | '/api/daily-work/items/abc'
        'the day is not a date'   | '/api/daily-work/items/21?day=12/04/2026'
    }

    // ---- helpers -------------------------------------------------------------------------------

    private static Entry entry(int id, String notes, String preview, boolean cut) {
        LocalDateTime t = getLocalDateTime('11/25/2026 09:30')
        new Entry(id, t, 'Fixed the batch', 'CLM-1', 2, 'Claims', 3, 'Jira', 45, true, notes, preview, cut,
                  [new EntryContact(12, 'Jill'), new EntryContact(7, 'Ron')], ['https://a.example'], 'tony', t, null, null)
    }

    private static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder b, String body) {
        b.contentType(MediaType.APPLICATION_JSON).content(body)
    }

    private static MockHttpServletRequestBuilder call(String method, String path, String body) {
        MockHttpServletRequestBuilder b = request(HttpMethod.valueOf(method), path)
        body == null ? b : json(b, body)
    }
}
