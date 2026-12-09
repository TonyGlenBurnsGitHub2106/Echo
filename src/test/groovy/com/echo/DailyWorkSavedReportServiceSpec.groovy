package com.echo
// Story 6961 (Echo, Story 5653): saved Daily Work reports -- what a save checks before the procs see it.

import java.time.LocalDateTime
import com.echo.DailyWorkSavedReportModels.SavedReport
import com.echo.DailyWorkSavedReportModels.SavedReportDraft
import spock.lang.Unroll

class DailyWorkSavedReportServiceSpec extends EchoSpockBaseSpec {

    DailyWorkSavedReportRepository repo = Mock()
    DailyWorkSavedReportService service = new DailyWorkSavedReportService(repo)

    static SavedReport report(int id) {
        new SavedReport(id, 'Claims week', null, 'week-done', '{}', 1, 'tony', LocalDateTime.of(2026, 12, 5, 9, 0), null, null)
    }

    def "a save trims what it is given and answers the saved report"() {
        when:
        def r = service.save(0, new SavedReportDraft('  Claims week ', '   ', ' Week-Done ', ' {"a":1} '), 'tony')

        then:
        1 * repo.save(0, new SavedReportDraft('Claims week', null, 'week-done', '{"a":1}'), 'tony') >> 7
        1 * repo.list() >> [report(3), report(7)]
        r.id() == 7
    }

    def "empty choices are saved as an empty object"() {
        when:
        service.save(0, new SavedReportDraft('A', null, 'todo', null), 'tony')

        then:
        1 * repo.save(0, { it.params() == '{}' }, 'tony') >> 1
        repo.list() >> [report(1)]
    }

    @Unroll
    def "a save is refused before the database when #why"() {
        when:
        service.save(0, draft, 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message == message
        0 * repo._

        where:
        why                        | draft                                                                 | message
        'nothing is sent'          | null                                                                  | 'Nothing to save.'
        'there is no name'         | new SavedReportDraft(' ', null, 'todo', '{}')                         | 'Give the report a name.'
        'the name is too long'     | new SavedReportDraft('x' * 101, null, 'todo', '{}')                   | 'A report name holds 100 characters at most.'
        'the description is long'  | new SavedReportDraft('A', 'x' * 1001, 'todo', '{}')                   | 'A description holds 1000 characters at most.'
        'there is no report'       | new SavedReportDraft('A', null, '', '{}')                             | 'Pick the report to save.'
        'the report key is odd'    | new SavedReportDraft('A', null, 'drop table', '{}')                   | 'Pick the report to save.'
        'the choices are no object'| new SavedReportDraft('A', null, 'todo', '[1]')                        | "The report's choices could not be read."
        'the choices are too many' | new SavedReportDraft('A', null, 'todo', '{"a":"' + 'x' * 4000 + '"}') | "The report has too many choices to save."
    }

    def "Story 6974: a saved report never keeps a day or dates, but keeps a ready-made range"() {
        when:
        service.save(0, new SavedReportDraft('A', null, 'week-done',
            '{"kind":"week-done","day":"2026-12-05","dayRel":"today","from":"2026-12-01","to":"2026-12-05","preset":"lastweek","which":"open"}'), 'tony')

        then:
        1 * repo.save(0, { SavedReportDraft d ->
            !d.params().contains('2026') && !d.params().contains('dayRel') &&
            d.params().contains('"preset":"lastweek"') && d.params().contains('"which":"open"') }, 'tony') >> 1
        repo.list() >> [report(1)]
    }

    def "Story 6974: choices with no dates are saved as sent"() {
        expect:
        DailyWorkSavedReportService.withoutDates('{"kind":"todo"}') == '{"kind":"todo"}'
    }

    def "Story 6974: choices that are not JSON are refused"() {
        when:
        DailyWorkSavedReportService.withoutDates('{not json}')

        then:
        thrown(IllegalArgumentException)
    }

    def "a saved report that vanished between the save and the list is a refusal"() {
        given:
        repo.save(_, _, _) >> 9
        repo.list() >> []

        when:
        service.save(9, new SavedReportDraft('A', null, 'todo', '{}'), 'tony')

        then:
        thrown(SaveRefusedException)
    }

    def "delete only asks the database about a real id"() {
        when:
        def none = service.delete(0)
        def four = service.delete(4)

        then:
        1 * repo.delete(4) >> true
        0 * repo.delete(0)
        !none
        four
    }

    // Story 7023: Arrange on the Saved Reports tab
    def "a new order goes to the database as given and answers the list"() {
        when:
        def r = service.reorder([3, 1, 2], 'tony')

        then:
        1 * repo.reorder([3, 1, 2], 'tony') >> [report(3), report(1), report(2)]
        r*.id() == [3, 1, 2]
    }

    @Unroll
    def "an order is refused before the database when #why"() {
        when:
        service.reorder(ids, 'tony')

        then:
        thrown(IllegalArgumentException)
        0 * repo.reorder(_, _)

        where:
        why            | ids
        'it is empty'  | []
        'it is absent' | null
        'an id is bad' | [3, 0]
    }
}
