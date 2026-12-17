package com.echo
// Leonardo Story 7114 (Echo, Story 5653): Daily Work's meetings -- what the service checks before the procs see it,
// and what it answers.

import java.nio.file.Files
import java.nio.file.Path
import java.time.LocalDate
import java.time.LocalDateTime
import com.echo.MeetingFileModels.FileRow
import com.echo.MeetingModels.Attendee
import com.echo.MeetingModels.AttendeesRequest
import com.echo.MeetingModels.Link
import com.echo.MeetingModels.LinkDraft
import com.echo.MeetingModels.Minute
import com.echo.MeetingModels.MinuteDraft
import com.echo.MeetingModels.Note
import com.echo.MeetingModels.NoteDraft
import com.echo.MeetingModels.NoteFile
import com.echo.MeetingModels.StoryFile
import com.echo.MeetingModels.FromStoriesRequest
import com.echo.MeetingModels.Meeting
import com.echo.MeetingModels.MeetingDraft
import com.echo.MeetingModels.MeetingType
import com.echo.MeetingModels.Search
import spock.lang.Unroll

class MeetingServiceSpec extends EchoSpockBaseSpec {

    MeetingRepository repo = Mock()
    MeetingService service = new MeetingService(repo)

    static final LocalDate DAY = LocalDate.of(2026, 12, 17)

    static Meeting meeting(int id, Integer rating = null) {
        new Meeting(id, 'Stand-up', DAY, '09:30', 1, 'Stand-up', 2, 'Claims', rating, false, null,
            'Talked retries', false, null, null, null, 'held', false, null, null, 'tony',
            LocalDateTime.of(2026, 12, 17, 9, 0), null, null)
    }

    static MeetingDraft draft(String title, String day, String time) {
        new MeetingDraft(title, day, time, null, null, null, null, null, null, null)
    }

    // ---- types ------------------------------------------------------------------------------------------------------

    def "a new kind of meeting is trimmed and answered"() {
        when:
        def t = service.addType('  Stand-up  ', 'tony')

        then:
        1 * repo.addType('Stand-up', 'tony') >> new MeetingType(3, 'Stand-up')
        t.id() == 3
    }

    @Unroll
    def "#seq. a kind of meeting is refused when #why"() {
        when:
        service.addType(name, 'tony')

        then:
        thrown(IllegalArgumentException)
        0 * repo._

        where:
        seq | why                | name
        1   | 'it is null'       | null
        2   | 'it is blank'      | '   '
        3   | 'it is too long'   | 'x' * 101
    }

    def "a kind of meeting of exactly 100 characters is kept"() {
        when:
        service.addType('x' * 100, 'tony')

        then:
        1 * repo.addType('x' * 100, 'tony') >> new MeetingType(4, 'x' * 100)
    }

    // ---- search -----------------------------------------------------------------------------------------------------

    def "a search with nothing given finds all, 500 at most, cancelled ones in, deleted and whole notes out"() {
        when:
        service.search(null, null, null, null, null, null, null, null, null, null, null)

        then:
        1 * repo.search(new Search(null, null, null, 'all', null, null, null, true, false, false, 500)) >> []
    }

    def "a blank search text is sent as null and a when of blank is all"() {
        when:
        service.search('   ', '', ' ', '  ', null, null, null, null, null, null, null)

        then:
        1 * repo.search({ Search s -> s.text() == null && s.when() == 'all' && s.from() == null && s.to() == null }) >> []
    }

    def "a search passes its filters on, trimmed and lowered"() {
        when:
        service.search(' retry ', '2026-12-01', '2026-12-17', ' HELD ', 1, 2, 3, false, true, true, 50)

        then:
        1 * repo.search(new Search('retry', LocalDate.of(2026, 12, 1), DAY, 'held', 1, 2, 3, false, true, true, 50)) >> []
    }

    def "a search with the days reversed swaps them"() {
        when:
        service.search(null, '2026-12-17', '2026-12-01', null, null, null, null, null, null, null, null)

        then:
        1 * repo.search({ Search s -> s.from() == LocalDate.of(2026, 12, 1) && s.to() == DAY }) >> []
    }

    @Unroll
    def "#seq. a search asked for #top rows sends #sent"() {
        when:
        service.search(null, null, null, null, null, null, null, null, null, null, top)

        then:
        1 * repo.search({ Search s -> s.top() == sent }) >> []

        where:
        seq | top   | sent
        1   | null  | 500
        2   | 0     | 500
        3   | -5    | 500
        4   | 20    | 20
        5   | 5000  | 5000
        6   | 9999  | 5000
    }

    @Unroll
    def "#seq. a search is refused before the database when #why"() {
        when:
        service.search(null, from, to, whenText, null, null, null, null, null, null, null)

        then:
        thrown(IllegalArgumentException)
        0 * repo._

        where:
        seq | why                         | from         | to     | whenText
        1   | 'the when is unknown'       | null         | null   | 'someday'
        2   | 'the from day is not a day' | '12/01/2026' | null   | null
        3   | 'the to day is not a day'   | null         | 'soon' | null
    }

    // ---- save -------------------------------------------------------------------------------------------------------

    def "a save trims, pads the hour, drops blanks and zero ids, and answers the saved meeting"() {
        when:
        def m = service.save(0, new MeetingDraft('  Stand-up ', ' 2026-12-17 ', ' 9:30 ', 0, -1, 0, null, '  ', '   ', 0), 'tony')

        then:
        1 * repo.save(0, 'Stand-up', DAY, '09:30', null, null, null, false, null, null, null, 'tony') >> 12
        1 * repo.get(12) >> meeting(12)
        m.id() == 12
    }

    def "a save keeps what it is given when it is good"() {
        when:
        service.save(12, new MeetingDraft('Planning', '2026-12-17', '14:05', 1, 2, 4, false, null, ' Notes here ', 77), 'tony')

        then:
        1 * repo.save(12, 'Planning', DAY, '14:05', 1, 2, 4, false, null, 'Notes here', 77, 'tony') >> 12
        1 * repo.get(12) >> meeting(12, 4)
    }

    def "a reason is dropped when the meeting was not cancelled"() {
        when:
        service.save(0, new MeetingDraft('A', '2026-12-17', null, null, null, null, false, 'Out sick', null, null), 'tony')

        then:
        1 * repo.save(0, 'A', DAY, null, null, null, null, false, null, null, null, 'tony') >> 5
        1 * repo.get(5) >> meeting(5)
    }

    def "a cancelled meeting keeps its trimmed reason"() {
        when:
        service.save(0, new MeetingDraft('A', '2026-12-17', null, null, null, null, true, '  Out sick ', null, null), 'tony')

        then:
        1 * repo.save(0, 'A', DAY, null, null, null, null, true, 'Out sick', null, null, 'tony') >> 5
        1 * repo.get(5) >> meeting(5)
    }

    def "a day sent with a time on the end is read as its day"() {
        when:
        service.save(0, draft('A', '2026-12-17T00:00:00', null), 'tony')

        then:
        1 * repo.save(0, 'A', DAY, _, _, _, _, _, _, _, _, _) >> 5
        1 * repo.get(5) >> meeting(5)
    }

    def "a save with nothing sent is refused"() {
        when:
        service.save(0, null, 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message == 'Nothing to save.'
        0 * repo._
    }

    @Unroll
    def "#seq. a meeting is refused before the database when #why"() {
        when:
        service.save(0, draft(title, day, time), 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message.startsWith(message)
        0 * repo._

        where:
        seq | why                       | title     | day          | time    | message
        1   | 'the title is blank'      | '  '      | '2026-12-17' | null    | 'Give the meeting a title.'
        2   | 'the title is null'       | null      | '2026-12-17' | null    | 'Give the meeting a title.'
        3   | 'the title is too long'   | 'x' * 201 | '2026-12-17' | null    | 'A title holds 200 characters at most.'
        4   | 'there is no day'         | 'A'       | null         | null    | 'Give the meeting its day.'
        5   | 'the day is blank'        | 'A'       | '  '         | null    | 'Give the meeting its day.'
        6   | 'the day is not a day'    | 'A'       | 'soon'       | null    | 'The day must be a date like'
        7   | 'the hour is past 23'     | 'A'       | '2026-12-17' | '25:00' | 'The start time must look like 09:30.'
        8   | 'the minute is one digit' | 'A'       | '2026-12-17' | '9:5'   | 'The start time must look like 09:30.'
        9   | 'the time is words'       | 'A'       | '2026-12-17' | 'noon'  | 'The start time must look like 09:30.'
    }

    def "a title of exactly 200 characters is kept"() {
        when:
        service.save(0, draft('x' * 200, '2026-12-17', null), 'tony')

        then:
        1 * repo.save(0, 'x' * 200, _, _, _, _, _, _, _, _, _, _) >> 5
        1 * repo.get(5) >> meeting(5)
    }

    @Unroll
    def "#seq. a rating of #rating is refused"() {
        when:
        service.save(0, new MeetingDraft('A', '2026-12-17', null, null, null, rating, null, null, null, null), 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message == 'A rating is 1 to 5 stars.'
        0 * repo._

        where:
        seq | rating
        1   | 6
        2   | -1
    }

    def "a cancelled meeting with no reason is refused"() {
        when:
        service.save(0, new MeetingDraft('A', '2026-12-17', null, null, null, null, true, '   ', null, null), 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message == 'Say why the meeting was cancelled.'
        0 * repo._
    }

    def "a reason longer than 500 characters is refused"() {
        when:
        service.save(0, new MeetingDraft('A', '2026-12-17', null, null, null, null, true, 'r' * 501, null, null), 'tony')

        then:
        thrown(IllegalArgumentException)
        0 * repo._
    }

    def "notes longer than 100,000 characters are refused"() {
        when:
        service.save(0, new MeetingDraft('A', '2026-12-17', null, null, null, null, null, null, 'n' * 100001, null), 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message == 'Those notes are too long.'
        0 * repo._
    }

    // ---- rating -----------------------------------------------------------------------------------------------------

    def "a rating answers the meeting when the database took it"() {
        when:
        def m = service.setRating(12, 4, 'tony')

        then:
        1 * repo.setRating(12, 4, 'tony') >> true
        1 * repo.get(12) >> meeting(12, 4)
        m.rating() == 4
    }

    def "a rating on a gone meeting answers null"() {
        when:
        def m = service.setRating(9, 3, 'tony')

        then:
        1 * repo.setRating(9, 3, 'tony') >> false
        0 * repo.get(_)
        m == null
    }

    def "a rating of zero clears it"() {
        when:
        service.setRating(12, 0, 'tony')

        then:
        1 * repo.setRating(12, null, 'tony') >> true
        1 * repo.get(12) >> meeting(12)
    }

    def "a rating of 6 is refused before the database"() {
        when:
        service.setRating(12, 6, 'tony')

        then:
        thrown(IllegalArgumentException)
        0 * repo._
    }

    // ---- story candidates -------------------------------------------------------------------------------------------

    def "story candidates send a trimmed text, or null when blank, 300 at most"() {
        when:
        service.storyCandidates(' sync ')
        service.storyCandidates('  ')

        then:
        1 * repo.storyCandidates('sync', 300) >> []
        1 * repo.storyCandidates(null, 300) >> []
    }

    // ---- bring in from stories --------------------------------------------------------------------------------------

    def "bringing in from stories is refused when nothing is sent"() {
        when:
        service.fromStories(null, 'tony')

        then:
        thrown(IllegalArgumentException)
        0 * repo._
    }

    def "a request with no list of ids is refused"() {
        when:
        service.fromStories(new FromStoriesRequest(null, null, null), 'tony')

        then:
        thrown(IllegalArgumentException)
        0 * repo._
    }

    def "a request with an empty list of ids is refused"() {
        when:
        service.fromStories(new FromStoriesRequest([], null, null), 'tony')

        then:
        thrown(IllegalArgumentException)
        0 * repo._
    }

    def "a request where no id is a real one is refused"() {
        when:
        service.fromStories(new FromStoriesRequest([null, 0, -4], null, null), 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message == 'Pick the stories to bring in.'
        0 * repo._
    }

    def "more than 200 stories at a time are refused"() {
        when:
        service.fromStories(new FromStoriesRequest((1..201).toList(), null, null), 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message == 'Bring in 200 stories at most at a time.'
        0 * repo._
    }

    def "201 ids that repeat down to 200 are brought in"() {
        when:
        def r = service.fromStories(new FromStoriesRequest((1..200).toList() + [1], null, null), 'tony')

        then:
        200 * repo.fromStory(_, null, true, 'tony') >> []
        r.storiesMoved() == 200
    }

    def "null, non-positive and repeated ids are dropped, one meeting per day by default, and a zero type is none"() {
        when:
        def r = service.fromStories(new FromStoriesRequest([3, null, -1, 0, 3, 5], 0, null), 'tony')

        then:
        1 * repo.fromStory(3, null, true, 'tony') >> [10, 11]
        1 * repo.fromStory(5, null, true, 'tony') >> [12]
        0 * repo._
        r.meetingIds() == [10, 11, 12]
        r.storiesMoved() == 2
        r.refused() == []
    }

    def "one meeting in all is passed on with the type picked"() {
        when:
        service.fromStories(new FromStoriesRequest([7], 2, false), 'tony')

        then:
        1 * repo.fromStory(7, 2, false, 'tony') >> [20]
    }

    def "a long reason on a meeting that was not cancelled is dropped, not refused"() {
        when:
        def m = service.save(0, new MeetingDraft('A', '2026-12-17', null, null, null, null, false, 'r' * 501, null, null), 'tony')

        then:
        1 * repo.save(0, 'A', LocalDate.of(2026, 12, 17), null, null, null, null, false, null, null, null, 'tony') >> 7
        1 * repo.get(7) >> meeting(7)
        m.id() == 7
    }

    def "a meeting saved but not read back is a refusal that says so, never an empty answer"() {
        given:
        repo.save(*_) >> 7
        repo.get(7) >> null

        when:
        service.save(0, new MeetingDraft('A', '2026-12-17', null, null, null, null, false, null, null, null), 'tony')

        then:
        def ex = thrown(SaveRefusedException)
        ex.message.contains('could not read it back')
    }

    def "any other failure on one story is named and the others still come in"() {
        given:
        repo.fromStory(3, _, _, _) >> { throw new IllegalStateException('connection reset') }
        repo.fromStory(5, _, _, _) >> [12]

        when:
        def r = service.fromStories(new FromStoriesRequest([3, 5], null, null), 'tony')

        then:
        r.meetingIds() == [12]
        r.storiesMoved() == 1
        r.refused() == ['W-3: Echo could not bring it in. Nothing was changed on it.']
    }

    def "search sends ids of zero or less as none"() {
        when:
        service.search(null, null, null, null, 0, -1, 0, null, null, null, null)

        then:
        1 * repo.search({ it.typeId() == null && it.teamId() == null && it.entryId() == null }) >> []
    }

    def "a refused story is named with its words and the others still come in"() {
        given:
        repo.fromStory(3, _, _, _) >> [10]
        repo.fromStory(4, _, _, _) >> { throw new SaveRefusedException('That story has no notes. Nothing was saved.') }
        repo.fromStory(5, _, _, _) >> [12, 13]

        when:
        def r = service.fromStories(new FromStoriesRequest([3, 4, 5], null, null), 'tony')

        then:
        r.meetingIds() == [10, 12, 13]
        r.storiesMoved() == 2
        r.refused() == ['W-4: That story has no notes. Nothing was saved.']
    }

    def "when every story is refused nothing is counted as moved"() {
        given:
        repo.fromStory(_, _, _, _) >> { throw new SaveRefusedException('Gone.') }

        when:
        def r = service.fromStories(new FromStoriesRequest([1, 2], null, null), 'tony')

        then:
        r.meetingIds() == []
        r.storiesMoved() == 0
        r.refused() == ['W-1: Gone.', 'W-2: Gone.']
    }

    // ---- pass-throughs ----------------------------------------------------------------------------------------------

    def "delete, restore, get and types go straight to the database"() {
        when:
        def d = service.delete(4, 'tony')
        def r = service.restore(4, 'tony')
        def g = service.get(4)
        def t = service.types()

        then:
        1 * repo.delete(4, 'tony') >> true
        1 * repo.restore(4, 'tony') >> false
        1 * repo.get(4) >> meeting(4)
        1 * repo.types() >> [new MeetingType(1, 'Stand-up')]
        d
        !r
        g.id() == 4
        t*.name() == ['Stand-up']
    }

    // ---- Leonardo Story 7115: the detail ----------------------------------------------------------------------------

    def "the detail of a meeting that is not there is null, and nothing else is read"() {
        when:
        def d = service.detail(9)

        then:
        1 * repo.get(9) >> null
        0 * repo._
        d == null
    }

    def "the detail holds the meeting with its notes, who was there, minutes, links and files on notes"() {
        given:
        def note = new Note(31, 12, DAY, 'Agenda', 'Body', 'tony', LocalDateTime.of(2026, 12, 17, 9, 0), null, null)
        def who = new Attendee(1, 7, 'Rex')
        def minute = new Minute(40, 12, 'action', 'Send the plan', 7, 'Rex', DAY, false, 1, 'tony', LocalDateTime.of(2026, 12, 17, 9, 5))
        def link = new Link(50, 12, 'https://example.test/plan', 'Plan', 1)
        def nf = new NoteFile(31, 900, 'Plan', 'plan.txt', 5L)

        when:
        def d = service.detail(12)

        then:
        1 * repo.get(12) >> meeting(12)
        1 * repo.notes(12) >> [note]
        1 * repo.attendees(12) >> [who]
        1 * repo.minutes(12) >> [minute]
        1 * repo.links(12) >> [link]
        1 * repo.noteFiles(12) >> [nf]
        d.meeting().id() == 12
        d.notes() == [note]
        d.attendees() == [who]
        d.minutes() == [minute]
        d.links() == [link]
        d.noteFiles() == [nf]
    }

    // ---- Leonardo Story 7115: notes ---------------------------------------------------------------------------------

    def "a note is trimmed and passed on with its meeting and its own id"() {
        when:
        def id = service.saveNote(12, 31, new NoteDraft(' 2026-12-17 ', '  Agenda  ', '  Body  '), 'tony')

        then:
        1 * repo.saveNote(31, 12, DAY, 'Agenda', 'Body', 'tony') >> 31
        id == 31
    }

    def "a label alone is sent as the note's text"() {
        when:
        service.saveNote(12, 0, new NoteDraft('2026-12-17', ' Agenda ', '   '), 'tony')

        then:
        1 * repo.saveNote(0, 12, DAY, 'Agenda', 'Agenda', 'tony') >> 32
    }

    def "a blank label is sent as null"() {
        when:
        service.saveNote(12, 0, new NoteDraft('2026-12-17', '   ', 'Body'), 'tony')

        then:
        1 * repo.saveNote(0, 12, DAY, null, 'Body', 'tony') >> 33
    }

    def "a note with nothing sent is refused"() {
        when:
        service.saveNote(12, 0, null, 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message == 'Nothing to save.'
        0 * repo._
    }

    @Unroll
    def "#seq. a note is refused before the database when #why"() {
        when:
        service.saveNote(12, 0, new NoteDraft(day, label, text), 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message.startsWith(message)
        0 * repo._

        where:
        seq | why                          | day          | label     | text          | message
        1   | 'there is no day'            | null         | 'A'       | 'B'           | 'A note needs its day.'
        2   | 'the day is blank'           | '  '         | 'A'       | 'B'           | 'A note needs its day.'
        3   | 'the day is not a day'       | 'soon'       | 'A'       | 'B'           | 'The day must be a date like'
        4   | 'the label is too long'      | '2026-12-17' | 'x' * 201 | 'B'           | 'A label holds 200 characters at most.'
        5   | 'there is no text or label'  | '2026-12-17' | '  '      | '   '         | 'Write the note, or give it a label.'
        6   | 'both are null'              | '2026-12-17' | null      | null          | 'Write the note, or give it a label.'
        7   | 'the text is too long'       | '2026-12-17' | null      | 'n' * 100001  | 'That note is too long.'
    }

    def "a label of exactly 200 characters and a text of exactly 100,000 are kept"() {
        when:
        service.saveNote(12, 0, new NoteDraft('2026-12-17', 'x' * 200, 'n' * 100000), 'tony')

        then:
        1 * repo.saveNote(0, 12, DAY, 'x' * 200, 'n' * 100000, 'tony') >> 34
    }

    // ---- Leonardo Story 7115: who was there -------------------------------------------------------------------------

    @Unroll
    def "#seq. who was there with #why is sent as an empty list"() {
        when:
        service.setAttendees(12, req, 'tony')

        then:
        1 * repo.setAttendees(12, '', 'tony') >> 0

        where:
        seq | why                   | req
        1   | 'nothing sent'        | null
        2   | 'no list'             | new AttendeesRequest(null)
        3   | 'an empty list'       | new AttendeesRequest([])
        4   | 'only bad ids'        | new AttendeesRequest([null, 0, -3])
    }

    def "who was there drops nulls, zero, negatives and repeats, and keeps the order"() {
        when:
        def n = service.setAttendees(12, new AttendeesRequest([3, null, 0, -2, 7, 3, 7]), 'tony')

        then:
        1 * repo.setAttendees(12, '3,7', 'tony') >> 2
        n == 2
    }

    def "more than 200 people are refused"() {
        when:
        service.setAttendees(12, new AttendeesRequest((1..201).toList()), 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message == 'A meeting holds 200 people at most.'
        0 * repo._
    }

    def "201 ids that repeat down to 200 people are kept"() {
        when:
        service.setAttendees(12, new AttendeesRequest((1..200).toList() + [5]), 'tony')

        then:
        1 * repo.setAttendees(12, (1..200).join(','), 'tony') >> 200
    }

    // ---- Leonardo Story 7115: minutes -------------------------------------------------------------------------------

    def "a minute with nothing sent is refused"() {
        when:
        service.saveMinute(12, 0, null, 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message == 'Nothing to save.'
        0 * repo._
    }

    @Unroll
    def "#seq. a minute of kind '#kind' is saved as #sent"() {
        when:
        service.saveMinute(12, 0, new MinuteDraft(kind, ' Said it ', null, null, null), 'tony')

        then:
        1 * repo.saveMinute(0, 12, sent, 'Said it', null, null, false, 'tony') >> 40

        where:
        seq | kind          | sent
        1   | null          | 'note'
        2   | '   '         | 'note'
        3   | ' DECISION '  | 'decision'
        4   | 'Action'      | 'action'
        5   | 'note'        | 'note'
    }

    def "an action keeps its due day, its done and its person, and passes the minute's ids on"() {
        when:
        def id = service.saveMinute(12, 40, new MinuteDraft('action', 'Send the plan', 7, '2026-12-20', true), 'tony')

        then:
        1 * repo.saveMinute(40, 12, 'action', 'Send the plan', 7, LocalDate.of(2026, 12, 20), true, 'tony') >> 40
        id == 40
    }

    def "an action with no due day and no done sends null and false"() {
        when:
        service.saveMinute(12, 0, new MinuteDraft('action', 'Do it', null, '  ', null), 'tony')

        then:
        1 * repo.saveMinute(0, 12, 'action', 'Do it', null, null, false, 'tony') >> 41
    }

    @Unroll
    def "#seq. a #kind drops the due day and done it was given"() {
        when:
        service.saveMinute(12, 0, new MinuteDraft(kind, 'Said it', null, due, true), 'tony')

        then:
        1 * repo.saveMinute(0, 12, kind, 'Said it', null, null, false, 'tony') >> 42

        where:
        seq | kind       | due
        1   | 'note'     | '2026-12-20'
        2   | 'decision' | '2026-12-20'
        3   | 'note'     | 'soon'
    }

    @Unroll
    def "#seq. a minute's person of #contactId is sent as none"() {
        when:
        service.saveMinute(12, 0, new MinuteDraft('note', 'Said it', contactId, null, null), 'tony')

        then:
        1 * repo.saveMinute(0, 12, 'note', 'Said it', null, null, false, 'tony') >> 43

        where:
        seq | contactId
        1   | 0
        2   | -3
        3   | null
    }

    @Unroll
    def "#seq. a minute is refused before the database when #why"() {
        when:
        service.saveMinute(12, 0, new MinuteDraft(kind, text, null, due, null), 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message.startsWith(message)
        0 * repo._

        where:
        seq | why                            | kind     | text       | due    | message
        1   | 'the kind is unknown'          | 'todo'   | 'A'        | null   | 'A minute is a note, a decision or an action item.'
        2   | 'the text is blank'            | 'note'   | '   '      | null   | 'Write what was said, decided or to be done.'
        3   | 'the text is null'             | 'note'   | null       | null   | 'Write what was said, decided or to be done.'
        4   | 'the text is too long'         | 'note'   | 'x' * 2001 | null   | 'A line of the minutes holds 2000 characters at most.'
        5   | 'an action has a bad due day'  | 'action' | 'A'        | 'soon' | 'The due day must be a date like'
    }

    def "a minute of exactly 2000 characters is kept"() {
        when:
        service.saveMinute(12, 0, new MinuteDraft('note', 'x' * 2000, null, null, null), 'tony')

        then:
        1 * repo.saveMinute(0, 12, 'note', 'x' * 2000, null, null, false, 'tony') >> 44
    }

    @Unroll
    def "#seq. marking a minute done with #done sends #sent"() {
        when:
        def ok = service.setMinuteDone(40, done, 'tony')

        then:
        1 * repo.setMinuteDone(40, sent, 'tony') >> true
        ok

        where:
        seq | done  | sent
        1   | null  | false
        2   | false | false
        3   | true  | true
    }

    // ---- Leonardo Story 7115: links ---------------------------------------------------------------------------------

    def "a link is trimmed and passed on with its meeting and its own id"() {
        when:
        def id = service.saveLink(12, 50, new LinkDraft('  https://example.test/plan  ', '  Plan  '), 'tony')

        then:
        1 * repo.saveLink(50, 12, 'https://example.test/plan', 'Plan', 'tony') >> 50
        id == 50
    }

    @Unroll
    def "#seq. a link name of #why is sent as null"() {
        when:
        service.saveLink(12, 0, new LinkDraft('https://example.test', name), 'tony')

        then:
        1 * repo.saveLink(0, 12, 'https://example.test', null, 'tony') >> 51

        where:
        seq | why     | name
        1   | 'null'  | null
        2   | 'blank' | '   '
    }

    def "a link with nothing sent is refused"() {
        when:
        service.saveLink(12, 0, null, 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message == 'Nothing to save.'
        0 * repo._
    }

    @Unroll
    def "#seq. a link is refused before the database when #why"() {
        when:
        service.saveLink(12, 0, new LinkDraft(url, name), 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message.startsWith(message)
        0 * repo._

        where:
        seq | why                          | url                       | name      | message
        1   | 'the address is null'        | null                      | 'A'       | 'A link needs its address.'
        2   | 'the address is blank'       | '   '                     | 'A'       | 'A link needs its address.'
        3   | 'the address is too long'    | 'h' * 1001                | null      | 'An address holds 1000 characters at most.'
        4   | 'the name is too long'       | 'https://example.test'    | 'n' * 201 | "A link's name holds 200 characters at most."
        5   | 'it is javascript:'          | 'javascript:alert(1)'     | null      | 'A link cannot be a javascript:, vbscript: or data: address.'
        6   | 'it is JavaScript: in caps'  | 'JavaScript:alert(1)'     | null      | 'A link cannot be a javascript:, vbscript: or data: address.'
        7   | 'it is vbscript: after space'| '   vbscript:msgbox(1)'   | null      | 'A link cannot be a javascript:, vbscript: or data: address.'
        8   | 'it is DATA:'                | 'DATA:text/html,<b>x</b>' | null      | 'A link cannot be a javascript:, vbscript: or data: address.'
    }

    def "an address of exactly 1000 characters and a name of exactly 200 are kept"() {
        when:
        service.saveLink(12, 0, new LinkDraft('h' * 1000, 'n' * 200), 'tony')

        then:
        1 * repo.saveLink(0, 12, 'h' * 1000, 'n' * 200, 'tony') >> 52
    }

    // ---- Leonardo Story 7115: files on notes ------------------------------------------------------------------------

    @Unroll
    def "#seq. linking a file of #fileId to a note is refused before the database"() {
        when:
        service.linkNoteFile(31, fileId, 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message == 'Pick the file.'
        0 * repo._

        where:
        seq | fileId
        1   | null
        2   | 0
        3   | -4
    }

    def "a file is linked to a note under the signed-in name"() {
        when:
        service.linkNoteFile(31, 900, 'tony')

        then:
        1 * repo.linkNoteFile(31, 900, 'tony')
    }

    def "deleting a note, a minute or a link and unlinking a file go straight to the database"() {
        when:
        def n = service.deleteNote(31)
        def m = service.deleteMinute(40)
        def l = service.deleteLink(50)
        def u = service.unlinkNoteFile(31, 900)

        then:
        1 * repo.deleteNote(31) >> true
        1 * repo.deleteMinute(40) >> false
        1 * repo.deleteLink(50) >> true
        1 * repo.unlinkNoteFile(31, 900) >> false
        n
        !m
        l
        !u
    }

    // ---- Leonardo Story 7115: a story's files follow it into its meetings -------------------------------------------

    static FileRow fileRow(int id, int meetingId = 30) {
        new FileRow(id, meetingId, 'Stand-up', 'Plan', 'plan.txt', 'C:/x', 'meetings/x', 'text/plain', 5L, null, 1,
            'tony', 'tony', null, null)
    }

    static StoryFile storyFile(int fileId, String title, String folder, String storedName, int meetingId, List<Integer> noteIds,
                               String uploadedBy = null) {
        new StoryFile(fileId, title, 'plan.txt', folder, storedName, 'text/plain', 5L, 'The notes', uploadedBy, meetingId, noteIds)
    }

    static Path tempFile(String name, String text) {
        Path dir = Files.createTempDirectory('echo-meeting-spec')
        Files.writeString(dir.resolve(name), text)
        dir
    }

    def "without a file service the story's files are never read"() {
        when:
        def r = service.fromStories(new FromStoriesRequest([3], null, null), 'tony')

        then:
        1 * repo.fromStory(3, null, true, 'tony') >> [10]
        0 * repo.storyFiles(_)
        r.refused() == []
    }

    def "a story's file is copied onto the meeting it names and linked to each of its notes"() {
        given:
        MeetingFileService files = Mock()
        def svc = new MeetingService(repo, files)
        Path dir = tempFile('plan.txt', 'hello')

        when:
        def r = svc.fromStories(new FromStoriesRequest([3], null, null), 'tony')

        then:
        1 * repo.fromStory(3, null, true, 'tony') >> [10, 11]
        1 * repo.storyFiles(3) >> [storyFile(77, 'Plan', dir.toString(), 'plan.txt', 11, [31, 32])]
        1 * files.upload(11, 'Plan', 'The notes', 'plan.txt', 'text/plain', 5L, _ as InputStream, 'tony') >> fileRow(900, 11)
        1 * repo.linkNoteFile(31, 900, 'tony')
        1 * repo.linkNoteFile(32, 900, 'tony')
        r.meetingIds() == [10, 11]
        r.storiesMoved() == 1
        r.refused() == []
    }

    def "a copied file keeps the name of who first uploaded it"() {
        given:
        MeetingFileService files = Mock()
        def svc = new MeetingService(repo, files)
        Path dir = tempFile('plan.txt', 'hello')

        when:
        svc.fromStories(new FromStoriesRequest([3], null, null), 'tony')

        then:
        1 * repo.fromStory(3, _, _, _) >> [10]
        1 * repo.storyFiles(3) >> [storyFile(77, 'Plan', dir.toString(), 'plan.txt', 10, [], 'rex')]
        1 * files.upload(10, _, _, _, _, _, _, 'rex') >> fileRow(901, 10)
        0 * repo.linkNoteFile(*_)
    }

    def "a file whose bytes are missing is named and the others are still copied"() {
        given:
        MeetingFileService files = Mock()
        def svc = new MeetingService(repo, files)
        Path dir = tempFile('second.txt', 'hello')

        when:
        def r = svc.fromStories(new FromStoriesRequest([3], null, null), 'tony')

        then:
        1 * repo.fromStory(3, _, _, _) >> [10]
        1 * repo.storyFiles(3) >> [storyFile(77, 'Plan', dir.toString(), 'missing.txt', 10, [31]),
                                   storyFile(78, 'Second', dir.toString(), 'second.txt', 10, [])]
        1 * files.upload(10, 'Second', _, _, _, 5L, _, _) >> fileRow(902, 10)
        0 * files.upload(10, 'Plan', *_)
        0 * repo.linkNoteFile(*_)
        r.storiesMoved() == 1
        r.refused() == ['W-3: the file "Plan" was not copied: its bytes were not found.']
    }

    def "a file with no title is named by its file name"() {
        given:
        MeetingFileService files = Mock()
        def svc = new MeetingService(repo, files)
        Path dir = Files.createTempDirectory('echo-meeting-spec')

        when:
        def r = svc.fromStories(new FromStoriesRequest([3], null, null), 'tony')

        then:
        1 * repo.fromStory(3, _, _, _) >> [10]
        1 * repo.storyFiles(3) >> [storyFile(77, '  ', dir.toString(), 'missing.txt', 10, [])]
        r.refused() == ['W-3: the file "plan.txt" was not copied: its bytes were not found.']
    }

    def "a file the upload refuses is named and the others are still copied"() {
        given:
        MeetingFileService files = Mock()
        def svc = new MeetingService(repo, files)
        Path dir = tempFile('plan.txt', 'hello')
        Files.writeString(dir.resolve('second.txt'), 'hello')

        when:
        def r = svc.fromStories(new FromStoriesRequest([3], null, null), 'tony')

        then:
        1 * repo.fromStory(3, _, _, _) >> [10]
        1 * repo.storyFiles(3) >> [storyFile(77, 'Plan', dir.toString(), 'plan.txt', 10, [31]),
                                   storyFile(78, 'Second', dir.toString(), 'second.txt', 10, [32])]
        1 * files.upload(10, 'Plan', *_) >> { throw new IOException('disk full') }
        1 * files.upload(10, 'Second', *_) >> fileRow(903, 10)
        0 * repo.linkNoteFile(31, _, _)
        1 * repo.linkNoteFile(32, 903, 'tony')
        r.storiesMoved() == 1
        r.refused() == ['W-3: the file "Plan" was not copied.']   // never the exception's own words (a path could leak)
    }

    def "a file copied but not linked to its note is named"() {
        given:
        MeetingFileService files = Mock()
        def svc = new MeetingService(repo, files)
        Path dir = tempFile('plan.txt', 'hello')

        when:
        def r = svc.fromStories(new FromStoriesRequest([3], null, null), 'tony')

        then:
        1 * repo.fromStory(3, _, _, _) >> [10]
        1 * repo.storyFiles(3) >> [storyFile(77, 'Plan', dir.toString(), 'plan.txt', 10, [31])]
        1 * files.upload(*_) >> fileRow(904, 10)
        1 * repo.linkNoteFile(31, 904, 'tony') >> { throw new SaveRefusedException('That note is gone.') }
        r.refused() == ['W-3: "Plan" was copied but not linked to its note.']
    }

    def "a story whose files cannot be read is named, and its meetings stay"() {
        given:
        MeetingFileService files = Mock()
        def svc = new MeetingService(repo, files)

        when:
        def r = svc.fromStories(new FromStoriesRequest([3, 5], null, null), 'tony')

        then:
        1 * repo.fromStory(3, _, _, _) >> [10]
        1 * repo.fromStory(5, _, _, _) >> [12]
        1 * repo.storyFiles(3) >> { throw new IllegalStateException('connection reset') }
        1 * repo.storyFiles(5) >> []
        0 * files._
        r.meetingIds() == [10, 12]
        r.storiesMoved() == 2
        r.refused() == ['W-3: its meetings were made, but its files could not be read, so none were copied.']
    }

    def "a refused story never reads its files"() {
        given:
        MeetingFileService files = Mock()
        def svc = new MeetingService(repo, files)

        when:
        def r = svc.fromStories(new FromStoriesRequest([4], null, null), 'tony')

        then:
        1 * repo.fromStory(4, _, _, _) >> { throw new SaveRefusedException('That story has no notes. Nothing was saved.') }
        0 * repo.storyFiles(_)
        0 * files._
        r.storiesMoved() == 0
        r.refused() == ['W-4: That story has no notes. Nothing was saved.']
    }

    def "a link with a tab or a line break in its address is refused before the database"() {
        when:
        service.saveLink(4, 0, new LinkDraft(url, null), 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message == 'A link cannot hold a tab or a line break.'
        0 * repo._

        where:
        url << ['https://a.test/x' + (char) 9 + 'y', 'https://a.test/x' + (char) 10 + 'y', 'https://a.test/x' + (char) 13 + 'y']
    }

    // ---- Story 7118: attendance ----------------------------------------------------------------------------------------

    def "#seq. attendance #sent is sent as #code"() {
        when:
        def m = service.setAttendance(4, sent, 'tony')

        then:
        1 * repo.setAttendance(4, code, 'tony') >> true
        1 * repo.get(4) >> meeting(4)
        m.id() == 4

        where:
        seq | sent          || code
        1   | 'attended'    || 'attended'
        2   | ' Declined '  || 'declined'
        3   | null          || null
        4   | ''            || null
        5   | 'open'        || null
    }

    def "a bad attendance is refused before the database"() {
        when:
        service.setAttendance(4, 'maybe', 'tony')

        then:
        thrown(IllegalArgumentException)
        0 * repo._
    }

    def "attendance on a gone meeting answers null"() {
        when:
        def m = service.setAttendance(4, 'declined', 'tony')

        then:
        1 * repo.setAttendance(4, 'declined', 'tony') >> false
        0 * repo.get(_)
        m == null
    }
}