package com.echo

import com.echo.DailyWorkModels.Entry
import com.echo.DailyWorkModels.EntryContact
import com.echo.DailyWorkModels.Item
import com.echo.DailyWorkModels.Note
import com.echo.DailyWorkModels.WebLink
import spock.lang.Specification

import java.time.LocalDate
import java.time.LocalDateTime

/** Story 6958: a whole Daily Work story as one markdown document for the Reader. */
class DailyWorkReaderDocSpec extends Specification {

    static Item item(int id, Integer parent, String title, String status, String detail = null, boolean cut = false,
                     int sort = 1, LocalDateTime done = null, LocalDate due = null) {
        new Item(id, 142, parent, title, status, due, done, sort, 0, 'tony', null, null, null,
            detail, cut, 3, null, null, null, null, null)
    }

    static Note note(int id, LocalDate day, String text, Integer itemId = null, String itemTitle = null, String label = null) {
        new Note(id, 142, day, text, false, 'tony', null, null, null, itemId, itemTitle, label)
    }

    static Entry story(Map o = [:]) {
        new Entry(142, LocalDateTime.of(2026, 12, 4, 9, 15), o.workDone ?: 'Fixed the export', 'JIRA-9',
            1, 'Claims', 2, 'Sprint work', null, (o.followUp ?: false) as boolean, o.notes as String, null, false,
            [new EntryContact(5, 'Greg')], [], 'tony', null, null, null, o.containsKey('title') ? o.title : 'Claims export',
            o.links ?: [], o.noteItems ?: [], 0, null,
            o.resolvedDate as LocalDateTime, o.resolution as String, 0, 0, o.items ?: [], null)
    }

    def "the title, the details and What I did lead the document"() {
        when:
        def md = DailyWorkReaderDoc.markdown(story(followUp: true), null)

        then:
        md.startsWith('# W-142: Claims export\n')
        md.contains('**Started:** 12/04/2026, 9:15 AM')
        md.contains('**Who for:** Greg')
        md.contains('**Team:** Claims')
        md.contains('**Kind of work:** Sprint work')
        md.contains('**Status:** Open')
        md.contains('**Needs a follow-up:** Yes')
        md.contains('## What I did\n\nFixed the export')
        DailyWorkReaderDoc.title(story()) == 'W-142 Claims export'
    }

    def "a resolved story says when and how"() {
        expect:
        DailyWorkReaderDoc.markdown(story(resolvedDate: LocalDateTime.of(2026, 12, 5, 8, 0), resolution: 'Handed to QA'), null)
            .contains('**Status:** Resolved 12/05/2026: Handed to QA')
    }

    def "a story with no title is named by the first line of What I did"() {
        expect:
        DailyWorkReaderDoc.markdown(story(title: null, workDone: '\nCalled the vendor\nmore'), null).startsWith('# W-142: Called the vendor\n')
    }

    def "the checklist nests, says each item's state and puts its detail under it, formatting kept"() {
        given:
        def items = [
            item(2, null, 'Second', 'open', null, false, 2, null, LocalDate.of(2026, 12, 10)),
            item(1, null, 'First', 'done', '- step one\n- **step two**', false, 1, LocalDateTime.of(2026, 12, 4, 15, 0)),
            item(3, 1, 'Child', 'skipped', null, false, 1)
        ]

        when:
        def md = DailyWorkReaderDoc.markdown(story(items: items), null)

        then:
        md.contains('## Action Items\n\n- First *(done 12/04/2026)*\n\n    - step one\n    - **step two**\n\n    - Child *(skipped)*\n- Second *(open, due 12/10/2026)*')
    }

    def "an item detail the list cut short is read whole"() {
        given:
        def items = [item(1, null, 'First', 'open', 'the first 300', true)]

        when:
        def md = DailyWorkReaderDoc.markdown(story(items: items), { id -> id == 1 ? 'the whole detail' : null })

        then:
        md.contains('    the whole detail')
        !md.contains('the first 300')
    }

    def "notes come by day, oldest first, with their label and item; Done notes are left out"() {
        given:
        def notes = [
            note(3, LocalDate.of(2026, 12, 5), '**Bold** news'),
            note(1, LocalDate.of(2026, 12, 4), 'Started it', null, null, 'Kickoff'),
            note(2, LocalDate.of(2026, 12, 4), 'Done: First', 1, 'First'),
            note(4, LocalDate.of(2026, 12, 4), 'Looked at the item', 1, 'First')
        ]

        when:
        def md = DailyWorkReaderDoc.markdown(story(noteItems: notes), null)

        then:
        md.contains('## Notes\n\n### 12/04/2026: Kickoff\n\nStarted it\n\n### 12/04/2026 (on First)\n\nLooked at the item\n\n### 12/05/2026\n\n**Bold** news')
        !md.contains('Done: First')
    }

    def "links: a web address is a link, anything else is shown as written"() {
        given:
        def links = [new WebLink('https://jira.example.com/browse/X-1', 'Ticket'), new WebLink('\\\\server\\share', null)]

        when:
        def md = DailyWorkReaderDoc.markdown(story(links: links), null)

        then:
        md.contains('- [Ticket](<https://jira.example.com/browse/X-1>)')
        md.contains('- \\\\\\\\server\\\\share\n')
    }

    def "words Echo adds around the notes never turn into formatting or HTML"() {
        expect:
        DailyWorkReaderDoc.escape('*Fix* <b>[now]</b> #1') == '\\*Fix\\* \\<b\\>\\[now\\]\\</b\\> \\#1'
        DailyWorkReaderDoc.markdown(story(title: '<script>x</script>'), null).startsWith('# W-142: \\<script\\>x\\</script\\>')
    }

    def "a story with no checklist, notes or links has none of those headings"() {
        when:
        def md = DailyWorkReaderDoc.markdown(story(), null)

        then:
        !md.contains('## Action Items')
        !md.contains('## Notes')
        !md.contains('## Links')
        !md.contains('\n\n\n')
        md.endsWith('Fixed the export\n')
    }

    def "one note reads on its own under its day and label, with its story and item"() {
        given:
        def n = note(7, LocalDate.of(2026, 12, 4), '- one\n- **two**', 1, 'First', 'Kickoff')

        expect:
        DailyWorkReaderDoc.noteMarkdown(story(), n) == '# 12/04/2026: Kickoff\n\n*W-142: Claims export, on First*\n\n- one\n- **two**\n'
        DailyWorkReaderDoc.noteTitle(story(), n) == 'W-142 Kickoff'
        DailyWorkReaderDoc.noteTitle(story(), note(8, LocalDate.of(2026, 12, 5), 'x')) == 'W-142 note of 12/05/2026'
    }

    def "the old story notes field is kept when it has words"() {
        expect:
        DailyWorkReaderDoc.markdown(story(notes: 'Old style notes'), null).contains('## Story notes\n\nOld style notes')
    }
}
