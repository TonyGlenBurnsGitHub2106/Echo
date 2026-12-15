package com.echo

// Story 6852: JdbcDailyWorkRepository against a real EchoTest_ database (stp_Team_*, stp_Contact_*,
// stp_DailyWorkKind_*, stp_DailyWorkEntry_*, vw_DailyWorkEntry). Every name starts "zz " and carries
// uniq(), and every feature is rolled back by EchoDbITSpec.
// Story 6934: named links, dated notes (stp_DailyWorkNote_*), the activity search.

import java.time.LocalDateTime

import org.springframework.jdbc.core.JdbcTemplate

import com.echo.DailyWorkModels.Contact
import com.echo.DailyWorkModels.Entry
import com.echo.DailyWorkModels.EntryDraft
import com.echo.DailyWorkModels.Filter
import com.echo.DailyWorkModels.Kind
import com.echo.DailyWorkModels.Note
import com.echo.DailyWorkModels.NoteDraft
import com.echo.DailyWorkModels.Team
import com.echo.DailyWorkModels.WebLink

import spock.lang.Unroll

class JdbcDailyWorkRepositoryITSpec extends EchoDbITSpec {

    JdbcDailyWorkRepository repo

    def setup() {
        repo = new JdbcDailyWorkRepository(new JdbcTemplate(dataSource()))
    }

    // ---- teams, contacts, kinds ----------------------------------------------------------------

    def "saveTeam should answer the same team when the same name is saved again in any case"() {

        given:
        String name = 'zz Team ' + uniq()

        when:
        Team a = repo.saveTeam(name)
        Team b = repo.saveTeam(name)
        Team c = repo.saveTeam(name.toUpperCase())

        then:
        a.id() > 0
        a.name() == name
        b.id() == a.id()
        c.id() == a.id()
        repo.listTeams().count { Team t -> t.id() == a.id() } == 1
    }

    def "saveKind should answer the same kind when the same name is saved again"() {

        given:
        String name = 'zz Kind ' + uniq()

        when:
        Kind a = repo.saveKind(name)
        Kind b = repo.saveKind(name)

        then:
        a.id() > 0
        a.name() == name
        b.id() == a.id()
        repo.listKinds().find { Kind k -> k.id() == a.id() }.name() == name
    }

    def "saveContact should answer the same contact when the same name is saved again"() {

        given:
        String name = 'zz Contact ' + uniq()

        when:
        Contact a = repo.saveContact(name, null)
        Contact b = repo.saveContact(name, null)

        then:
        a.id() > 0
        a.name() == name
        a.teamId() == null
        a.teamName() == null
        b.id() == a.id()
    }

    def "saveContact should join the team when a new contact is added with a team"() {

        given:
        Team t = repo.saveTeam('zz Team ' + uniq())

        when:
        Contact c = repo.saveContact('zz Contact ' + uniq(), t.id())

        then:
        c.teamId() == t.id()
        c.teamName() == t.name()
        repo.listContacts().find { Contact x -> x.id() == c.id() }.teamId() == t.id()
    }

    def "saveContact should give a team to a contact that had none and never move one that has a team"() {

        given:
        Team t1 = repo.saveTeam('zz Team ' + uniq())
        Team t2 = repo.saveTeam('zz Team ' + uniq())
        String loose = 'zz Contact ' + uniq()
        String placed = 'zz Contact ' + uniq()
        repo.saveContact(loose, null)
        repo.saveContact(placed, t1.id())

        when:
        Contact a = repo.saveContact(loose, t2.id())
        Contact b = repo.saveContact(placed, t2.id())

        then:
        a.teamId() == t2.id()
        b.teamId() == t1.id()
    }

    def "saveContact should refuse when the team is not in Echo"() {

        when:
        repo.saveContact('zz Contact ' + uniq(), 987654321)

        then:
        SaveRefusedException ex = thrown()
        ex.message == 'That team is not in Echo. Nothing was saved.'
    }

    @Unroll
    def "#what should refuse when the name is blank"() {

        when:
        callSave(repo, what)

        then:
        SaveRefusedException ex = thrown()
        ex.message.endsWith('Nothing was saved.')

        where:
        what << ['saveTeam', 'saveContact', 'saveKind']
    }

    // ---- save and get --------------------------------------------------------------------------

    def "save should date the entry now and leave every optional field empty when only workDone is given"() {

        given:
        String done = 'zz only words ' + uniq()
        LocalDateTime before = LocalDateTime.now().minusMinutes(2)

        when:
        int id = repo.save(0, draft(done), 'tony')
        Entry e = repo.get(id).get()

        then:
        id > 0
        e.id() == id
        e.workDone() == done
        e.workDate().isAfter(before)
        e.workDate().isBefore(LocalDateTime.now().plusMinutes(2))
        e.storyRef() == null
        e.teamId() == null
        e.teamName() == null
        e.kindId() == null
        e.kindName() == null
        e.minutesSpent() == null
        !e.followUp()
        e.notes() == null
        e.notesPreview() == null
        !e.notesCut()
        e.contacts() == []
        e.links() == []
        e.createdBy() == 'tony'
        e.createdDate() != null
        e.modifiedBy() == null
        e.modifiedDate() == null
    }

    def "save should store every field and get should read them back when a full entry is saved"() {

        given:
        Team t = repo.saveTeam('zz Team ' + uniq())
        Kind k = repo.saveKind('zz Kind ' + uniq())
        Contact c1 = repo.saveContact('zz Contact A ' + uniq(), t.id())
        Contact c2 = repo.saveContact('zz Contact B ' + uniq(), t.id())
        LocalDateTime when = getLocalDateTime('11/20/2026 14:05')
        String done = 'zz full ' + uniq()

        when:
        int id = repo.save(0, new EntryDraft(when, done, 'CLM-12', t.id(), k.id(), 45, true, 'Some notes',
                                             [c2.id(), c1.id()], ['https://wiki.example/b', 'https://wiki.example/a']), 'tony')
        Entry e = repo.get(id).get()

        then:
        e.workDate() == when
        e.workDone() == done
        e.storyRef() == 'CLM-12'
        e.teamId() == t.id()
        e.teamName() == t.name()
        e.kindId() == k.id()
        e.kindName() == k.name()
        e.minutesSpent() == 45
        e.followUp()
        e.notes() == 'Some notes'
        e.notesPreview() == 'Some notes'
        !e.notesCut()
        e.contacts()*.id() == [c2.id(), c1.id()]
        e.contacts()*.name() == [c2.name(), c1.name()]
        e.links() == ['https://wiki.example/b', 'https://wiki.example/a']
    }

    def "save should keep the minutes at both ends of a day when they are 0 and 1440"() {

        when:
        int a = repo.save(0, new EntryDraft(null, 'zz zero ' + uniq(), null, null, null, 0, false, null, null, null), 'tony')
        int b = repo.save(0, new EntryDraft(null, 'zz day ' + uniq(), null, null, null, 1440, false, null, null, null), 'tony')

        then:
        repo.get(a).get().minutesSpent() == 0
        repo.get(b).get().minutesSpent() == 1440
    }

    def "save should replace the contacts and links and stamp the editor when an entry is edited"() {

        given:
        Contact c1 = repo.saveContact('zz Contact 1 ' + uniq(), null)
        Contact c2 = repo.saveContact('zz Contact 2 ' + uniq(), null)
        Contact c3 = repo.saveContact('zz Contact 3 ' + uniq(), null)
        String done = 'zz edit ' + uniq()
        int id = repo.save(0, new EntryDraft(null, done, null, null, null, null, false, null,
                                             [c1.id(), c2.id()], ['https://a.example', 'https://b.example']), 'tony')

        when:
        int again = repo.save(id, new EntryDraft(null, done + ' changed', null, null, null, null, false, null,
                                                 [c3.id(), c1.id()], ['https://b.example']), 'felix')
        Entry e = repo.get(id).get()

        then:
        again == id
        e.workDone() == done + ' changed'
        e.contacts()*.id() == [c3.id(), c1.id()]
        e.links() == ['https://b.example']
        e.createdBy() == 'tony'
        e.modifiedBy() == 'felix'
        e.modifiedDate() != null
        count('SELECT COUNT(*) FROM dbo.DailyWorkEntryContact WHERE DailyWorkEntryID = ?', id) == 2
    }

    def "save should clear the contacts and links when an edit sends none"() {

        given:
        Contact c = repo.saveContact('zz Contact ' + uniq(), null)
        int id = repo.save(0, new EntryDraft(null, 'zz clear ' + uniq(), null, null, null, null, false, null,
                                             [c.id()], ['https://a.example']), 'tony')

        when:
        repo.save(id, draft('zz cleared ' + uniq()), 'tony')
        Entry e = repo.get(id).get()

        then:
        e.contacts() == []
        e.links() == []
    }

    def "save should keep the contacts and their order when an edit sends the same contacts reordered"() {

        given:
        Contact c1 = repo.saveContact('zz Contact 1 ' + uniq(), null)
        Contact c2 = repo.saveContact('zz Contact 2 ' + uniq(), null)
        int id = repo.save(0, new EntryDraft(null, 'zz order ' + uniq(), null, null, null, null, false, null,
                                             [c1.id(), c2.id()], null), 'tony')

        when:
        repo.save(id, new EntryDraft(null, 'zz order again ' + uniq(), null, null, null, null, false, null,
                                     [c2.id(), c1.id()], null), 'tony')

        then:
        repo.get(id).get().contacts()*.id() == [c2.id(), c1.id()]
    }

    def "save should store a link whose only change is its letter case when an entry is edited"() {

        given:
        int id = repo.save(0, new EntryDraft(null, 'zz case ' + uniq(), null, null, null, null, false, null,
                                             null, ['https://wiki.example/Page']), 'tony')

        when:
        repo.save(id, new EntryDraft(null, 'zz case again ' + uniq(), null, null, null, null, false, null,
                                     null, ['https://wiki.example/page']), 'tony')

        then:
        repo.get(id).get().links() == ['https://wiki.example/page']
    }

    def "save should give a contact with no team the entry's team and leave a contact with a team alone"() {

        given:
        Team t1 = repo.saveTeam('zz Team ' + uniq())
        Team t2 = repo.saveTeam('zz Team ' + uniq())
        Contact loose = repo.saveContact('zz Loose ' + uniq(), null)
        Contact placed = repo.saveContact('zz Placed ' + uniq(), t1.id())

        when:
        repo.save(0, new EntryDraft(null, 'zz learn ' + uniq(), null, t2.id(), null, null, false, null,
                                    [loose.id(), placed.id()], null), 'tony')
        List<Contact> all = repo.listContacts()

        then:
        all.find { Contact x -> x.id() == loose.id() }.teamId() == t2.id()
        all.find { Contact x -> x.id() == loose.id() }.teamName() == t2.name()
        all.find { Contact x -> x.id() == placed.id() }.teamId() == t1.id()
    }

    def "save should leave a contact's team empty when the entry has no team"() {

        given:
        Contact loose = repo.saveContact('zz Loose ' + uniq(), null)

        when:
        repo.save(0, new EntryDraft(null, 'zz no team ' + uniq(), null, null, null, null, false, null, [loose.id()], null), 'tony')

        then:
        repo.listContacts().find { Contact x -> x.id() == loose.id() }.teamId() == null
    }

    // ---- refusals ------------------------------------------------------------------------------

    def "save should refuse a second new entry with the same words when it is a double tap"() {

        given:
        String done = 'zz double ' + uniq()
        repo.save(0, draft(done), 'tony')

        when:
        repo.save(0, draft(done), 'tony')

        then:
        SaveRefusedException ex = thrown()
        ex.message == 'That entry was just saved. Nothing was saved.'
        count('SELECT COUNT(*) FROM dbo.DailyWorkEntry WHERE WorkDone = ?', done) == 1
    }

    def "save should accept an edit that keeps the same words when the entry was just saved"() {

        given:
        String done = 'zz same words ' + uniq()
        int id = repo.save(0, draft(done), 'tony')

        when:
        int again = repo.save(id, new EntryDraft(null, done, null, null, null, 30, false, null, null, null), 'tony')

        then:
        again == id
        repo.get(id).get().minutesSpent() == 30
    }

    @Unroll
    def "#seq. save should refuse '#message' and write nothing when #scenario"() {

        given:
        String done = 'zz refused ' + uniq()
        EntryDraft d = new EntryDraft(null, done, null, teamId, kindId, minutes, false, null, intsOf(contacts), linesOf(links))

        when:
        repo.save(entryId, d, 'tony')

        then:
        SaveRefusedException ex = thrown()
        ex.message == message
        count('SELECT COUNT(*) FROM dbo.DailyWorkEntry WHERE WorkDone = ?', done) == 0

        where:
        seq | scenario                     | entryId   | teamId    | kindId    | minutes | contacts    | links                           || message
        1   | 'a link is data'             | 0         | null      | null      | null    | null        | 'data:text/html,x'              || 'A link cannot be a javascript:, vbscript: or data: address. Nothing was saved.'   // Story 6954
        2   | 'a link is javascript'       | 0         | null      | null      | null    | null        | 'https://a.example|javascript:x'|| 'A link cannot be a javascript:, vbscript: or data: address. Nothing was saved.'
        3   | 'the team is not in Echo'    | 0         | 987654321 | null      | null    | null        | null                            || 'That team is not in Echo. Nothing was saved.'
        4   | 'the kind is not in Echo'    | 0         | null      | 987654321 | null    | null        | null                            || 'That kind of work is not in Echo. Nothing was saved.'
        5   | 'a contact is not in Echo'   | 0         | null      | null      | null    | '987654321' | null                            || 'A contact on this entry is not in Echo. Nothing was saved.'
        6   | 'minutes are over a day'     | 0         | null      | null      | 1441    | null        | null                            || 'Minutes spent should be between 0 and 1440. Nothing was saved.'
        7   | 'minutes are negative'       | 0         | null      | null      | -1      | null        | null                            || 'Minutes spent should be between 0 and 1440. Nothing was saved.'
        8   | 'the entry is gone'          | 987654321 | null      | null      | null    | null        | null                            || 'That entry is no longer in Echo. Nothing was saved.'
    }

    def "save should refuse 'Give it a title or say what you did.' when workDone is blank and there is no title"() {

        when:
        repo.save(0, draft('   '), 'tony')

        then:
        SaveRefusedException ex = thrown()
        ex.message == 'Give it a title or say what you did. Nothing was saved.'
    }

    // Story 6933: a title alone is enough, and it comes back on get and search.
    def "save should keep a title with no workDone and return it on get and search"() {

        given:
        String t = 'zz title ' + uniq()

        when:
        int id = repo.save(0, new EntryDraft(null, '', null, null, null, null, false, null, null, null, t), 'tony')
        Entry e = repo.get(id).get()
        List<Entry> found = repo.search(new Filter(null, null, t, null, null, false, 20))

        then:
        id > 0
        e.title() == t
        e.workDone() == ''
        found*.id() == [id]
        found[0].title() == t
    }

    def "save should refuse a link longer than 1000 characters"() {

        when:
        repo.save(0, new EntryDraft(null, 'zz long link ' + uniq(), null, null, null, null, false, null, null,
                                    ['https://a.example/' + getReplicatedString('x', 1000)]), 'tony')

        then:
        SaveRefusedException ex = thrown()
        ex.message == 'A link is longer than 1000 characters. Nothing was saved.'
    }

    // ---- search --------------------------------------------------------------------------------

    def "search should find entries on or between the From and To days and none outside them"() {

        given:
        String tag = 'zzdate' + uniq()
        int before = repo.save(0, dated('01/01/2001 23:59', tag + ' before'), 'tony')
        int first = repo.save(0, dated('01/02/2001 00:00', tag + ' first'), 'tony')
        int last = repo.save(0, dated('01/03/2001 23:30', tag + ' last'), 'tony')
        int after = repo.save(0, dated('01/04/2001 00:00', tag + ' after'), 'tony')

        when:
        List<Integer> ids = repo.search(new Filter(getLocalDate('01/02/2001'), getLocalDate('01/03/2001'), tag, null, null, false, 500))*.id()

        then:
        ids == [last, first]
        !ids.contains(before)
        !ids.contains(after)
    }

    def "search should need every word, in any field, when several words are given"() {

        given:
        String tag = 'zzword' + uniq()
        Team t = repo.saveTeam('zz Teamword' + uniq())
        Contact c = repo.saveContact('zz Personword' + uniq(), null)
        int batch = repo.save(0, new EntryDraft(dt('11/02/2026 10:00'), tag + ' fixed the batch', 'CLM-77', t.id(), null, null,
                                                false, null, [c.id()], ['https://wiki.example/' + tag + 'linkword']), 'tony')
        int report = repo.save(0, new EntryDraft(dt('11/01/2026 10:00'), tag + ' wrote the report', null, null, null, null,
                                                 false, null, null, null), 'tony')

        expect:
        idsFor(tag) == [batch, report]
        idsFor(tag + ' batch') == [batch]
        idsFor('BATCH ' + tag) == [batch]
        idsFor(tag + ' report') == [report]
        idsFor(tag + ' batch report') == []
        idsFor(tag + ' CLM-77') == [batch]
        idsFor(tag + ' ' + t.name().substring(3)) == [batch]
        idsFor(tag + ' ' + c.name().substring(3)) == [batch]
        idsFor(tag + 'linkword') == [batch]
    }

    def "search should never look inside the notes when a word is only in the notes"() {

        given:
        String tag = 'zznote' + uniq()
        repo.save(0, new EntryDraft(null, 'zz notes only ' + uniq(), null, null, null, null, false, 'secret ' + tag, null, null), 'tony')

        expect:
        idsFor(tag) == []
    }

    def "search should find a word with a letter outside Latin-1 when the entry holds it"() {

        given:
        String tag = 'zzcyr' + uniq() + '\u0416\u0438\u043b'
        int id = repo.save(0, draft('zz ' + tag), 'tony')

        expect:
        repo.get(id).get().workDone() == 'zz ' + tag
        idsFor(tag) == [id]
    }

    def "search should treat % and _ as plain letters when the words hold them"() {

        given:
        String tag = 'zzpct' + uniq()
        int id = repo.save(0, draft(tag + ' 50%_done'), 'tony')
        repo.save(0, draft(tag + ' 50xxdone'), 'tony')

        expect:
        idsFor(tag + ' 50%_done') == [id]
    }

    def "search should answer only the entries naming the contact when a contact is chosen"() {

        given:
        String tag = 'zzcon' + uniq()
        Contact c = repo.saveContact('zz Contact ' + uniq(), null)
        Contact other = repo.saveContact('zz Other ' + uniq(), null)
        int mine = repo.save(0, new EntryDraft(null, tag + ' mine', null, null, null, null, false, null, [other.id(), c.id()], null), 'tony')
        repo.save(0, new EntryDraft(null, tag + ' theirs', null, null, null, null, false, null, [other.id()], null), 'tony')
        repo.save(0, draft(tag + ' nobody'), 'tony')

        expect:
        repo.search(new Filter(null, null, tag, c.id(), null, false, 500))*.id() == [mine]
    }

    def "search should answer only the entries of the team when a team is chosen"() {

        given:
        String tag = 'zzteam' + uniq()
        Team t = repo.saveTeam('zz Team ' + uniq())
        int mine = repo.save(0, new EntryDraft(null, tag + ' mine', null, t.id(), null, null, false, null, null, null), 'tony')
        repo.save(0, draft(tag + ' none'), 'tony')

        expect:
        repo.search(new Filter(null, null, tag, null, t.id(), false, 500))*.id() == [mine]
    }

    def "search should answer only flagged entries when follow-up only is asked for"() {

        given:
        String tag = 'zzflag' + uniq()
        int flagged = repo.save(0, new EntryDraft(null, tag + ' flagged', null, null, null, null, true, null, null, null), 'tony')
        int plain = repo.save(0, draft(tag + ' plain'), 'tony')

        expect:
        repo.search(new Filter(null, null, tag, null, null, true, 500))*.id() == [flagged]
        repo.search(new Filter(null, null, tag, null, null, false, 500))*.id().toSet() == [flagged, plain].toSet()
    }

    def "search should answer at most top entries, newest first, when more match"() {

        given:
        String tag = 'zztop' + uniq()
        repo.save(0, dated('11/01/2026 08:00', tag + ' one'), 'tony')
        int newest = repo.save(0, dated('11/03/2026 08:00', tag + ' three'), 'tony')
        repo.save(0, dated('11/02/2026 08:00', tag + ' two'), 'tony')

        expect:
        repo.search(new Filter(null, null, tag, null, null, false, 1))*.id() == [newest]
    }

    def "search should never return the full notes and should cut the preview at 300 when the notes are long"() {

        given:
        String tag = 'zzlong' + uniq()
        String notes = getReplicatedString('n', 350)
        int id = repo.save(0, new EntryDraft(null, tag + ' long', null, null, null, null, false, notes, null, null), 'tony')

        when:
        Entry listed = repo.search(new Filter(null, null, tag, null, null, false, 500)).first()
        Entry full = repo.get(id).get()

        then:
        listed.id() == id
        listed.notes() == null
        listed.notesPreview() == getReplicatedString('n', 300)
        listed.notesCut()
        full.notes() == notes
        full.notesCut()
    }

    def "search should read the whole short notes as the preview and not cut them when the notes are short"() {

        given:
        String tag = 'zzshort' + uniq()
        repo.save(0, new EntryDraft(null, tag + ' short', null, null, null, null, false, 'brief', null, null), 'tony')

        when:
        Entry listed = repo.search(new Filter(null, null, tag, null, null, false, 500)).first()

        then:
        listed.notes() == null
        listed.notesPreview() == 'brief'
        !listed.notesCut()
    }

    def "search should carry the contacts and links in order when an entry has them"() {

        given:
        String tag = 'zzcarry' + uniq()
        Contact c1 = repo.saveContact('zz Contact 1 ' + uniq(), null)
        Contact c2 = repo.saveContact('zz Contact 2 ' + uniq(), null)
        repo.save(0, new EntryDraft(null, tag, null, null, null, null, false, null, [c2.id(), c1.id()],
                                    ['https://b.example', 'https://a.example']), 'tony')

        when:
        Entry listed = repo.search(new Filter(null, null, tag, null, null, false, 500)).first()

        then:
        listed.contacts()*.id() == [c2.id(), c1.id()]
        listed.links() == ['https://b.example', 'https://a.example']
    }

    // ---- setFollowUp, delete, get --------------------------------------------------------------

    def "setFollowUp should set and clear the flag and stamp the editor when the entry exists"() {

        given:
        int id = repo.save(0, draft('zz follow ' + uniq()), 'tony')

        when:
        boolean on = repo.setFollowUp(id, true, 'felix')
        Entry flagged = repo.get(id).get()
        boolean again = repo.setFollowUp(id, true, 'felix')
        boolean off = repo.setFollowUp(id, false, 'tony')

        then:
        on
        again
        off
        flagged.followUp()
        flagged.modifiedBy() == 'felix'
        flagged.modifiedDate() != null
        !repo.get(id).get().followUp()
    }

    def "setFollowUp should answer false when the entry is gone"() {

        expect:
        !repo.setFollowUp(987654321, true, 'tony')
    }

    def "get should answer empty when the entry is not in Echo"() {

        expect:
        !repo.get(987654321).isPresent()
    }

    def "delete should hide the entry, keep its contacts and links, audit it, and answer false the second time"() {

        given:
        Contact c = repo.saveContact('zz Contact ' + uniq(), null)
        int id = repo.save(0, new EntryDraft(null, 'zz delete ' + uniq(), null, null, null, null, false, null,
                                             [c.id()], ['https://a.example']), 'tony')

        when:
        boolean first = repo.delete(id)
        boolean second = repo.delete(id)

        then: 'Leonardo Story 7101: a soft delete -- hidden, every row kept, the change logged'
        first
        !second
        !repo.get(id).isPresent()
        count('SELECT COUNT(*) FROM dbo.DailyWorkEntry WHERE DailyWorkEntryID = ? AND IsDeleted = 1 AND DeletedOn IS NOT NULL', id) == 1
        count('SELECT COUNT(*) FROM dbo.DailyWorkEntryContact WHERE DailyWorkEntryID = ?', id) == 1
        count('SELECT COUNT(*) FROM dbo.DailyWorkEntryLink WHERE DailyWorkEntryID = ?', id) == 1
        repo.listContacts().any { Contact x -> x.id() == c.id() }
        logRows('DailyWorkEntry', 'DailyWorkEntryID', id).any { Map<String, Object> r -> r.IsDeleted == true }
    }

    def "restore should bring a deleted entry back whole, and answer false when it is not deleted"() {

        given:
        int id = repo.save(0, notesDraft(null, 'zz restore ' + uniq(), [note(null, '12/01/2026', 'kept')]), 'tony')

        when:
        boolean notDeleted = repo.restore(id, 'tony')
        repo.delete(id, 'tony')
        boolean back = repo.restore(id, 'tony')

        then:
        !notDeleted
        back
        repo.get(id).isPresent()
        repo.get(id).get().noteItems()*.text() == ['kept']
        repo.get(id).get().deletedOn() == null
    }

    def "setStatus should store the status and keep the resolved date in step with closed"() {

        given:
        int id = repo.save(0, notesDraft(null, 'zz status ' + uniq(), []), 'tony')

        when:
        boolean saved = repo.setStatus(id, 'inprogress', 'tony')
        Entry going = repo.get(id).get()
        repo.setStatus(id, 'closed', 'tony')
        Entry closed = repo.get(id).get()
        repo.setStatus(id, 'done', 'tony')
        Entry done = repo.get(id).get()

        then:
        saved
        going.status() == 'inprogress' && going.resolvedDate() == null
        closed.status() == 'closed' && closed.resolvedDate() != null
        done.status() == 'done' && done.resolvedDate() == null
        !repo.setStatus(987654321, 'done', 'tony')
    }

    // ---- named links (Story 6934) --------------------------------------------------------------

    def "save should keep named and unnamed web links in order and get and search should read them back"() {

        given:
        String done = 'zz named links ' + uniq()
        List<WebLink> links = [new WebLink('https://wiki.example/b', 'Runbook B'), new WebLink('https://wiki.example/a', null),
                               new WebLink('https://jira.example/CLM-1', 'CLM-1')]

        when:
        int id = repo.save(0, webDraft(done, links), 'tony')
        Entry e = repo.get(id).get()
        Entry found = repo.search(new Filter(null, null, done, null, null, false, 20)).find { Entry x -> x.id() == id }

        then:
        e.webLinks() == links
        e.links() == links*.url()
        found.webLinks() == links
        found.links() == links*.url()
    }

    def "save should read every name as null when no web link has a name"() {

        given:
        List<WebLink> links = [new WebLink('https://a.example', null), new WebLink('https://b.example', null)]

        when:
        int id = repo.save(0, webDraft('zz unnamed links ' + uniq(), links), 'tony')

        then:
        repo.get(id).get().webLinks() == links
    }

    def "save should change only a link's name and keep its url when an edit renames it"() {

        given:
        String done = 'zz rename link ' + uniq()
        int id = repo.save(0, webDraft(done, [new WebLink('https://a.example', 'Old')]), 'tony')

        when:
        repo.save(id, webDraft(done, [new WebLink('https://a.example', 'New')]), 'felix')
        Entry renamed = repo.get(id).get()
        repo.save(id, webDraft(done, [new WebLink('https://a.example', null)]), 'felix')
        Entry cleared = repo.get(id).get()

        then:
        renamed.webLinks() == [new WebLink('https://a.example', 'New')]
        cleared.webLinks() == [new WebLink('https://a.example', null)]
    }

    def "save should keep the plain links with no names when a draft sends only the links list"() {

        when:
        int id = repo.save(0, new EntryDraft(null, 'zz plain links ' + uniq(), null, null, null, null, false, null, null,
                                             ['https://a.example', 'https://b.example']), 'tony')

        then:
        repo.get(id).get().webLinks() == [new WebLink('https://a.example', null), new WebLink('https://b.example', null)]
    }

    // ---- dated notes (Story 6934) --------------------------------------------------------------

    def "save should store the dated notes and get should read them oldest first with the count and last activity"() {

        given:
        String done = 'zz notes ' + uniq()
        List<NoteDraft> notes = [note(null, '12/03/2026', 'third'), note(null, '12/01/2026', 'first'), note(null, '12/02/2026', 'second')]

        when:
        int id = repo.save(0, notesDraft(dt('11/20/2026 09:00'), done, notes), 'tony')
        Entry e = repo.get(id).get()

        then:
        e.noteItems()*.text() == ['first', 'second', 'third']
        e.noteItems()*.noteDate() == [getLocalDate('12/01/2026'), getLocalDate('12/02/2026'), getLocalDate('12/03/2026')]
        e.noteItems().every { Note n -> n.id() > 0 && n.entryId() == id && !n.cut() && n.createdBy() == 'tony' && n.createdDate() != null }
        e.noteItems().every { Note n -> n.modifiedBy() == null && n.modifiedDate() == null }
        e.noteItems()*.id().toSet().size() == 3
        e.noteCount() == 3
        e.lastActivity() == dt('12/03/2026 00:00')
        e.notes() == null
    }

    def "get should date the last activity on the work date when the notes are all older than the entry"() {

        when:
        int id = repo.save(0, notesDraft(dt('11/20/2026 09:00'), 'zz old notes ' + uniq(), [note(null, '11/01/2026', 'old')]), 'tony')
        Entry e = repo.get(id).get()

        then:
        e.noteCount() == 1
        e.lastActivity() == dt('11/20/2026 09:00')
    }

    def "save should keep markup, quotes and line breaks in a note's text when they are typed"() {

        given:
        String text = 'a <b> & "c" \'d\'\r\nline two\tend'

        when:
        int id = repo.save(0, notesDraft(null, 'zz markup note ' + uniq(), [note(null, '12/01/2026', text)]), 'tony')

        then:
        repo.get(id).get().noteItems()*.text() == [text]
    }

    def "save should update an edited note by id, delete a left-out note and add a new one when the notes are saved again"() {

        given:
        String done = 'zz edit notes ' + uniq()
        int id = repo.save(0, notesDraft(null, done, [note(null, '12/01/2026', 'keep me'), note(null, '12/02/2026', 'edit me'),
                                                      note(null, '12/03/2026', 'drop me')]), 'tony')
        List<Note> first = repo.get(id).get().noteItems()
        Note keep = first.find { Note n -> n.text() == 'keep me' }
        Note edit = first.find { Note n -> n.text() == 'edit me' }
        Note drop = first.find { Note n -> n.text() == 'drop me' }

        when:
        repo.save(id, notesDraft(null, done, [note(keep.id(), '12/01/2026', 'keep me'), note(edit.id(), '12/04/2026', 'edited'),
                                              note(null, '12/05/2026', 'brand new')]), 'felix')
        List<Note> got = repo.get(id).get().noteItems()

        then:
        got*.text() == ['keep me', 'edited', 'brand new']
        got[0].id() == keep.id()
        got[0].modifiedBy() == null
        got[1].id() == edit.id()
        got[1].noteDate() == getLocalDate('12/04/2026')
        got[1].modifiedBy() == 'felix'
        got[1].modifiedDate() != null
        got[2].id() > 0
        got[2].id() != drop.id()
        got[2].createdBy() == 'felix'
        count('SELECT COUNT(*) FROM dbo.DailyWorkNote WHERE DailyWorkNoteID = ?', drop.id()) == 0
        count('SELECT COUNT(*) FROM dbo.DailyWorkNote WHERE DailyWorkEntryID = ?', id) == 3
    }

    def "save should remove every note when the notes are saved again as an empty set"() {

        given:
        String done = 'zz clear notes ' + uniq()
        int id = repo.save(0, notesDraft(null, done, [note(null, '12/01/2026', 'a'), note(null, '12/02/2026', 'b')]), 'tony')

        when:
        repo.save(id, notesDraft(null, done, []), 'tony')
        Entry e = repo.get(id).get()

        then:
        e.noteItems() == []
        e.noteCount() == 0
    }

    def "save should leave the notes alone when an edit sends no noteItems"() {

        given:
        String done = 'zz keep notes ' + uniq()
        int id = repo.save(0, notesDraft(null, done, [note(null, '12/01/2026', 'a'), note(null, '12/02/2026', 'b')]), 'tony')
        List<Note> before = repo.get(id).get().noteItems()

        when:
        repo.save(id, new EntryDraft(null, done + ' changed', null, null, null, null, false, null, null, null, null), 'felix')
        Entry e = repo.get(id).get()

        then:
        e.workDone() == done + ' changed'
        e.noteItems() == before
        e.noteCount() == 2
    }

    def "save should refuse a note id from another entry and change nothing on either entry"() {

        given:
        String doneA = 'zz notes A ' + uniq()
        String doneB = 'zz notes B ' + uniq()
        int a = repo.save(0, notesDraft(null, doneA, [note(null, '12/01/2026', 'belongs to A')]), 'tony')
        int b = repo.save(0, notesDraft(null, doneB, [note(null, '12/01/2026', 'belongs to B')]), 'tony')
        Note ofA = repo.get(a).get().noteItems()[0]
        List<Note> beforeB = repo.get(b).get().noteItems()

        when:
        repo.save(b, notesDraft(null, doneB + ' changed', [note(ofA.id(), '12/02/2026', 'stolen')]), 'felix')

        then:
        SaveRefusedException ex = thrown()
        ex.message == 'A note on this entry is no longer in Echo. Nothing was saved.'
        repo.get(a).get().noteItems() == [ofA]
        repo.get(b).get().noteItems() == beforeB
        repo.get(b).get().workDone() == doneB
    }

    def "save should refuse a note id on a new entry and write nothing"() {

        given:
        String doneA = 'zz notes src ' + uniq()
        int a = repo.save(0, notesDraft(null, doneA, [note(null, '12/01/2026', 'mine')]), 'tony')
        Note ofA = repo.get(a).get().noteItems()[0]
        String done = 'zz notes new ' + uniq()

        when:
        repo.save(0, notesDraft(null, done, [note(ofA.id(), '12/02/2026', 'stolen')]), 'tony')

        then:
        SaveRefusedException ex = thrown()
        ex.message == 'A note on this entry is no longer in Echo. Nothing was saved.'
        count('SELECT COUNT(*) FROM dbo.DailyWorkEntry WHERE WorkDone = ?', done) == 0
        repo.get(a).get().noteItems() == [ofA]
    }

    def "search should find an entry by a note's day only when activity is asked for"() {

        given:
        String tag = 'zzact' + uniq()
        int noted = repo.save(0, notesDraft(dt('01/10/2001 09:00'), tag + ' noted', [note(null, '01/20/2001', 'later work')]), 'tony')
        int plain = repo.save(0, dated('01/10/2001 10:00', tag + ' plain'), 'tony')
        int inside = repo.save(0, dated('01/18/2001 10:00', tag + ' inside'), 'tony')

        when:
        List<Entry> active = repo.search(new Filter(getLocalDate('01/15/2001'), getLocalDate('01/25/2001'), tag, null, null, false, 500, true))
        List<Integer> own = repo.search(new Filter(getLocalDate('01/15/2001'), getLocalDate('01/25/2001'), tag, null, null, false, 500, false))*.id()

        then:
        active*.id() == [noted, inside]
        active[0].noteCount() == 1
        active[0].lastActivity() == dt('01/20/2001 00:00')
        own == [inside]
        !own.contains(plain)
    }

    def "search should not find an entry by a note's day outside the span when activity is asked for"() {

        given:
        String tag = 'zzactout' + uniq()
        repo.save(0, notesDraft(dt('01/10/2001 09:00'), tag + ' noted', [note(null, '02/20/2001', 'much later')]), 'tony')

        expect:
        repo.search(new Filter(getLocalDate('01/15/2001'), getLocalDate('01/25/2001'), tag, null, null, false, 500, true)) == []
    }

    def "searchNotes should answer the notes in a span of days, newest day first, and none outside it"() {

        given:
        int a = repo.save(0, notesDraft(dt('01/01/2001 09:00'), 'zz span A ' + uniq(),
                                        [note(null, '01/04/2001', 'a before'), note(null, '01/05/2001', 'a first'),
                                         note(null, '01/07/2001', 'a last')]), 'tony')
        int b = repo.save(0, notesDraft(dt('01/01/2001 09:00'), 'zz span B ' + uniq(),
                                        [note(null, '01/06/2001', 'b middle'), note(null, '01/08/2001', 'b after')]), 'tony')

        when:
        List<Note> got = repo.searchNotes(getLocalDate('01/05/2001'), getLocalDate('01/07/2001'), [], 2000)
            .findAll { Note n -> n.entryId() in [a, b] }

        then:
        got*.text() == ['a last', 'b middle', 'a first']
        got.every { Note n -> !n.cut() }
    }

    def "searchNotes should answer every note of the given entries and no others when entry ids are given"() {

        given:
        int a = repo.save(0, notesDraft(null, 'zz ids A ' + uniq(), [note(null, '01/04/2001', 'a1'), note(null, '01/05/2001', 'a2')]), 'tony')
        int b = repo.save(0, notesDraft(null, 'zz ids B ' + uniq(), [note(null, '01/06/2001', 'b1')]), 'tony')
        int c = repo.save(0, notesDraft(null, 'zz ids C ' + uniq(), [note(null, '01/05/2001', 'c1')]), 'tony')

        when:
        List<Note> onlyA = repo.searchNotes(null, null, [a], 2000)
        List<Note> aAndC = repo.searchNotes(null, null, [a, c], 2000)
        List<Note> aInSpan = repo.searchNotes(getLocalDate('01/05/2001'), getLocalDate('01/05/2001'), [a, b], 2000)

        then:
        onlyA*.text() == ['a2', 'a1']
        onlyA.every { Note n -> n.entryId() == a }
        aAndC*.text().toSet() == ['a1', 'a2', 'c1'].toSet()
        aInSpan*.text() == ['a2']
    }

    def "searchNotes should cut a long note to 2000 characters and say so"() {

        given:
        String text = getReplicatedString('x', 2500)
        int id = repo.save(0, notesDraft(null, 'zz long note ' + uniq(), [note(null, '01/05/2001', text)]), 'tony')

        when:
        List<Note> got = repo.searchNotes(null, null, [id], 2000)

        then:
        got.size() == 1
        got[0].cut()
        got[0].text().length() == 2000
        repo.get(id).get().noteItems()[0].text() == text
    }

    def "searchNotes should answer at most top notes when more match"() {

        given:
        int id = repo.save(0, notesDraft(null, 'zz top notes ' + uniq(),
                                         [note(null, '01/04/2001', 'n1'), note(null, '01/05/2001', 'n2'), note(null, '01/06/2001', 'n3')]), 'tony')

        expect:
        repo.searchNotes(null, null, [id], 2)*.text() == ['n3', 'n2']
    }

    def "delete should keep the entry's dated notes but leave them out of a span search"() {

        given:
        int id = repo.save(0, notesDraft(null, 'zz delete notes ' + uniq(), [note(null, '12/01/2026', 'a'), note(null, '12/02/2026', 'b')]), 'tony')

        when:
        boolean gone = repo.delete(id)

        then: 'Leonardo Story 7101: kept for Restore; a search by date no longer finds them, a search naming the story does'
        gone
        count('SELECT COUNT(*) FROM dbo.DailyWorkNote WHERE DailyWorkEntryID = ?', id) == 2
        repo.searchNotes(getLocalDate('12/01/2026'), getLocalDate('12/02/2026'), null, 5000).every { it.entryId() != id }
        repo.searchNotes(null, null, [id], 2000).size() == 2
    }

    // ---- helpers -------------------------------------------------------------------------------

    /** Story 6934: a draft with the given web links (the links list carries their URLs, as the service sends it). */
    private static EntryDraft webDraft(String workDone, List<WebLink> links) {
        new EntryDraft(null, workDone, null, null, null, null, false, null, null, links*.url(), null, links, null)
    }

    /** Story 6934: a draft with the given dated notes. */
    private static EntryDraft notesDraft(LocalDateTime when, String workDone, List<NoteDraft> notes) {
        new EntryDraft(when, workDone, null, null, null, null, false, null, null, null, null, null, notes)
    }

    private static NoteDraft note(Integer id, String day, String text) {
        new NoteDraft(id, getLocalDate(day), text)
    }

    private List<Integer> idsFor(String text) {
        repo.search(new Filter(null, null, text, null, null, false, 500))*.id()
    }

    private static EntryDraft draft(String workDone) {
        new EntryDraft(null, workDone, null, null, null, null, false, null, null, null)
    }

    private static EntryDraft dated(String when, String workDone) {
        new EntryDraft(dt(when), workDone, null, null, null, null, false, null, null, null)
    }

    private static LocalDateTime dt(String when) { getLocalDateTime(when) }

    /** "3,7" -> [3, 7]; null -> null. */
    private static List<Integer> intsOf(String csv) {
        csv == null ? null : csv.split(',').collect { String s -> Integer.valueOf(s) }
    }

    /** "a|b" -> ['a', 'b']; null -> null. */
    private static List<String> linesOf(String items) {
        items == null ? null : items.split('\\|').toList()
    }

    private static Object callSave(JdbcDailyWorkRepository r, String what) {
        switch (what) {
            case 'saveTeam': return r.saveTeam('   ')
            case 'saveContact': return r.saveContact('   ', null)
            case 'saveKind': return r.saveKind('   ')
            default: throw new IllegalArgumentException(what)
        }
    }
}
