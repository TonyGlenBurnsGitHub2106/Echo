package com.echo
// Leonardo Story 7114 (Echo, Story 5653): Daily Work's meetings -- what the service checks before the procs see it,
// and what it answers.

import java.time.LocalDate
import java.time.LocalDateTime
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
}
