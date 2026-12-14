package com.echo

// Story 6852: Daily Work -- unfolding the view's folded columns (contacts "id:name", links) and reading a row.
// Story 6934: named links (webLinksOf), the notes XML the save proc reads (notesXml, xmlText) and a note row (noteOf).

import java.sql.Date
import java.sql.Timestamp
import java.time.LocalDate
import java.time.LocalDateTime

import com.echo.DailyWorkModels.Entry
import com.echo.DailyWorkModels.EntryContact
import com.echo.DailyWorkModels.Note
import com.echo.DailyWorkModels.NoteDraft
import com.echo.DailyWorkModels.WebLink

import spock.lang.Unroll

class JdbcDailyWorkRepositoryModelSpec extends EchoSpockBaseSpec {

    // ---- contactsOf ----------------------------------------------------------------------------

    @Unroll
    def "#seq. contactsOf should read #expected when the folded text is #scenario"() {

        when:
        List<EntryContact> got = JdbcDailyWorkRepository.contactsOf(folded)

        then:
        got.collect { EntryContact c -> c.id() + '=' + c.name() }.join('|') == expected

        where:
        seq | scenario                         | folded                    || expected
        1   | 'null'                           | null                      || ''
        2   | 'empty'                          | ''                        || ''
        3   | 'one contact'                    | '12:Jill'                 || '12=Jill'
        4   | 'two contacts in order'          | '12:Jill\t7:Ron'          || '12=Jill|7=Ron'
        5   | 'a name holding a colon'         | '3:Ops: Night'            || '3=Ops: Night'
        6   | 'an id with spaces'              | ' 4 :Ann'                 || '4=Ann'
        7   | 'an empty name'                  | '5:'                      || '5='
        8   | 'an item with no colon'          | '12\t7:Ron'               || '7=Ron'
        9   | 'an item starting with a colon'  | ':Jill\t7:Ron'            || '7=Ron'
        10  | 'an id that is not a number'     | 'x:Jill\t7:Ron'           || '7=Ron'
        11  | 'an id too large for an int'     | '99999999999:Big\t7:Ron'  || '7=Ron'
        12  | 'empty items between tabs'       | '\t\t7:Ron\t'             || '7=Ron'
        13  | 'only junk'                      | 'a\tb:c\t:'               || ''
    }

    def "contactsOf should keep spaces inside the name when the name has them"() {

        when:
        List<EntryContact> got = JdbcDailyWorkRepository.contactsOf('8:Mary Ann Lee')

        then:
        got == [new EntryContact(8, 'Mary Ann Lee')]
    }

    // ---- linksOf -------------------------------------------------------------------------------

    @Unroll
    def "#seq. linksOf should read #expected when the folded text is #scenario"() {

        when:
        List<String> got = JdbcDailyWorkRepository.linksOf(folded)

        then:
        got.join('|') == expected

        where:
        seq | scenario                     | folded                                       || expected
        1   | 'null'                       | null                                         || ''
        2   | 'empty'                      | ''                                           || ''
        3   | 'one link'                   | 'https://a.example'                          || 'https://a.example'
        4   | 'two links in order'         | 'https://b.example\thttps://a.example'       || 'https://b.example|https://a.example'
        5   | 'a blank item between'       | 'https://a.example\t  \thttps://b.example'   || 'https://a.example|https://b.example'
        6   | 'leading and trailing tabs'  | '\thttps://a.example\t'                      || 'https://a.example'
        7   | 'only blanks'                | ' \t \t'                                     || ''
        8   | 'a link with a query'        | 'https://a.example/p?x=1&y=2'                || 'https://a.example/p?x=1&y=2'
    }

    def "linksOf should answer a list the caller may add to when the text is null"() {

        when:
        List<String> got = JdbcDailyWorkRepository.linksOf(null)
        got.add('x')

        then:
        got == ['x']
    }

    // ---- entryOf -------------------------------------------------------------------------------

    def "entryOf should read every column when a full row comes back"() {

        given:
        LocalDateTime when = getLocalDateTime('11/25/2026 09:30')
        LocalDateTime made = getLocalDateTime('11/25/2026 10:00')
        Map<String, Object> r = [DailyWorkEntryID: 9, WorkDate: Timestamp.valueOf(when), WorkDone: 'Fixed it',
                                 StoryRef: 'CLM-1', TeamID: 2, TeamName: 'Claims', DailyWorkKindID: 3, KindName: 'Jira',
                                 MinutesSpent: 45, IsFollowUp: true, Notes: 'all', NotesPreview: 'al', NotesCut: 1,
                                 ContactList: '12:Jill\t7:Ron', LinkList: 'https://a.example',
                                 CreatedBy: 'tony', CreatedDate: Timestamp.valueOf(made), ModifiedBy: 'felix',
                                 ModifiedDate: made]

        when:
        Entry e = JdbcDailyWorkRepository.entryOf(r)

        then:
        e.id() == 9
        e.workDate() == when
        e.workDone() == 'Fixed it'
        e.storyRef() == 'CLM-1'
        e.teamId() == 2
        e.teamName() == 'Claims'
        e.kindId() == 3
        e.kindName() == 'Jira'
        e.minutesSpent() == 45
        e.followUp()
        e.notes() == 'all'
        e.notesPreview() == 'al'
        e.notesCut()
        e.contacts() == [new EntryContact(12, 'Jill'), new EntryContact(7, 'Ron')]
        e.links() == ['https://a.example']
        e.createdBy() == 'tony'
        e.createdDate() == made
        e.modifiedBy() == 'felix'
        e.modifiedDate() == made
    }

    def "entryOf should read the assignee when the row carries one, and none when it does not"() {   // Story 7094

        expect:
        JdbcDailyWorkRepository.entryOf([DailyWorkEntryID: 9, WorkDone: 'W', AssigneeContactID: 12, AssigneeName: 'Tony Burns']).assigneeId() == 12
        JdbcDailyWorkRepository.entryOf([DailyWorkEntryID: 9, WorkDone: 'W', AssigneeContactID: 12, AssigneeName: 'Tony Burns']).assigneeName() == 'Tony Burns'
        JdbcDailyWorkRepository.entryOf([DailyWorkEntryID: 9, WorkDone: 'W']).assigneeId() == null
        JdbcDailyWorkRepository.entryOf([DailyWorkEntryID: 9, WorkDone: 'W']).assigneeName() == null
    }

    def "entryOf should read nulls, false and empty lists when the optional columns are missing"() {

        given:
        Map<String, Object> r = [DailyWorkEntryID: 4, WorkDone: null, IsFollowUp: 0, NotesCut: false]

        when:
        Entry e = JdbcDailyWorkRepository.entryOf(r)

        then:
        e.id() == 4
        e.workDate() == null
        e.workDone() == ''
        e.storyRef() == null
        e.teamId() == null
        e.kindId() == null
        e.minutesSpent() == null
        !e.followUp()
        e.notes() == null
        !e.notesCut()
        e.contacts() == []
        e.links() == []
        e.modifiedDate() == null
    }

    def "entryOf should read the link names, note count and last activity when the row carries them"() {

        given:
        LocalDateTime when = getLocalDateTime('11/25/2026 09:30')
        LocalDateTime last = getLocalDateTime('12/02/2026 00:00')
        Map<String, Object> r = [DailyWorkEntryID: 9, WorkDate: Timestamp.valueOf(when), WorkDone: 'W', Title: 'T',
                                 LinkList: 'https://a.example\thttps://b.example', LinkNameList: 'Jira\t',
                                 NoteCount: 3, LastActivity: Timestamp.valueOf(last)]

        when:
        Entry e = JdbcDailyWorkRepository.entryOf(r)

        then:
        e.title() == 'T'
        e.links() == ['https://a.example', 'https://b.example']
        e.webLinks() == [new WebLink('https://a.example', 'Jira'), new WebLink('https://b.example', null)]
        e.noteItems() == null
        e.noteCount() == 3
        e.lastActivity() == last
    }

    def "entryOf should fall back to the work date for last activity and read no notes when the new columns are missing"() {

        given:
        LocalDateTime when = getLocalDateTime('11/25/2026 09:30')
        Map<String, Object> r = [DailyWorkEntryID: 9, WorkDate: Timestamp.valueOf(when), WorkDone: 'W',
                                 LinkList: 'https://a.example']

        when:
        Entry e = JdbcDailyWorkRepository.entryOf(r)

        then:
        e.lastActivity() == when
        e.noteCount() == 0
        e.noteItems() == null
        e.webLinks() == [new WebLink('https://a.example', null)]
    }

    def "entryOf should answer a null last activity and empty web links when neither the date nor the links are there"() {

        when:
        Entry e = JdbcDailyWorkRepository.entryOf([DailyWorkEntryID: 4])

        then:
        e.lastActivity() == null
        e.webLinks() == []
    }

    def "the older Entry constructors should carry no web links or notes and date the last activity on the work date"() {

        given:
        LocalDateTime t = getLocalDateTime('11/25/2026 09:30')

        when:
        Entry twenty = new Entry(1, t, 'W', null, null, null, null, null, null, false, null, null, false, [], [], 'tony', t,
                                 null, null, 'T')
        Entry nineteen = new Entry(1, t, 'W', null, null, null, null, null, null, false, null, null, false, [], [], 'tony', t,
                                   null, null)

        then:
        twenty.title() == 'T'
        twenty.webLinks() == null
        twenty.noteItems() == null
        twenty.noteCount() == 0
        twenty.lastActivity() == t
        nineteen.title() == null
        nineteen.lastActivity() == t
    }

    // ---- webLinksOf (Story 6934) ---------------------------------------------------------------

    @Unroll
    def "#seq. webLinksOf should read #expected when the urls are #scenario"() {

        when:
        List<WebLink> got = JdbcDailyWorkRepository.webLinksOf(urls, names)

        then:
        got.collect { WebLink w -> w.url() + '=' + w.name() }.join('|') == expected

        where:
        seq | scenario                                 | urls                                         | names           || expected
        1   | 'null'                                   | null                                         | 'x'             || ''
        2   | 'empty'                                  | ''                                           | null            || ''
        3   | 'one link with a name'                   | 'https://a.example'                          | 'Jira'          || 'https://a.example=Jira'
        4   | 'one link with an empty name'            | 'https://a.example'                          | ''              || 'https://a.example=null'
        5   | 'one link and no names column'           | 'https://a.example'                          | null            || 'https://a.example=null'
        6   | 'two links, both named'                  | 'https://a.example\thttps://b.example'       | 'A\tB'          || 'https://a.example=A|https://b.example=B'
        7   | 'two links, the first unnamed'           | 'https://a.example\thttps://b.example'       | '\tB'           || 'https://a.example=null|https://b.example=B'
        8   | 'two links, the second unnamed'          | 'https://a.example\thttps://b.example'       | 'A\t'           || 'https://a.example=A|https://b.example=null'
        9   | 'two links and no names column'          | 'https://a.example\thttps://b.example'       | null            || 'https://a.example=null|https://b.example=null'
        10  | 'two links and fewer names'              | 'https://a.example\thttps://b.example'       | 'A'             || 'https://a.example=A|https://b.example=null'
        11  | 'a blank url, names staying aligned'     | 'https://a.example\t \thttps://c.example'    | 'A\tgone\tC'    || 'https://a.example=A|https://c.example=C'
        12  | 'a blank name'                           | 'https://a.example'                          | '   '           || 'https://a.example=null'
        13  | 'a name with inner spaces'               | 'https://a.example'                          | 'Mary Ann page' || 'https://a.example=Mary Ann page'
        14  | 'leading and trailing tabs'              | '\thttps://b.example\t'                      | '\tB\t'         || 'https://b.example=B'
        15  | 'only blanks'                            | ' \t \t'                                     | 'a\tb\tc'       || ''
    }

    def "webLinksOf should answer a list the caller may add to when the urls are null"() {

        when:
        List<WebLink> got = JdbcDailyWorkRepository.webLinksOf(null, null)
        got.add(new WebLink('x', null))

        then:
        got.size() == 1
    }

    // ---- notesXml (Story 6934) -----------------------------------------------------------------

    def "notesXml should answer null when the notes are null so the proc leaves them alone"() {

        expect:
        JdbcDailyWorkRepository.notesXml(null) == null
    }

    def "notesXml should answer an empty set when the notes are an empty list"() {

        expect:
        JdbcDailyWorkRepository.notesXml([]) == '<notes></notes>'
    }

    @Unroll
    def "#seq. notesXml should write #expected when the note is #scenario"() {

        given:
        LocalDate day = dayText == null ? null : getLocalDate(dayText)

        when:
        String got = JdbcDailyWorkRepository.notesXml([new NoteDraft(id, day, text)])

        then:
        got == '<notes>' + expected + '</notes>'

        where:
        seq | scenario                 | id   | dayText      | text       || expected
        1   | 'new'                    | null | '12/03/2026' | 'hi'       || '<n d="20261203">hi</n>'
        2   | 'an existing note'       | 7    | '12/03/2026' | 'hi'       || '<n id="7" d="20261203">hi</n>'
        3   | 'id zero'                | 0    | '12/03/2026' | 'hi'       || '<n d="20261203">hi</n>'
        4   | 'id negative'            | -2   | '12/03/2026' | 'hi'       || '<n d="20261203">hi</n>'
        5   | 'a single-digit day'     | 12   | '01/05/2026' | 'x'        || '<n id="12" d="20260105">x</n>'
        6   | 'with no day'            | null | null         | 'x'        || '<n d="">x</n>'
        7   | 'empty text'             | null | '12/03/2026' | ''         || '<n d="20261203"></n>'
        8   | 'holding markup'         | 3    | '12/03/2026' | '<b>&</b>' || '<n id="3" d="20261203">&lt;b&gt;&amp;&lt;/b&gt;</n>'
    }

    def "notesXml should skip null notes and notes with null text and keep the order of the rest"() {

        given:
        LocalDate d1 = getLocalDate('12/01/2026')
        LocalDate d2 = getLocalDate('12/02/2026')

        when:
        String got = JdbcDailyWorkRepository.notesXml([null, new NoteDraft(1, d1, null), new NoteDraft(2, d2, 'b'),
                                                       new NoteDraft(null, d1, 'a')])

        then:
        got == '<notes><n id="2" d="20261202">b</n><n d="20261201">a</n></notes>'
    }

    // ---- xmlText (Story 6934) ------------------------------------------------------------------

    @Unroll
    def "#seq. xmlText should write #expected when the text is #scenario"() {

        expect:
        JdbcDailyWorkRepository.xmlText(text) == expected

        where:
        seq | scenario                       | text                     || expected
        1   | 'empty'                        | ''                       || ''
        2   | 'plain'                        | 'Called Jill'            || 'Called Jill'
        3   | 'an ampersand'                 | 'A & B'                  || 'A &amp; B'
        4   | 'angle brackets'               | '<x>'                    || '&lt;x&gt;'
        5   | 'an entity already escaped'    | '&amp;'                  || '&amp;amp;'
        6   | 'quotes'                       | 'say "hi" it\'s'         || 'say "hi" it\'s'
        7   | 'a tab and a line feed'        | 'a\tb\nc'                || 'a\tb\nc'
        8   | 'a CR LF'                      | 'a\r\nb'                 || 'a&#13;\nb'
        9   | 'a NUL and a bell'             | 'a\u0000b\u0007c'        || 'abc'
        10  | 'a vertical tab and form feed' | 'a\u000Bb\u000Cc'        || 'abc'
        11  | 'the non-characters FFFE FFFF' | 'a\uFFFEb\uFFFFc'        || 'abc'
        12  | 'letters past Latin-1'         | 'caf\u00E9 \u4E2D'       || 'caf\u00E9 \u4E2D'
        13  | 'a surrogate pair'             | 'x\uD83D\uDE00y'         || 'x\uD83D\uDE00y'
        14  | 'a space'                      | ' '                      || ' '
    }

    // ---- noteOf (Story 6934) -------------------------------------------------------------------

    def "noteOf should read every column when a full row comes back"() {

        given:
        LocalDateTime made = getLocalDateTime('12/02/2026 10:15')
        LocalDateTime changed = getLocalDateTime('12/03/2026 08:00')
        Map<String, Object> r = [DailyWorkNoteID: 5, DailyWorkEntryID: 9, NoteDate: Date.valueOf(getLocalDate('12/02/2026')),
                                 NoteText: 'Called Jill', NoteCut: true, CreatedBy: 'tony', CreatedDate: Timestamp.valueOf(made),
                                 ModifiedBy: 'felix', ModifiedDate: changed]

        when:
        Note n = JdbcDailyWorkRepository.noteOf(r)

        then:
        n == new Note(5, 9, getLocalDate('12/02/2026'), 'Called Jill', true, 'tony', made, 'felix', changed)
    }

    @Unroll
    def "noteOf should read the day #scenario"() {

        when:
        Note n = JdbcDailyWorkRepository.noteOf([DailyWorkNoteID: 1, DailyWorkEntryID: 2, NoteDate: dayValue(kind), NoteText: 'x'])

        then:
        n.noteDate() == (found ? getLocalDate('12/02/2026') : null)

        where:
        scenario                      | kind        || found
        'when it is a sql Date'       | 'sqlDate'   || true
        'when it is a LocalDate'      | 'localDate' || true
        'when it is a Timestamp'      | 'timestamp' || true
        'as null when it is missing'  | 'missing'   || false
        'as null when it is text'     | 'text'      || false
    }

    def "noteOf should read empty text, no cut and nulls when the optional columns are missing"() {

        when:
        Note n = JdbcDailyWorkRepository.noteOf([DailyWorkNoteID: 1, DailyWorkEntryID: 2, NoteCut: 0])

        then:
        n.id() == 1
        n.entryId() == 2
        n.text() == ''
        !n.cut()
        n.createdBy() == null
        n.createdDate() == null
        n.modifiedBy() == null
        n.modifiedDate() == null
    }

    // ---- helpers -------------------------------------------------------------------------------

    /** The day 12/02/2026 in the form a driver might hand back. */
    private static Object dayValue(String kind) {
        LocalDate day = getLocalDate('12/02/2026')
        switch (kind) {
            case 'sqlDate': return Date.valueOf(day)
            case 'localDate': return day
            case 'timestamp': return Timestamp.valueOf(day.atTime(13, 45))
            case 'text': return '2026-12-02'
            case 'missing': return null
            default: throw new IllegalArgumentException(kind)
        }
    }
}
