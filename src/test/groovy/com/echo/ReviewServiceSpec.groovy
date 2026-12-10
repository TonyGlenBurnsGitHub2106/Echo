package com.echo
// Story 7051 (Echo, Story 5653): Reviews -- what the service checks before the procs see it, and what it answers.

import java.time.LocalDate
import java.time.LocalDateTime
import com.echo.ReviewModels.Detail
import com.echo.ReviewModels.FindingDraft
import com.echo.ReviewModels.Kind
import com.echo.ReviewModels.KindDraft
import com.echo.ReviewModels.Link
import com.echo.ReviewModels.LinkDraft
import com.echo.ReviewModels.Review
import com.echo.ReviewModels.ReviewDraft
import com.echo.ReviewModels.RoundDraft
import spock.lang.Unroll

class ReviewServiceSpec extends EchoSpockBaseSpec {

    ReviewRepository repo = Mock()
    ReviewService service = new ReviewService(repo)

    static Review review(int id, int kindId = 1, String status = 'open') {
        new Review(id, 'Retry cap', 'CB-1', null, kindId, 'Code review', 'code', 3, 'Matt', null, null, null, null, status,
            null, null, null, null, 'tony', LocalDateTime.of(2026, 12, 9, 9, 0), null, null, 0, 0, 0, 0, null, null, null)
    }

    static Kind kind(int id, String template) { new Kind(id, 'code', 'Code review', template, 10, true) }

    // ---- Story 7061: a story's reviews ------------------------------------------------------------------------------

    def "forStory should answer the reviews tied to that story"() {
        when:
        def list = service.forStory(142)

        then:
        1 * repo.forStory(142) >> [review(7), review(9, 1, 'closed')]
        list*.id() == [7, 9]
    }

    @Unroll
    def "forStory should refuse a story id of #id and read nothing"() {
        when:
        service.forStory(id)

        then:
        thrown(IllegalArgumentException)
        0 * repo.forStory(_)

        where:
        id << [0, -1]
    }
    // ---- reviews ----------------------------------------------------------------------------------------------------

    def "a save trims what it is given, drops blanks and zero ids, and answers the saved review"() {
        when:
        def r = service.save(0, new ReviewDraft('  Retry cap ', '  ', ' https://x/pr/1 ', 1, 0, -2, 0, '   ', 0), 'tony')

        then:
        1 * repo.save(0, new ReviewDraft('Retry cap', null, 'https://x/pr/1', 1, null, null, null, null, null), 'tony') >> 7
        1 * repo.get(7) >> review(7)
        r.id() == 7
    }

    @Unroll
    def "#seq. a review is refused before the database when #why"() {
        when:
        service.save(0, draft, 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message == message
        0 * repo._

        where:
        seq | why                  | draft                                                                      | message
        1   | 'nothing is sent'    | null                                                                       | 'Nothing to save.'
        2   | 'the title is blank' | new ReviewDraft(' ', null, null, 1, null, null, null, null, null)          | 'Give the review a title.'
        3   | 'the title is long'  | new ReviewDraft('x' * 201, null, null, 1, null, null, null, null, null)    | 'A title holds 200 characters at most.'
        4   | 'no kind is picked'  | new ReviewDraft('A', null, null, null, null, null, null, null, null)       | 'Pick the kind of review.'
        5   | 'the key is long'    | new ReviewDraft('A', 'k' * 101, null, 1, null, null, null, null, null)     | 'A subject key holds 100 characters at most.'
        6   | 'a script address'   | new ReviewDraft('A', null, 'javascript:alert(1)', 1, null, null, null, null, null) | 'That kind of address cannot be a link.'
    }

    def "a save the database finds gone is a refusal"() {
        given:
        repo.save(*_) >> 9
        repo.get(9) >> null

        when:
        service.save(9, new ReviewDraft('A', null, null, 1, null, null, null, null, null), 'tony')

        then:
        thrown(SaveRefusedException)
    }

    @Unroll
    def "#seq. search sends status #sent for #given"() {
        when:
        service.search(' retry ', given, 0, null, 0)

        then:
        1 * repo.search('retry', sent, null, null, 500) >> []

        where:
        seq | given    | sent
        1   | null     | 'active'
        2   | ' '      | 'active'
        3   | 'CLOSED' | 'closed'
        4   | 'all'    | 'all'
    }

    def "search refuses a status it does not know"() {
        when:
        service.search(null, 'gone', null, null, 10)

        then:
        thrown(IllegalArgumentException)
        0 * repo._
    }

    def "the review page is the review, its rounds, findings and links; a gone review is null"() {
        given:
        repo.get(4) >> review(4)
        repo.get(5) >> null

        when:
        Detail d = service.detail(4)

        then:
        1 * repo.rounds(4) >> []
        1 * repo.findings(4) >> []
        1 * repo.links(4) >> []
        d.review().id() == 4
        service.detail(5) == null
        service.detail(0) == null
    }

    @Unroll
    def "#seq. setting the status to #given is #outcome"() {
        given:
        repo.setStatus(4, _, 'tony') >> true
        repo.get(4) >> review(4, 1, 'closed')

        when:
        def err = null
        try { service.setStatus(4, given, 'tony') } catch (IllegalArgumentException e) { err = e }

        then:
        (err == null) == ok

        where:
        seq | given     | ok    | outcome
        1   | 'closed'  | true  | 'saved'
        2   | ' Open '  | true  | 'saved'
        3   | 'changes' | true  | 'saved'
        4   | 'done'    | false | 'refused'
        5   | null      | false | 'refused'
    }

    // ---- rounds -----------------------------------------------------------------------------------------------------

    def "a new round with no summary starts from its kind's template"() {
        given:
        repo.get(4) >> review(4, 2)
        repo.kinds() >> [kind(1, 'one'), kind(2, '## Overall')]

        when:
        service.startRound(4, new RoundDraft('2026-12-09', null, '  '), 'tony')

        then:
        1 * repo.startRound(4, LocalDate.of(2026, 12, 9), '## Overall', 'tony') >> 11
    }

    def "a new round keeps a summary it is given, and a blank day is today"() {
        given:
        repo.get(4) >> review(4)

        when:
        service.startRound(4, new RoundDraft('', null, 'Mine'), 'tony')

        then:
        1 * repo.startRound(4, LocalDate.now(), 'Mine', 'tony') >> 11
        0 * repo.kinds()
    }

    def "a round on a gone review answers null"() {
        given:
        repo.get(4) >> null

        expect:
        service.startRound(4, null, 'tony') == null
    }

    @Unroll
    def "#seq. a round verdict of '#verdict' is #outcome"() {
        when:
        def err = null
        try { service.saveRound(3, new RoundDraft('2026-12-09', verdict, 'x'), 'tony') } catch (IllegalArgumentException e) { err = e }

        then:
        calls * repo.saveRound(3, LocalDate.of(2026, 12, 9), sent, 'x', 'tony') >> true
        (err == null) == (calls == 1)

        where:
        seq | verdict             | sent                | calls | outcome
        1   | 'changes'           | 'changes'           | 1     | 'saved'
        2   | 'Approved-Comments' | 'approved-comments' | 1     | 'saved'
        3   | ''                  | null                | 1     | 'saved as under way'
        4   | 'rejected'          | null                | 0     | 'refused'
    }

    def "a day that cannot be read is refused"() {
        when:
        service.saveRound(3, new RoundDraft('12/09/2026', null, null), 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message == 'That day could not be read. Use the date picker.'
    }

    // ---- findings ---------------------------------------------------------------------------------------------------

    def "a finding is trimmed and its status defaults to open"() {
        when:
        service.saveFinding(0, 3, new FindingDraft(' MUST ', ' A.java:1 ', ' Cap it ', ' It looped ', '  ', null), 'tony')

        then:
        1 * repo.saveFinding(0, 3, new FindingDraft('must', 'A.java:1', 'Cap it', 'It looped', null, 'open'), 'tony') >> 8
    }

    @Unroll
    def "#seq. a finding is refused when #why"() {
        when:
        service.saveFinding(0, 3, draft, 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message.startsWith(message)
        0 * repo._

        where:
        seq | why                          | draft                                                     | message
        1   | 'nothing is sent'            | null                                                      | 'Nothing to save.'
        2   | 'the severity is unknown'    | new FindingDraft('huge', null, 'x', 'y', null, null)      | 'Pick how much it matters'
        3   | 'the what is blank'          | new FindingDraft('nit', null, ' ', null, null, null)      | 'Say what to change.'
        4   | 'a must fix has no why'      | new FindingDraft('must', null, 'x', ' ', null, null)      | 'Say why.'
        5   | 'a should has no why'        | new FindingDraft('should', null, 'x', null, null, null)   | 'Say why.'
        6   | 'the status is carried'      | new FindingDraft('nit', null, 'x', null, null, 'carried') | 'A finding is open, fixed'
        7   | 'where is too long'          | new FindingDraft('nit', 'w' * 401, 'x', null, null, null) | 'Where holds 400'
    }

    @Unroll
    def "#seq. a #severity needs no why"() {
        when:
        service.saveFinding(0, 3, new FindingDraft(severity, null, 'x', null, null, null), 'tony')

        then:
        1 * repo.saveFinding(0, 3, _, 'tony') >> 1

        where:
        seq | severity
        1   | 'nit'
        2   | 'question'
        3   | 'praise'
    }

    def "a finding status is checked, then sent"() {
        when:
        def ok = service.setFindingStatus(5, ' Fixed ', 'tony')

        then:
        1 * repo.setFindingStatus(5, 'fixed', 'tony') >> true
        ok

        when:
        service.setFindingStatus(5, 'carried', 'tony')

        then:
        thrown(IllegalArgumentException)
    }

    @Unroll
    def "#seq. the finding search sends status #sent and severity #sev for (#given, #sevGiven)"() {
        when:
        service.searchFindings(' why ', given, sevGiven, -1, 9999)

        then:
        1 * repo.searchFindings('why', sent, sev, null, 500) >> []

        where:
        seq | given  | sevGiven | sent   | sev
        1   | null   | null     | 'live' | null
        2   | 'open' | 'MUST'   | 'open' | 'must'
        3   | 'all'  | ' '      | 'all'  | null
    }

    // ---- links and kinds --------------------------------------------------------------------------------------------

    def "a link is checked, saved and the review's links come back"() {
        when:
        def links = service.addLink(4, new LinkDraft(' https://x/pr/1 ', '  '), 'tony')

        then:
        1 * repo.addLink(4, 'https://x/pr/1', null, 'tony') >> 2
        1 * repo.links(4) >> [new Link(2, 4, 'https://x/pr/1', null, 'tony', null)]
        links.size() == 1
    }

    @Unroll
    def "#seq. a link is refused when #why"() {
        when:
        service.addLink(4, draft, 'tony')

        then:
        thrown(IllegalArgumentException)
        0 * repo._

        where:
        seq | why               | draft
        1   | 'nothing is sent' | null
        2   | 'no address'      | new LinkDraft('  ', 'A')
        3   | 'a data address'  | new LinkDraft('data:text/html,x', null)
    }

    def "a kind keeps its template and is offered unless told otherwise"() {
        when:
        def k = service.saveKind(0, new KindDraft(' Runbook ', ' ## Steps ', null), 'tony')

        then:
        1 * repo.saveKind(0, 'Runbook', '## Steps', true, 'tony') >> 5
        1 * repo.kinds() >> [new Kind(5, 'runbook', 'Runbook', '## Steps', 50, true)]
        k.code() == 'runbook'
    }

    def "a kind with no name is refused"() {
        when:
        service.saveKind(0, new KindDraft(' ', null, true), 'tony')

        then:
        thrown(IllegalArgumentException)
        0 * repo._
    }

    def "deleting nothing does not reach the database"() {
        expect:
        !service.delete(0)
        !service.deleteRound(-1, 'tony')
        !service.deleteFinding(0, 'tony')
        !service.deleteLink(0)
    }
}
