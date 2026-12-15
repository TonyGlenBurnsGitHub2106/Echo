package com.echo

// Story 6852: Daily Work -- the rules in front of the procs (trimming, limits, links, contacts, search).
// Story 6934: named web links, dated notes, the activity search and searchNotes.
// Story 6936: the status search, resolve / reopen, and the story's checklist items.

import java.time.LocalDate
import java.time.LocalDateTime

import com.echo.DailyWorkModels.Contact
import com.echo.DailyWorkModels.Entry
import com.echo.DailyWorkModels.EntryDraft
import com.echo.DailyWorkModels.Filter
import com.echo.DailyWorkModels.TodoOrder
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

class DailyWorkServiceSpec extends EchoSpockBaseSpec {

    DailyWorkRepository repo = Mock()
    DailyWorkService service = new DailyWorkService(repo)

    // ---- lookups -------------------------------------------------------------------------------

    def "lookups should hand back the teams, contacts and kinds when the page asks for its dropdowns"() {

        given:
        List<Team> teams = [new Team(1, 'Claims')]
        List<Contact> contacts = [new Contact(2, 'Jill', 1, 'Claims')]
        List<Kind> kinds = [new Kind(3, 'Jira')]

        when:
        Lookups got = service.lookups()

        then:
        1 * repo.listTeams() >> teams
        1 * repo.listContacts() >> contacts
        1 * repo.listKinds() >> kinds
        got.teams().is(teams)
        got.contacts().is(contacts)
        got.kinds().is(kinds)
    }

    // ---- teams, contacts, kinds ----------------------------------------------------------------

    def "addTeam should trim the name and answer the repository's team when the name is padded"() {

        given:
        Team t = new Team(4, 'Claims')

        when:
        Team got = service.addTeam('  Claims  ')

        then:
        1 * repo.saveTeam('Claims') >> t
        got.is(t)
    }

    def "addKind should trim the name and answer the repository's kind when the name is padded"() {

        given:
        Kind k = new Kind(5, 'Jira')

        when:
        Kind got = service.addKind(' Jira ')

        then:
        1 * repo.saveKind('Jira') >> k
        got.is(k)
    }

    @Unroll
    def "addContact should pass team #expected when the team id is #scenario"() {

        when:
        service.addContact(' Jill ', teamId)

        then:
        1 * repo.saveContact('Jill', expected)

        where:
        scenario      | teamId || expected
        'null'        | null   || null
        'zero'        | 0      || null
        'negative'    | -3     || null
        'positive'    | 7      || 7
    }

    @Unroll
    def "#seq. #what should refuse '#message' when the name is #scenario"() {

        given:
        String name = repeat == null ? value : getReplicatedString(value, repeat)

        when:
        callAdd(service, what, name)

        then:
        IllegalArgumentException ex = thrown()
        ex.message == message
        0 * repo._

        where:
        seq | what         | scenario            | value | repeat || message
        1   | 'addTeam'    | 'null'              | null  | null   || 'A team needs a name.'
        2   | 'addTeam'    | 'blank'             | '   ' | null   || 'A team needs a name.'
        3   | 'addTeam'    | '101 characters'    | 'x'   | 101    || "A team's name is longer than 100 characters."
        4   | 'addContact' | 'empty'             | ''    | null   || 'A contact needs a name.'
        5   | 'addContact' | '151 characters'    | 'x'   | 151    || "A contact's name is longer than 150 characters."
        6   | 'addKind'    | 'null'              | null  | null   || 'A kind of work needs a name.'
        7   | 'addKind'    | '101 characters'    | 'x'   | 101    || "A kind of work's name is longer than 100 characters."
    }

    @Unroll
    def "#what should accept the name when it is exactly #max characters"() {

        given:
        String name = getReplicatedString('x', max)

        when:
        callAdd(service, what, name)

        then:
        1 * repo./save.*/(*_)

        where:
        what         | max
        'addTeam'    | 100
        'addContact' | 150
        'addKind'    | 100
    }

    // ---- save: what I did ----------------------------------------------------------------------

    def "save should trim what I did and pass the user and the repository's id through when only workDone is given"() {

        given:
        EntryDraft sent = null

        when:
        int id = service.save(0, new EntryDraft(null, '  Fixed the batch  ', null, null, null, null, null, null, null, null), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 41 }
        id == 41
        sent.workDone() == 'Fixed the batch'
        sent.workDate() == null
        sent.storyRef() == null
        sent.teamId() == null
        sent.kindId() == null
        sent.minutesSpent() == null
        sent.followUp() == false
        sent.notes() == null
        sent.contactIds() == []
        sent.links() == []
    }

    @Unroll
    // Story 6933: a title or what I did is enough; both blank is refused.
    def "save should refuse 'Give it a title or say what you did.' when workDone is #scenario and there is no title"() {

        when:
        service.save(0, new EntryDraft(null, workDone, null, null, null, null, null, null, null, null, title), 'tony')

        then:
        IllegalArgumentException ex = thrown()
        ex.message == 'Give it a title or say what you did.'
        0 * repo._

        where:
        scenario    | workDone | title
        'null'      | null     | null
        'empty'     | ''       | ''
        'blank'     | '   '    | '  '
        'a newline' | '\n\t'   | '\t'
    }

    def "save should refuse 'Give it a title or say what you did.' when the draft itself is null"() {

        when:
        service.save(0, null, 'tony')

        then:
        IllegalArgumentException ex = thrown()
        ex.message == 'Give it a title or say what you did.'
        0 * repo._
    }

    def "save should accept a title alone and send it trimmed with an empty workDone"() {

        given:
        EntryDraft sent = null

        when:
        int id = service.save(0, new EntryDraft(null, null, null, null, null, null, null, null, null, null, '  Claims call  '), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 41 }
        id == 41
        sent.title() == 'Claims call'
        sent.workDone() == ''
    }

    def "save should send a null title when the title is blank and workDone is given"() {

        given:
        EntryDraft sent = null

        when:
        service.save(0, new EntryDraft(null, 'Did a thing', null, null, null, null, null, null, null, null, '   '), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.title() == null
        sent.workDone() == 'Did a thing'
    }

    def "save should refuse a title longer than 200 characters"() {

        when:
        service.save(0, new EntryDraft(null, null, null, null, null, null, null, null, null, null, 'x' * 201), 'tony')

        then:
        IllegalArgumentException ex = thrown()
        ex.message == 'The title is longer than 200 characters. Put the rest in What did you do.'
        0 * repo._
    }

    def "the ten-argument EntryDraft should carry no title"() {

        expect:
        new EntryDraft(null, 'w', null, null, null, null, null, null, null, null).title() == null
    }

    @Unroll
    def "save should save when workDone is #scenario"() {

        given:
        String workDone = getReplicatedString('w', length) + pad

        when:
        Exception err = null
        try { service.save(0, new EntryDraft(null, workDone, null, null, null, null, null, null, null, null), 'tony') }
        catch (IllegalArgumentException ex) { err = ex }

        then: 'Story 7093: the Description has no length cap'
        1 * repo.save(*_) >> 1
        err == null

        where:
        scenario                          | length | pad
        '1000 characters'                 | 1000   | ''
        '1001 characters'                 | 1001   | ''
        '50000 characters plus spaces'    | 50000  | '   '
    }

    // ---- save: the assignee (Story 7094) ------------------------------------------------------

    @Unroll
    def "save should send assignee #sentAs when the page sends #scenario"() {

        given:
        EntryDraft sent = null
        EntryDraft d = new EntryDraft(null, 'w', null, null, null, null, null, null, null, null, 'T', null, null, assignee)

        when:
        service.save(0, d, 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.assigneeId() == sentAs

        where:
        scenario                      | assignee || sentAs
        'nothing (leave it as it is)' | null     || null
        'no one (0)'                  | 0        || 0
        'a negative id'               | -4       || 0
        'a contact'                   | 12       || 12
    }

    def "save should leave the assignee alone when the draft is the older kind with no assignee"() {

        given:
        EntryDraft sent = null

        when:
        service.save(0, new EntryDraft(null, 'w', null, null, null, null, null, null, null, null, 'T', null, null), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.assigneeId() == null
    }

    // ---- save: story, minutes, ids, notes ------------------------------------------------------

    @Unroll
    def "save should pass the story as #expected when it is #scenario"() {

        given:
        EntryDraft sent = null

        when:
        service.save(0, new EntryDraft(null, 'W', story, null, null, null, null, null, null, null), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.storyRef() == expected

        where:
        scenario    | story          || expected
        'null'      | null           || null
        'blank'     | '   '          || null
        'padded'    | ' CLM-12 '     || 'CLM-12'
    }

    @Unroll
    def "save should #outcome when the story is #length characters"() {

        given:
        String story = getReplicatedString('s', length)
        Exception err = null

        when:
        try { service.save(0, new EntryDraft(null, 'W', story, null, null, null, null, null, null, null), 'tony') }
        catch (IllegalArgumentException ex) { err = ex }

        then:
        (saved ? 1 : 0) * repo.save(*_) >> 1
        saved ? err == null : err.message == 'The story is longer than 400 characters.'

        where:
        scenario  | length || saved | outcome
        'at max'  | 400    || true  | 'save'
        'over'    | 401    || false | 'refuse'
    }

    @Unroll
    def "#seq. save should #outcome when the minutes are #scenario"() {

        given:
        Exception err = null

        when:
        try { service.save(0, new EntryDraft(null, 'W', null, null, null, minutes, null, null, null, null), 'tony') }
        catch (IllegalArgumentException ex) { err = ex }

        then:
        (saved ? 1 : 0) * repo.save(*_) >> 1
        saved ? err == null : err.message == 'Minutes spent should be between 0 and 1440.'

        where:
        seq | scenario          | minutes || saved | outcome
        1   | 'null'            | null    || true  | 'save'
        2   | 'zero'            | 0       || true  | 'save'
        3   | 'one'             | 1       || true  | 'save'
        4   | 'a whole day'     | 1440    || true  | 'save'
        5   | 'one past a day'  | 1441    || false | 'refuse'
        6   | 'negative'        | -1      || false | 'refuse'
        7   | 'huge'            | 99999   || false | 'refuse'
    }

    @Unroll
    def "save should pass team #team and kind #kind when they are #scenario"() {

        given:
        EntryDraft sent = null

        when:
        service.save(0, new EntryDraft(null, 'W', null, teamId, kindId, null, null, null, null, null), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.teamId() == team
        sent.kindId() == kind

        where:
        scenario        | teamId | kindId || team | kind
        'null'          | null   | null   || null | null
        'zero'          | 0      | 0      || null | null
        'negative'      | -1     | -9     || null | null
        'positive'      | 3      | 8      || 3    | 8
    }

    @Unroll
    def "save should pass followUp #expected when it is #scenario"() {

        given:
        EntryDraft sent = null

        when:
        service.save(0, new EntryDraft(null, 'W', null, null, null, null, followUp, null, null, null), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.followUp() == expected
        sent.isFollowUp() == expected

        where:
        scenario    | followUp || expected
        'left out'  | null     || false
        'false'     | false    || false
        'true'      | true     || true
    }

    @Unroll
    def "save should pass the notes as #expected when they are #scenario"() {

        given:
        EntryDraft sent = null

        when:
        service.save(0, new EntryDraft(null, 'W', null, null, null, null, null, notes, null, null), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.notes() == expected

        where:
        scenario    | notes            || expected
        'null'      | null             || null
        'blank'     | ' \n '           || null
        'padded'    | '  long text  '  || 'long text'
    }

    def "save should pass the work date through unchanged when one is given"() {

        given:
        LocalDateTime when = getLocalDateTime('11/25/2026 09:30')
        EntryDraft sent = null

        when:
        service.save(0, new EntryDraft(when, 'W', null, null, null, null, null, null, null, null), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.workDate() == when
    }

    @Unroll
    def "save should save under id #expected when the id is #scenario"() {

        when:
        service.save(id, new EntryDraft(null, 'W', null, null, null, null, null, null, null, null), 'tony')

        then:
        1 * repo.save(expected, _, 'tony') >> 1

        where:
        scenario    | id || expected
        'zero'      | 0  || 0
        'negative'  | -5 || 0
        'positive'  | 9  || 9
    }

    // ---- save: contacts ------------------------------------------------------------------------

    @Unroll
    def "save should pass the contacts as #expected when they are #scenario"() {

        given:
        EntryDraft sent = null

        when:
        service.save(0, new EntryDraft(null, 'W', null, null, null, null, null, null, intsOf(ids), null), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.contactIds() == intsOf(expected)

        where:
        scenario                               | ids                   || expected
        'null'                                 | null                  || ''
        'empty'                                | ''                    || ''
        'in the order picked'                  | '7,3,12'              || '7,3,12'
        'repeated, keeping the first place'    | '3,7,3,12,7'          || '3,7,12'
        'mixed with null, zero and negatives'  | 'null,5,0,-2,null,6'  || '5,6'
    }

    @Unroll
    def "save should #outcome when the entry names #count different contacts"() {

        given:
        List<Integer> ids = (1..count).toList()
        Exception err = null

        when:
        try { service.save(0, new EntryDraft(null, 'W', null, null, null, null, null, null, ids, null), 'tony') }
        catch (IllegalArgumentException ex) { err = ex }

        then:
        (saved ? 1 : 0) * repo.save(*_) >> 1
        saved ? err == null : err.message == 'An entry can name up to 50 contacts.'

        where:
        scenario  | count || saved | outcome
        'at max'  | 50    || true  | 'save'
        'over'    | 51    || false | 'refuse'
    }

    def "save should count contacts after repeats are dropped when the same contact is picked many times"() {

        given:
        List<Integer> ids = (1..50).toList() + (1..50).toList()

        when:
        service.save(0, new EntryDraft(null, 'W', null, null, null, null, null, null, ids, null), 'tony')

        then:
        1 * repo.save(0, { EntryDraft d -> d.contactIds().size() == 50 }, 'tony') >> 1
    }

    // ---- one link: edit and delete (Story 7090) --------------------------------------------------

    def "updateLink should trim both addresses and the name and pass them on"() {

        when:
        boolean ok = service.updateLink(7, ' https://old ', new WebLink(' https://new ', '  Spec  '), 'tony')

        then:
        1 * repo.updateLink(7, 'https://old', 'https://new', 'Spec', 'tony') >> true
        ok
    }

    def "updateLink should send no name when the name is blank"() {

        when:
        service.updateLink(7, 'https://old', new WebLink('https://new', '   '), 'tony')

        then:
        1 * repo.updateLink(7, 'https://old', 'https://new', null, 'tony') >> true
    }

    @Unroll
    def "updateLink should refuse #scenario and touch nothing"() {

        when:
        service.updateLink(id, oldUrl, link, 'tony')

        then:
        IllegalArgumentException err = thrown()
        err.message == message
        0 * repo._

        where:
        scenario               | id | oldUrl        | link                                    || message
        'a bad story id'       | 0  | 'https://old' | new WebLink('https://new', null)        || 'invalid id'
        'no old address'       | 7  | '  '          | new WebLink('https://new', null)        || 'Say which link to change.'
        'no new address'       | 7  | 'https://old' | new WebLink('  ', null)                 || 'The link needs its address.'
        'no link at all'       | 7  | 'https://old' | null                                    || 'The link needs its address.'
        'a javascript address' | 7  | 'https://old' | new WebLink('javascript:alert(1)', null) || 'A link cannot be a javascript:, vbscript: or data: address.'
        'a tab in the address' | 7  | 'https://old' | new WebLink('https://a\tb', null)       || 'A link cannot hold a tab or a line break.'
    }

    // ---- Leonardo Story 7099: stories linked to stories ------------------------------------------

    def "addRelated should drop blanks and repeats and pass the rest on"() {

        when:
        int added = service.addRelated(7, new DailyWorkModels.RelatedAdd([12, null, 30, 12, 0]), 'tony')

        then:
        1 * repo.addRelated(7, [12, 30], 'tony') >> 2
        added == 2
    }

    @Unroll
    def "addRelated should refuse #scenario and touch nothing"() {

        when:
        service.addRelated(id, req, 'tony')

        then:
        IllegalArgumentException err = thrown()
        err.message == message
        0 * repo._

        where:
        scenario          | id | req                                                     || message
        'no story'        | 0  | new DailyWorkModels.RelatedAdd([12])                    || 'invalid id'
        'no body'         | 7  | null                                                    || 'Pick at least one story to link.'
        'an empty list'   | 7  | new DailyWorkModels.RelatedAdd([])                      || 'Pick at least one story to link.'
        'itself'          | 7  | new DailyWorkModels.RelatedAdd([12, 7])                 || 'A story cannot be linked to itself.'
        'too many at once'| 7  | new DailyWorkModels.RelatedAdd((1000..1100).toList())   || 'Link up to 100 stories at a time.'
    }

    def "listRelated and deleteRelated should pass straight through"() {

        when:
        def list = service.listRelated(7)
        boolean ok = service.deleteRelated(7, 3)

        then:
        1 * repo.listRelated(7) >> []
        1 * repo.deleteRelated(7, 3) >> true
        list == []
        ok
    }

    def "deleteRelated should refuse a missing id and touch nothing"() {

        when:
        service.deleteRelated(7, 0)

        then:
        thrown(IllegalArgumentException)
        0 * repo._
    }

    def "deleteLink should trim the address and pass it on"() {

        when:
        boolean ok = service.deleteLink(7, ' https://old ', 'tony')

        then:
        1 * repo.deleteLink(7, 'https://old', 'tony') >> true
        ok
    }

    @Unroll
    def "deleteLink should refuse #scenario and touch nothing"() {

        when:
        service.deleteLink(id, url, 'tony')

        then:
        IllegalArgumentException err = thrown()
        err.message == message
        0 * repo._

        where:
        scenario         | id | url           || message
        'a bad story id' | 0  | 'https://old' || 'invalid id'
        'no address'     | 7  | null          || 'Say which link to take off.'
    }

    // ---- save: links ---------------------------------------------------------------------------

    @Unroll
    def "#seq. save should pass the links as #expected when they are #scenario"() {

        given:
        EntryDraft sent = null

        when:
        service.save(0, new EntryDraft(null, 'W', null, null, null, null, null, null, null, linesOf(links)), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.links() == linesOf(expected)

        where:
        seq | scenario                         | links                                       || expected
        1   | 'null'                           | null                                        || ''
        2   | 'one link'                       | 'https://a.example/x'                       || 'https://a.example/x'
        3   | 'two items'                      | 'https://a.example|http://b.example'        || 'https://a.example|http://b.example'
        4   | 'one item holding two lines'     | 'https://a.example\nhttps://b.example'      || 'https://a.example|https://b.example'
        5   | 'Windows line ends'              | 'https://a.example\r\nhttps://b.example\r\n'|| 'https://a.example|https://b.example'
        6   | 'padded'                         | '   https://a.example   '                   || 'https://a.example'
        7   | 'blank lines and a null item'    | '\n  \nhttps://a.example\n\n|null|   '      || 'https://a.example'
        8   | 'upper case schemes'             | 'HTTPS://A.EXAMPLE|Http://b.example'        || 'HTTPS://A.EXAMPLE|Http://b.example'
        9   | 'all blank'                      | ' |\n|'                                     || ''
    }

    @Unroll
    def "save should take a link that does not start with http:// or https:// when it is #scenario"() {   // Story 6954

        given:
        EntryDraft sent = null

        when:
        service.save(0, new EntryDraft(null, 'W', null, null, null, null, null, null, null, linesOf(links)), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.links() == expected

        where:
        scenario                     | links                                 || expected
        'a bare host'                | 'confluence.example/page'             || ['confluence.example/page']
        'ftp'                        | 'ftp://files.example'                 || ['ftp://files.example']
        'a file share'               | '\\\\server\\share\\spec.docx'        || ['\\\\server\\share\\spec.docx']
        'a scheme with no slashes'   | 'https:a.example'                     || ['https:a.example']
        'one bare among good'        | 'https://a.example\nwww.b.example'    || ['https://a.example', 'www.b.example']
    }

    @Unroll
    def "save should refuse a link that runs code when it is #scenario"() {   // Story 6954

        when:
        service.save(0, new EntryDraft(null, 'W', null, null, null, null, null, null, null, linesOf(links)), 'tony')

        then:
        IllegalArgumentException ex = thrown()
        ex.message == 'A link cannot be a javascript:, vbscript: or data: address.'
        0 * repo._

        where:
        scenario       | links
        'javascript'   | 'javascript:alert(1)'
        'upper case'   | 'JavaScript:alert(1)'
        'vbscript'     | 'vbscript:msgbox'
        'data'         | 'data:text/html,x'
    }

    @Unroll
    def "save should #outcome when the entry holds #count links"() {

        given:
        List<String> links = (1..count).collect { 'https://a.example/' + it }
        Exception err = null

        when:
        try { service.save(0, new EntryDraft(null, 'W', null, null, null, null, null, null, null, links), 'tony') }
        catch (IllegalArgumentException ex) { err = ex }

        then:
        (saved ? 1 : 0) * repo.save(*_) >> 1
        saved ? err == null : err.message == 'An entry can hold up to 50 links.'

        where:
        scenario  | count || saved | outcome
        'at max'  | 50    || true  | 'save'
        'over'    | 51    || false | 'refuse'
    }

    // ---- save: named links (Story 6934) --------------------------------------------------------

    @Unroll
    def "#seq. save should send the link as '#url' named #expectedName when the url is #scenario and the name is #nameScenario"() {

        given:
        EntryDraft sent = null

        when:
        service.save(0, webDraft([new WebLink(url, name)]), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.webLinks() == [new WebLink(expectedUrl, expectedName)]
        sent.links() == [expectedUrl]

        where:
        seq | scenario       | url                       | nameScenario              | name             || expectedUrl            | expectedName
        1   | 'plain'        | 'https://a.example'       | 'null'                    | null             || 'https://a.example'    | null
        2   | 'plain'        | 'https://a.example'       | 'empty'                   | ''               || 'https://a.example'    | null
        3   | 'plain'        | 'https://a.example'       | 'blank'                   | '   '            || 'https://a.example'    | null
        4   | 'plain'        | 'https://a.example'       | 'only tabs and newlines'  | '\t\r\n'         || 'https://a.example'    | null
        5   | 'padded'       | '  https://a.example  '   | 'padded'                  | '  Jira 12  '    || 'https://a.example'    | 'Jira 12'
        6   | 'http'         | 'http://b.example'        | 'holding a tab'           | 'a\tb'           || 'http://b.example'     | 'a b'
        7   | 'upper case'   | 'HTTPS://C.EXAMPLE'       | 'holding CR LF and a tab' | 'a\r\n\tb'       || 'HTTPS://C.EXAMPLE'    | 'a b'
        8   | 'mixed case'   | 'Http://d.example'        | 'ending in a newline'     | 'Wiki\n'         || 'Http://d.example'     | 'Wiki'
    }

    def "save should skip null items and blank urls and keep the order when webLinks hold them"() {

        given:
        EntryDraft sent = null
        List<WebLink> sentLinks = [null, new WebLink(null, 'no url'), new WebLink('   ', 'blank'),
                                   new WebLink('https://b.example', 'B'), new WebLink('https://a.example', null)]

        when:
        service.save(0, webDraft(sentLinks), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.webLinks() == [new WebLink('https://b.example', 'B'), new WebLink('https://a.example', null)]
        sent.links() == ['https://b.example', 'https://a.example']
    }

    def "save should ignore the plain links list when webLinks are given"() {

        given:
        EntryDraft sent = null
        EntryDraft d = new EntryDraft(null, 'W', null, null, null, null, null, null, null, ['ftp://bad.example'], null,
                                      [new WebLink('https://a.example', 'A')], null)

        when:
        service.save(0, d, 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.links() == ['https://a.example']
        sent.webLinks() == [new WebLink('https://a.example', 'A')]
    }

    def "save should send empty links when webLinks is an empty list"() {

        given:
        EntryDraft sent = null
        EntryDraft d = new EntryDraft(null, 'W', null, null, null, null, null, null, null, ['https://old.example'], null,
                                      [], null)

        when:
        service.save(0, d, 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.webLinks() == []
        sent.links() == []
    }

    def "save should send null webLinks and use the plain links when webLinks is null"() {

        given:
        EntryDraft sent = null

        when:
        service.save(0, new EntryDraft(null, 'W', null, null, null, null, null, null, null, ['https://a.example']), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.webLinks() == null
        sent.links() == ['https://a.example']
    }

    @Unroll
    def "#seq. save should refuse '#message' when a web link url is #scenario"() {

        when:
        service.save(0, webDraft([new WebLink('https://ok.example', null), new WebLink(url, 'Name')]), 'tony')

        then:
        IllegalArgumentException ex = thrown()
        ex.message == message
        0 * repo._

        where:
        seq | scenario                  | url                          || message
        1   | 'javascript'              | 'javascript:alert(1)'        || 'A link cannot be a javascript:, vbscript: or data: address.'
        2   | 'data'                    | 'data:text/html,x'           || 'A link cannot be a javascript:, vbscript: or data: address.'
        3   | 'vbscript'                | 'vbscript:x'                 || 'A link cannot be a javascript:, vbscript: or data: address.'
        4   | 'too long'                | 'https://a.example/' + ('x' * 1000) || 'A link is longer than 1000 characters.'
        5   | 'holding a tab'           | 'https://a.example/\tx'      || 'A link cannot hold a tab or a line break.'
        6   | 'holding a newline'       | 'https://a.example/\nx'      || 'A link cannot hold a tab or a line break.'
        7   | 'holding a CR'            | 'https://a.example/\rx'      || 'A link cannot hold a tab or a line break.'
    }

    @Unroll
    def "save should #outcome when a link name is #scenario"() {

        given:
        String name = getReplicatedString('n', length) + pad
        Exception err = null

        when:
        try { service.save(0, webDraft([new WebLink('https://a.example', name)]), 'tony') }
        catch (IllegalArgumentException ex) { err = ex }

        then:
        (saved ? 1 : 0) * repo.save(*_) >> 1
        saved ? err == null : err.message == 'A link name is longer than 200 characters.'

        where:
        scenario                        | length | pad   || saved | outcome
        '200 characters'                | 200    | ''    || true  | 'save'
        '200 characters plus spaces'    | 200    | '   ' || true  | 'save'
        '201 characters'                | 201    | ''    || false | 'refuse'
    }

    @Unroll
    def "save should #outcome when webLinks hold #count links and #blanks blank ones"() {

        given:
        List<WebLink> links = (1..count).collect { new WebLink('https://a.example/' + it, null) }
        if (blanks > 0) links.addAll((1..blanks).collect { new WebLink('  ', 'x') })
        Exception err = null

        when:
        try { service.save(0, webDraft(links), 'tony') }
        catch (IllegalArgumentException ex) { err = ex }

        then:
        (saved ? 1 : 0) * repo.save(*_) >> 1
        saved ? err == null : err.message == 'An entry can hold up to 50 links.'

        where:
        scenario               | count | blanks || saved | outcome
        'at max'               | 50    | 0      || true  | 'save'
        'at max with blanks'   | 50    | 5      || true  | 'save'
        'over'                 | 51    | 0      || false | 'refuse'
    }

    // ---- save: dated notes (Story 6934) --------------------------------------------------------

    def "save should send null noteItems and keep the plain notes when noteItems is null"() {

        given:
        EntryDraft sent = null

        when:
        service.save(0, new EntryDraft(null, 'W', null, null, null, null, null, ' old notes ', null, null, null), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.noteItems() == null
        sent.notes() == 'old notes'
    }

    def "save should send an empty set when noteItems is an empty list"() {

        given:
        EntryDraft sent = null

        when:
        service.save(0, notesDraft([]), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.noteItems() == []
    }

    @Unroll
    def "#seq. save should send the note as id #expectedId, text '#expectedText' when it is #scenario"() {

        given:
        EntryDraft sent = null
        LocalDate day = getLocalDate('12/01/2026')

        when:
        service.save(0, notesDraft([new NoteDraft(id, day, text)]), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.noteItems() == [new NoteDraft(expectedId, day, expectedText)]

        where:
        seq | scenario              | id   | text                  || expectedId | expectedText
        1   | 'new'                 | null | 'Called Jill'         || null       | 'Called Jill'
        2   | 'id zero'             | 0    | 'Called Jill'         || null       | 'Called Jill'
        3   | 'id negative'         | -4   | 'Called Jill'         || null       | 'Called Jill'
        4   | 'an existing note'    | 7    | 'Called Jill'         || 7          | 'Called Jill'
        5   | 'padded'              | 7    | '  \n Called Jill \t' || 7          | 'Called Jill'
        6   | 'several lines'       | 8    | 'one\ntwo'            || 8          | 'one\ntwo'
    }

    @Unroll
    def "#seq. save should keep a note's label as #expected when it is #scenario (Story 6999)"() {

        given:
        EntryDraft sent = null
        LocalDate day = getLocalDate('12/07/2026')

        when:
        service.save(0, notesDraft([new NoteDraft(null, day, 'Called Jill', null, label)]), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.noteItems() == [new NoteDraft(null, day, 'Called Jill', null, expected)]

        where:
        seq | scenario                          | label            || expected
        1   | 'given'                           | 'Claims call'    || 'Claims call'
        2   | 'padded'                          | '  Claims call ' || 'Claims call'
        3   | 'blank (no label)'                | ''               || ''
        4   | 'left out (keep the saved label)' | null             || null
        5   | 'exactly 200 characters'          | 'x' * 200        || 'x' * 200
    }

    def "save should refuse a note label over 200 characters (Story 6999)"() {

        when:
        service.save(0, notesDraft([new NoteDraft(null, getLocalDate('12/07/2026'), 'n', null, 'x' * 201)]), 'tony')

        then:
        IllegalArgumentException e = thrown()
        e.message == 'A note label is up to 200 characters.'
        0 * repo.save(*_)
    }

    def "save should date a note today when it has no day"() {

        given:
        EntryDraft sent = null
        LocalDate before = LocalDate.now()

        when:
        service.save(0, notesDraft([new NoteDraft(null, null, 'today')]), 'tony')
        LocalDate after = LocalDate.now()

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.noteItems().size() == 1
        sent.noteItems()[0].noteDate() in [before, after]
        sent.noteItems()[0].text() == 'today'
    }

    def "save should drop null notes and notes with null or blank text and keep the order of the rest"() {

        given:
        EntryDraft sent = null
        LocalDate d1 = getLocalDate('12/01/2026')
        LocalDate d2 = getLocalDate('11/30/2026')
        List<NoteDraft> notes = [null, new NoteDraft(1, d1, null), new NoteDraft(2, d1, ''), new NoteDraft(3, d1, ' \n\t '),
                                 new NoteDraft(4, d1, 'second'), new NoteDraft(null, d2, 'first')]

        when:
        service.save(0, notesDraft(notes), 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.noteItems() == [new NoteDraft(4, d1, 'second'), new NoteDraft(null, d2, 'first')]
    }

    def "save should accept a title with noteItems and no workDone"() {

        given:
        EntryDraft sent = null
        EntryDraft d = new EntryDraft(null, null, null, null, null, null, null, null, null, null, 'Claims call', null,
                                      [new NoteDraft(null, getLocalDate('12/01/2026'), 'n')])

        when:
        service.save(0, d, 'tony')

        then:
        1 * repo.save(0, _, 'tony') >> { args -> sent = args[1]; 1 }
        sent.title() == 'Claims call'
        sent.noteItems().size() == 1
    }

    @Unroll
    def "save should #outcome when noteItems hold #count notes and #blanks blank ones"() {

        given:
        LocalDate day = getLocalDate('12/01/2026')
        List<NoteDraft> notes = (1..count).collect { new NoteDraft(null, day, 'n' + it) }
        if (blanks > 0) notes.addAll((1..blanks).collect { new NoteDraft(null, day, '  ') })
        Exception err = null

        when:
        try { service.save(0, notesDraft(notes), 'tony') }
        catch (IllegalArgumentException ex) { err = ex }

        then:
        (saved ? 1 : 0) * repo.save(*_) >> 1
        saved ? err == null : err.message == 'A story can hold up to 500 notes.'

        where:
        scenario               | count | blanks || saved | outcome
        'at max'               | 500   | 0      || true  | 'save'
        'at max with blanks'   | 500   | 10     || true  | 'save'
        'over'                 | 501   | 0      || false | 'refuse'
    }

    def "the eleven-argument EntryDraft should carry no webLinks and no noteItems"() {

        when:
        EntryDraft d = new EntryDraft(null, 'w', null, null, null, null, null, null, null, null, 't')

        then:
        d.webLinks() == null
        d.noteItems() == null
        d.title() == 't'
    }

    // ---- search --------------------------------------------------------------------------------

    def "search should refuse and never reach the repository when To is before From"() {

        given:
        Filter f = new Filter(getLocalDate('11/25/2026'), getLocalDate('11/24/2026'), null, null, null, false, 10)

        when:
        service.search(f)

        then:
        IllegalArgumentException ex = thrown()
        ex.message == 'The To date is before the From date.'
        0 * repo._
    }

    @Unroll
    def "search should pass the dates through when #scenario"() {

        given:
        LocalDate from = getLocalDate(fromText)
        LocalDate to = getLocalDate(toText)
        List<Entry> found = []

        when:
        List<Entry> got = service.search(new Filter(from, to, null, null, null, false, 10))

        then:
        1 * repo.search(new Filter(from, to, null, null, null, false, 10)) >> found
        got.is(found)

        where:
        scenario                 | fromText     | toText
        'both are the same day'  | '11/25/2026' | '11/25/2026'
        'To is after From'       | '11/01/2026' | '11/25/2026'
        'only From is given'     | '11/01/2026' | null
        'only To is given'       | null         | '11/25/2026'
        'neither is given'       | null         | null
    }

    @Unroll
    def "#seq. search should pass top #expected when top is #scenario"() {

        when:
        service.search(new Filter(null, null, null, null, null, false, top))

        then:
        1 * repo.search({ Filter f -> f.top() == expected }) >> []

        where:
        seq | scenario          | top    || expected
        1   | 'zero'            | 0      || 500
        2   | 'negative'        | -1     || 500
        3   | 'one'             | 1      || 1
        4   | 'the default'     | 500    || 500
        5   | 'the ceiling'     | 2000   || 2000
        6   | 'one past it'     | 2001   || 2000
        7   | 'huge'            | 999999 || 2000
    }

    @Unroll
    def "search should pass the text as #expected when it is #scenario"() {

        given:
        String text = repeat == null ? value : getReplicatedString(value, repeat)
        String want = expectedRepeat == null ? expected : getReplicatedString(expected, expectedRepeat)

        when:
        service.search(new Filter(null, null, text, null, null, false, 10))

        then:
        1 * repo.search({ Filter f -> f.text() == want }) >> []

        where:
        scenario          | value       | repeat || expected    | expectedRepeat
        'null'            | null        | null   || null        | null
        'empty'           | ''          | null   || null        | null
        'blank'           | '   '       | null   || null        | null
        'padded'          | '  claims ' | null   || 'claims'    | null
        '200 characters'  | 'q'         | 200    || 'q'         | 200
        '201 characters'  | 'q'         | 201    || 'q'         | 200
    }

    @Unroll
    def "search should pass contact #contact and team #team and the follow-up flag when the ids are #scenario"() {

        when:
        service.search(new Filter(null, null, null, contactId, teamId, true, 10))

        then:
        1 * repo.search(new Filter(null, null, null, contact, team, true, 10)) >> []

        where:
        scenario      | contactId | teamId || contact | team
        'null'        | null      | null   || null    | null
        'zero'        | 0         | 0      || null    | null
        'negative'    | -4        | -1     || null    | null
        'positive'    | 12        | 3      || 12      | 3
    }

    @Unroll
    def "search should pass activity #activity through when it is #scenario"() {

        when:
        service.search(new Filter(null, null, null, null, null, false, 10, activity))

        then:
        1 * repo.search(new Filter(null, null, null, null, null, false, 10, activity)) >> []

        where:
        scenario    | activity
        'on'        | true
        'off'       | false
    }

    def "the seven-argument Filter should mean activity off"() {

        expect:
        !new Filter(null, null, null, null, null, false, 10).activity()
    }

    // ---- searchNotes (Story 6934) --------------------------------------------------------------

    def "searchNotes should refuse and never reach the repository when To is before From"() {

        when:
        service.searchNotes(getLocalDate('12/03/2026'), getLocalDate('12/02/2026'), null, 0)

        then:
        IllegalArgumentException ex = thrown()
        ex.message == 'The To date is before the From date.'
        0 * repo._
    }

    @Unroll
    def "searchNotes should refuse 'Give a day, a span of days or the stories.' when there are no days and the ids are #scenario"() {

        when:
        service.searchNotes(null, null, intsOf(ids), 0)

        then:
        IllegalArgumentException ex = thrown()
        ex.message == 'Give a day, a span of days or the stories.'
        0 * repo._

        where:
        scenario                          | ids
        'null'                            | null
        'empty'                           | ''
        'only null, zero and negatives'   | 'null,0,-3'
    }

    @Unroll
    def "searchNotes should pass the days and answer the repository's notes when #scenario"() {

        given:
        LocalDate from = getLocalDate(fromText)
        LocalDate to = getLocalDate(toText)
        List<Note> found = [new Note(1, 2, from ?: to, 'n', false, 'tony', null, null, null)]

        when:
        List<Note> got = service.searchNotes(from, to, null, 0)

        then:
        1 * repo.searchNotes(from, to, [], 2000) >> found
        got.is(found)

        where:
        scenario                 | fromText     | toText
        'both are the same day'  | '12/03/2026' | '12/03/2026'
        'To is after From'       | '12/01/2026' | '12/07/2026'
        'only From is given'     | '12/01/2026' | null
        'only To is given'       | null         | '12/07/2026'
    }

    @Unroll
    def "searchNotes should pass the ids as #expected when they are #scenario"() {

        when:
        service.searchNotes(null, null, intsOf(ids), 0)

        then:
        1 * repo.searchNotes(null, null, intsOf(expected), 2000) >> []

        where:
        scenario                               | ids                   || expected
        'in the order given'                   | '7,3,12'              || '7,3,12'
        'repeated, keeping the first place'    | '3,7,3,12,7'          || '3,7,12'
        'mixed with null, zero and negatives'  | 'null,5,0,-2,null,6'  || '5,6'
    }

    def "searchNotes should pass empty ids when days are given and ids hold only junk"() {

        given:
        LocalDate day = getLocalDate('12/03/2026')

        when:
        service.searchNotes(day, null, [0, -1, null], 0)

        then:
        1 * repo.searchNotes(day, null, [], 2000) >> []
    }

    @Unroll
    def "searchNotes should #outcome when the ids name #count different stories"() {

        given:
        List<Integer> ids = (1..count).toList() + (1..repeats).toList()
        Exception err = null

        when:
        try { service.searchNotes(null, null, ids, 0) }
        catch (IllegalArgumentException ex) { err = ex }

        then:
        (saved ? 1 : 0) * repo.searchNotes(null, null, { List<Integer> l -> l.size() == Math.min(count, 2000) }, 2000) >> []
        saved ? err == null : err.message == 'Ask for the notes of up to 2000 stories at a time.'

        where:
        scenario                 | count | repeats || saved | outcome
        'at max'                 | 2000  | 1       || true  | 'ask'
        'at max with repeats'    | 2000  | 500     || true  | 'ask'
        'over'                   | 2001  | 1       || false | 'refuse'
    }

    @Unroll
    def "#seq. searchNotes should pass top #expected when top is #scenario"() {

        given:
        LocalDate day = getLocalDate('12/03/2026')

        when:
        service.searchNotes(day, day, null, top)

        then:
        1 * repo.searchNotes(day, day, [], expected) >> []

        where:
        seq | scenario          | top     || expected
        1   | 'zero'            | 0       || 2000
        2   | 'negative'        | -1      || 2000
        3   | 'one'             | 1       || 1
        4   | 'the default'     | 2000    || 2000
        5   | 'the ceiling'     | 5000    || 5000
        6   | 'one past it'     | 5001    || 5000
        7   | 'huge'            | 999999  || 5000
    }

    // ---- get, setFollowUp, delete --------------------------------------------------------------

    @Unroll
    def "#what should answer empty or false and never reach the repository when the id is #scenario"() {

        when:
        Object got = callById(service, what, id)

        then:
        got == expected
        0 * repo._

        where:
        what            | scenario    | id || expected
        'get'           | 'zero'      | 0  || false
        'get'           | 'negative'  | -1 || false
        'setFollowUp'   | 'zero'      | 0  || false
        'setFollowUp'   | 'negative'  | -2 || false
        'delete'        | 'zero'      | 0  || false
        'delete'        | 'negative'  | -3 || false
    }

    def "get should pass through when the id is positive"() {

        given:
        Optional<Entry> found = Optional.empty()

        when:
        Optional<Entry> got = service.get(6)

        then:
        1 * repo.get(6) >> found
        got.is(found)
    }

    def "readerNoteMarkdown should answer the one note when it is on the story, and nothing otherwise (Story 6959)"() {

        given:
        def note = new Note(7, 6, java.time.LocalDate.of(2026, 12, 4), 'Hello **there**', false, 'tony', null, null, null, null, null, 'Hi')
        def e = DailyWorkReaderDocSpec.story(noteItems: [note])
        repo.get(6) >> Optional.of(e)
        repo.get(8) >> Optional.empty()

        expect:
        service.readerNoteMarkdown(6, 7).get().contains('Hello **there**')
        !service.readerNoteMarkdown(6, 99).isPresent()
        !service.readerNoteMarkdown(8, 7).isPresent()
    }

    def "readerMarkdown should answer the whole story, reading a cut item detail whole (Story 6958)"() {

        given:
        def item = DailyWorkReaderDocSpec.item(4, null, 'Item', 'open', 'cut', true)
        repo.get(6) >> Optional.of(DailyWorkReaderDocSpec.story(items: [item]))
        repo.getItem(4) >> Optional.of(DailyWorkReaderDocSpec.item(4, null, 'Item', 'open', 'the whole detail'))

        expect:
        service.readerMarkdown(6).get().contains('    the whole detail')
    }

    @Unroll
    def "setFollowUp should answer #answer when the repository answers #answer"() {

        when:
        boolean got = service.setFollowUp(6, true, 'tony')

        then:
        1 * repo.setFollowUp(6, true, 'tony') >> answer
        got == answer

        where:
        scenario    | answer
        'updated'   | true
        'gone'      | false
    }

    // ---- addNote (Story 6935) ----------------------------------------------------------------------

    def "addNote should trim the text and pass the day and the writer to the repository"() {

        when:
        int got = service.addNote(6, new NoteDraft(null, LocalDate.of(2026, 12, 1), '  Called Jill  '), 'tony')

        then:
        1 * repo.addNote(6, LocalDate.of(2026, 12, 1), 'Called Jill', 'tony', null, null) >> 41
        got == 41
    }

    // Story 7066: a label alone is the note
    def "addNote and updateNote should save the label as the text when the text is blank"() {
        when:
        service.addNote(6, new NoteDraft(null, LocalDate.of(2026, 12, 10), '   ', null, '  Sprint demo  '), 'tony')
        service.updateNote(41, new NoteDraft(41, LocalDate.of(2026, 12, 10), '', null, 'Retro'), 'tony')

        then:
        1 * repo.addNote(6, LocalDate.of(2026, 12, 10), 'Sprint demo', 'tony', null, 'Sprint demo') >> 42
        1 * repo.updateNote(41, LocalDate.of(2026, 12, 10), 'Retro', 'tony', 'Retro') >> true
    }

    def "addNote should keep the text when both text and label are given"() {
        when:
        service.addNote(6, new NoteDraft(null, LocalDate.of(2026, 12, 10), 'Called Jill', null, 'Calls'), 'tony')

        then:
        1 * repo.addNote(6, LocalDate.of(2026, 12, 10), 'Called Jill', 'tony', null, 'Calls') >> 43
    }
    def "addNote should use today when the note has no day"() {

        when:
        service.addNote(6, new NoteDraft(null, null, 'N'), 'tony')

        then:
        1 * repo.addNote(6, LocalDate.now(), 'N', 'tony', null, null) >> 1
    }

    @Unroll
    def "addNote should refuse #scenario and never call the repository"() {

        when:
        service.addNote(id, draft, 'tony')

        then:
        IllegalArgumentException ex = thrown()
        ex.message == message
        0 * repo._

        where:
        scenario            | id | draft                                || message
        'a zero id'         | 0  | new NoteDraft(null, null, 'N')       || 'invalid id'
        'a negative id'     | -3 | new NoteDraft(null, null, 'N')       || 'invalid id'
        'no body'           | 6  | null                                 || 'Write the note, or give it a label.'
        'no text'           | 6  | new NoteDraft(null, null, null)      || 'Write the note, or give it a label.'
        'blank text'        | 6  | new NoteDraft(null, null, '   ')     || 'Write the note, or give it a label.'
    }

    @Unroll
    def "delete should answer #answer when the repository answers #answer"() {

        when: 'Leonardo Story 7101: delete with no user is a soft delete recording no one'
        boolean got = service.delete(6)

        then:
        1 * repo.delete(6, null) >> answer
        got == answer

        where:
        scenario    | answer
        'deleted'   | true
        'gone'      | false
    }

    // ---- Leonardo Story 7101: status, soft delete with a user, restore -------------------------

    def "delete with a user should pass the user to the repository"() {

        when:
        boolean got = service.delete(6, 'tony')

        then:
        1 * repo.delete(6, 'tony') >> true
        got
    }

    @Unroll
    def "delete and restore should answer false and never reach the repository for id #id"() {

        when:
        boolean deleted = service.delete(id, 'tony')
        boolean restored = service.restore(id, 'tony')

        then:
        !deleted
        !restored
        0 * repo.delete(_, _)
        0 * repo.restore(_, _)

        where:
        id << [0, -4]
    }

    @Unroll
    def "restore should answer #answer when the repository answers #answer"() {

        when:
        boolean got = service.restore(6, 'tony')

        then:
        1 * repo.restore(6, 'tony') >> answer
        got == answer

        where:
        answer << [true, false]
    }

    @Unroll
    def "setStatus should pass '#expected' to the repository when given '#given'"() {

        when:
        boolean got = service.setStatus(6, given, 'tony')

        then:
        1 * repo.setStatus(6, expected, 'tony') >> true
        got

        where:
        given           || expected
        'open'          || 'open'
        'inprogress'    || 'inprogress'
        ' Done '        || 'done'
        'CLOSED'        || 'closed'
    }

    @Unroll
    def "setStatus should refuse and never reach the repository when the status is #scenario"() {

        when:
        service.setStatus(6, given, 'tony')

        then:
        IllegalArgumentException ex = thrown()
        ex.message == 'status is open, inprogress, done or closed'
        0 * repo.setStatus(*_)

        where:
        scenario      | given
        'null'        | null
        'blank'       | '   '
        'unknown'     | 'resolved'
        'item only'   | 'blocked'
    }

    def "setStatus should answer false and never reach the repository for id 0"() {

        when:
        boolean got = service.setStatus(0, 'done', 'tony')

        then:
        !got
        0 * repo.setStatus(*_)
    }

    // ---- search: status (Story 6936) -----------------------------------------------------------

    @Unroll
    def "#seq. search should pass status #expected when the status is #scenario"() {

        when:
        service.search(new Filter(null, null, null, null, null, false, 10, false, status))

        then:
        1 * repo.search({ Filter f -> f.status() == expected }) >> []

        where:
        seq | scenario              | status       || expected
        1   | 'null'                | null         || null
        2   | 'empty'               | ''           || null
        3   | 'blank'               | '   '        || null
        4   | 'all'                 | 'all'        || null
        5   | 'ALL'                 | 'ALL'        || null
        6   | 'padded All'          | ' All '      || null
        7   | 'open'                | 'open'       || 'open'
        8   | 'padded Open'         | ' Open '     || 'open'
        9   | 'resolved'            | 'resolved'   || 'resolved'
        10  | 'RESOLVED'            | 'RESOLVED'   || 'resolved'
        11  | 'deleted (7101)'      | 'deleted'    || 'deleted'
        12  | 'padded Deleted'      | ' Deleted '  || 'deleted'
    }

    @Unroll
    def "search should refuse 'status is open, resolved, deleted or all' and never reach the repository when the status is #scenario"() {

        when:
        service.search(new Filter(null, null, null, null, null, false, 10, false, status))

        then:
        IllegalArgumentException ex = thrown()
        ex.message == 'status is open, resolved, deleted or all'
        0 * repo._

        where:
        scenario          | status
        'bogus'           | 'bogus'
        'an item status'  | 'done'
        'nearly open'     | 'opened'
        'two words'       | 'open resolved'
    }

    def "search should keep every other filter when the status is given"() {

        given:
        LocalDate from = getLocalDate('12/01/2026')
        LocalDate to = getLocalDate('12/04/2026')

        when:
        service.search(new Filter(from, to, ' claims ', 12, 3, true, 50, true, 'Open'))

        then:
        1 * repo.search(new Filter(from, to, 'claims', 12, 3, true, 50, true, 'open')) >> []
    }

    def "the eight-argument Filter should carry no status"() {

        expect:
        new Filter(null, null, null, null, null, false, 10, true).status() == null
    }

    // ---- addNote on a checklist item (Story 6936) ----------------------------------------------

    @Unroll
    def "addNote should pass item #expected to the repository when the item id is #scenario"() {

        given:
        LocalDate day = getLocalDate('12/04/2026')

        when:
        service.addNote(6, new NoteDraft(null, day, 'N', itemId), 'tony')

        then:
        1 * repo.addNote(6, day, 'N', 'tony', expected, null) >> 1

        where:
        scenario      | itemId || expected
        'null'        | null   || null
        'zero'        | 0      || null
        'negative'    | -2     || null
        'positive'    | 21     || 21
    }

    def "the three-argument NoteDraft should carry no item"() {

        expect:
        new NoteDraft(null, null, 'N').itemId() == null
    }

    // ---- setResolved (Story 6936) --------------------------------------------------------------

    @Unroll
    def "setResolved should answer false and never reach the repository when the id is #scenario"() {

        when:
        boolean got = service.setResolved(id, true, 'Fixed', 'tony')

        then:
        !got
        0 * repo._

        where:
        scenario    | id
        'zero'      | 0
        'negative'  | -1
    }

    @Unroll
    def "#seq. setResolved should pass resolved #resolved and resolution #expected when the line is #scenario"() {

        when:
        boolean got = service.setResolved(6, resolved, line, 'tony')

        then:
        1 * repo.setResolved(6, resolved, expected, 'tony') >> true
        got

        where:
        seq | scenario                     | resolved | line                || expected
        1   | 'padded'                     | true     | '  Fixed the batch ' || 'Fixed the batch'
        2   | 'null'                       | true     | null                || null
        3   | 'blank'                      | true     | '   '               || null
        4   | 'given but reopening'        | false    | 'Fixed the batch'   || null
        5   | 'null and reopening'         | false    | null                || null
    }

    @Unroll
    def "setResolved should answer #answer when the repository answers #answer"() {

        when:
        boolean got = service.setResolved(6, true, null, 'tony')

        then:
        1 * repo.setResolved(6, true, null, 'tony') >> answer
        got == answer

        where:
        scenario    | answer
        'updated'   | true
        'gone'      | false
    }

    @Unroll
    def "setResolved should #outcome when the line is #scenario"() {

        given:
        String line = getReplicatedString('r', length) + pad
        Exception err = null

        when:
        try { service.setResolved(6, true, line, 'tony') }
        catch (IllegalArgumentException ex) { err = ex }

        then:
        (saved ? 1 : 0) * repo.setResolved(6, true, _, 'tony') >> true
        saved ? err == null : err.message == 'Keep the line to 400 characters.'

        where:
        scenario                      | length | pad   || saved | outcome
        '400 characters'              | 400    | ''    || true  | 'save'
        '400 characters plus spaces'  | 400    | '   ' || true  | 'save'
        '401 characters'              | 401    | ''    || false | 'refuse'
    }

    // ---- listItems (Story 6936) ----------------------------------------------------------------

    @Unroll
    def "listItems should answer an empty list and never reach the repository when the ids are #scenario"() {

        when:
        List<Item> got = service.listItems(intsOf(ids))

        then:
        got == []
        0 * repo._

        where:
        scenario                          | ids
        'null'                            | null
        'empty'                           | ''
        'only null, zero and negatives'   | 'null,0,-3'
    }

    @Unroll
    def "listItems should pass the ids as #expected and answer the repository's items when they are #scenario"() {

        given:
        List<Item> found = [new Item(1, 7, null, 'Call Jill', 'open', null, null, 1, 0, 'tony', null, null, null)]

        when:
        List<Item> got = service.listItems(intsOf(ids))

        then:
        1 * repo.listItems(intsOf(expected)) >> found
        got.is(found)

        where:
        scenario                               | ids                   || expected
        'in the order given'                   | '7,3,12'              || '7,3,12'
        'repeated, keeping the first place'    | '3,7,3,12,7'          || '3,7,12'
        'mixed with null, zero and negatives'  | 'null,5,0,-2,null,6'  || '5,6'
    }

    @Unroll
    def "listItems should #outcome when the ids name #count different stories"() {

        given:
        List<Integer> ids = (1..count).toList() + (1..repeats).toList()
        Exception err = null

        when:
        try { service.listItems(ids) }
        catch (IllegalArgumentException ex) { err = ex }

        then:
        (saved ? 1 : 0) * repo.listItems({ List<Integer> l -> l.size() == Math.min(count, 2000) }) >> []
        saved ? err == null : err.message == 'Ask for the action items of up to 2000 stories at a time.'

        where:
        scenario                 | count | repeats || saved | outcome
        'at max'                 | 2000  | 1       || true  | 'ask'
        'at max with repeats'    | 2000  | 500     || true  | 'ask'
        'over'                   | 2001  | 1       || false | 'refuse'
    }

    // ---- saveItem (Story 6936) -----------------------------------------------------------------

    def "saveItem should trim the title and pass the parent, due day, day and writer when it adds an item"() {

        given:
        LocalDate due = getLocalDate('12/10/2026')
        LocalDate day = getLocalDate('12/04/2026')

        when:
        int got = service.saveItem(6, 0, new ItemDraft(4, '  Call Jill  ', due, day), 'tony')

        then:
        1 * repo.saveItem(0, 6, 4, 'Call Jill', due, day, 'tony') >> 21
        got == 21
    }

    def "saveItem should pass a null parent when it changes an existing item"() {

        given:
        LocalDate due = getLocalDate('12/10/2026')

        when:
        int got = service.saveItem(6, 21, new ItemDraft(4, 'Call Jill', due, null), 'tony')

        then:
        1 * repo.saveItem(21, 6, null, 'Call Jill', due, null, 'tony') >> 21
        got == 21
    }

    @Unroll
    def "saveItem should pass parent #expected for a new item when the parent id is #scenario"() {

        when:
        service.saveItem(6, 0, new ItemDraft(parentId, 'T', null, null), 'tony')

        then:
        1 * repo.saveItem(0, 6, expected, 'T', null, null, 'tony') >> 1

        where:
        scenario      | parentId || expected
        'null'        | null     || null
        'zero'        | 0        || null
        'negative'    | -2       || null
        'positive'    | 4        || 4
    }

    @Unroll
    def "#seq. saveItem should send the title as '#expected' when it is #scenario"() {

        when:
        service.saveItem(6, 0, new ItemDraft(null, title, null, null), 'tony')

        then:
        1 * repo.saveItem(0, 6, null, expected, null, null, 'tony') >> 1

        where:
        seq | scenario                        | title                     || expected
        1   | 'plain'                         | 'Call Jill'               || 'Call Jill'
        2   | 'padded'                        | '  Call Jill \t'          || 'Call Jill'
        3   | 'holding CR LF'                 | 'Call\r\nJill'            || 'Call  Jill'
        4   | 'holding a newline'             | 'Call\nJill'              || 'Call Jill'
        5   | 'holding a CR'                  | 'Call\rJill'              || 'Call Jill'
        6   | 'wrapped in line breaks'        | '\r\nCall Jill\n'         || 'Call Jill'
    }

    @Unroll
    def "saveItem should #outcome when the title is #scenario"() {

        given:
        String title = getReplicatedString('t', length) + pad
        Exception err = null

        when:
        try { service.saveItem(6, 0, new ItemDraft(null, title, null, null), 'tony') }
        catch (IllegalArgumentException ex) { err = ex }

        then:
        (saved ? 1 : 0) * repo.saveItem(*_) >> 1
        saved ? err == null : err.message == 'Keep an item to 300 characters. Put the rest in a note on it.'

        where:
        scenario                          | length | pad     || saved | outcome
        '300 characters'                  | 300    | ''      || true  | 'save'
        '300 characters plus spaces'      | 300    | '   '   || true  | 'save'
        '300 characters plus a newline'   | 300    | '\r\n'  || true  | 'save'
        '301 characters'                  | 301    | ''      || false | 'refuse'
    }

    @Unroll
    def "#seq. saveItem should refuse '#message' and never reach the repository when #scenario"() {

        when:
        service.saveItem(entryId, itemId, draft, 'tony')

        then:
        IllegalArgumentException ex = thrown()
        ex.message == message
        0 * repo._

        where:
        seq | scenario                    | entryId | itemId | draft                                  || message
        1   | 'the story id is zero'      | 0       | 0      | new ItemDraft(null, 'T', null, null)   || 'invalid id'
        2   | 'the story id is negative'  | -1      | 0      | new ItemDraft(null, 'T', null, null)   || 'invalid id'
        3   | 'the item id is negative'   | 6       | -1     | new ItemDraft(null, 'T', null, null)   || 'invalid id'
        4   | 'there is no body'          | 6       | 0      | null                                   || 'Give the item a title.'
        5   | 'the title is null'         | 6       | 0      | new ItemDraft(null, null, null, null)  || 'Give the item a title.'
        6   | 'the title is empty'        | 6       | 0      | new ItemDraft(null, '', null, null)    || 'Give the item a title.'
        7   | 'the title is blank'        | 6       | 21     | new ItemDraft(null, '   ', null, null) || 'Give the item a title.'
        8   | 'the title is line breaks'  | 6       | 0      | new ItemDraft(null, '\r\n', null, null)|| 'Give the item a title.'
    }

    // ---- setItemStatus (Story 6936) ------------------------------------------------------------

    @Unroll
    def "#seq. setItemStatus should pass status #expected and answer the story's id when the status is #scenario"() {

        given:
        LocalDate day = getLocalDate('12/04/2026')

        when:
        int got = service.setItemStatus(21, new ItemStatus(status, day), 'tony')

        then:
        1 * repo.setItemStatus(21, expected, day, 'tony') >> 6
        got == 6

        where:
        seq | scenario        | status       || expected
        1   | 'done'          | 'done'       || 'done'
        2   | 'open'          | 'open'       || 'open'
        3   | 'skipped'       | 'skipped'    || 'skipped'
        4   | 'padded Done'   | ' Done '     || 'done'
        5   | 'OPEN'          | 'OPEN'       || 'open'
        6   | 'Skipped'       | 'Skipped'    || 'skipped'
    }

    def "setItemStatus should pass a null day through when the page sends none"() {

        when:
        service.setItemStatus(21, new ItemStatus('done', null), 'tony')

        then:
        1 * repo.setItemStatus(21, 'done', null, 'tony') >> 6
    }

    @Unroll
    def "#seq. setItemStatus should refuse '#message' and never reach the repository when #scenario"() {

        when:
        service.setItemStatus(itemId, s, 'tony')

        then:
        IllegalArgumentException ex = thrown()
        ex.message == message
        0 * repo._

        where:
        seq | scenario                  | itemId | s                              || message
        1   | 'the item id is zero'     | 0      | new ItemStatus('done', null)   || 'invalid id'
        2   | 'the item id is negative' | -1     | new ItemStatus('done', null)   || 'invalid id'
        3   | 'there is no body'        | 21     | null                           || 'status is open, inprogress, blocked, done or skipped'
        4   | 'the status is null'      | 21     | new ItemStatus(null, null)     || 'status is open, inprogress, blocked, done or skipped'
        5   | 'the status is empty'     | 21     | new ItemStatus('', null)       || 'status is open, inprogress, blocked, done or skipped'
        6   | 'the status is bogus'     | 21     | new ItemStatus('bogus', null)  || 'status is open, inprogress, blocked, done or skipped'
        7   | 'the status is resolved'  | 21     | new ItemStatus('resolved', null) || 'status is open, inprogress, blocked, done or skipped'
    }

    // ---- deleteItem (Story 6936) ---------------------------------------------------------------

    @Unroll
    def "deleteItem should answer false and never reach the repository when the item id is #scenario"() {

        when:
        boolean got = service.deleteItem(id, null, 'tony')

        then:
        !got
        0 * repo._

        where:
        scenario    | id
        'zero'      | 0
        'negative'  | -1
    }

    @Unroll
    def "deleteItem should answer #expected when the repository deletes #deleted rows"() {

        given:
        LocalDate day = getLocalDate('12/04/2026')

        when:
        boolean got = service.deleteItem(21, day, 'tony')

        then:
        1 * repo.deleteItem(21, day, 'tony') >> deleted
        got == expected

        where:
        scenario                  | deleted || expected
        'the item alone'          | 1       || true
        'the item and sub-items'  | 3       || true
        'nothing (already gone)'  | 0       || false
    }

    // ---- arrangeItems (Story 6936) -------------------------------------------------------------

    // ---- Story 6947: the To Do order and the todo sort --------------------------------------------

    def "arrangeTodo should drop junk and repeats, keep the order and pass the writer"() {

        when:
        int got = service.arrangeTodo(new TodoOrder([7, null, 3, 7, 0, -2, 9]), 'tony')

        then:
        1 * repo.arrangeTodo([7, 3, 9], 'tony') >> 3
        got == 3
    }

    @Unroll
    def "arrangeTodo should refuse '#message' and never reach the repository when #scenario"() {

        when:
        service.arrangeTodo(order, 'tony')

        then:
        IllegalArgumentException ex = thrown()
        ex.message == message
        0 * repo._

        where:
        scenario               | order                                  || message
        'there is no body'     | null                                   || 'entryIds is required'
        'the ids are null'     | new TodoOrder(null)                    || 'entryIds is required'
        'the ids are all junk' | new TodoOrder([0, -1, null])           || 'entryIds is required'
        'there are too many'   | new TodoOrder((1..2001).toList())      || 'Arrange up to 2000 stories at a time.'
    }

    @Unroll
    def "search should pass sort #expected to the repository when the sort is #scenario"() {

        when:
        service.search(new Filter(null, null, null, null, null, false, 50, false, null, value))

        then:
        1 * repo.search({ it.sort() == expected }) >> []

        where:
        scenario     | value    || expected
        'todo'       | 'todo'   || 'todo'
        'TODO'       | ' TODO ' || 'todo'
        'anything'   | 'newest' || null
        'null'       | null     || null
    }

    def "arrangeItems should pass the parent, the ids in order and the writer and answer the count"() {

        when:
        int got = service.arrangeItems(6, new ItemOrder(4, [3, 1, 2]), 'tony')

        then:
        1 * repo.arrangeItems(6, 4, [3, 1, 2], 'tony') >> 3
        got == 3
    }

    @Unroll
    def "arrangeItems should pass parent #expected when the parent id is #scenario"() {

        when:
        service.arrangeItems(6, new ItemOrder(parentId, [1]), 'tony')

        then:
        1 * repo.arrangeItems(6, expected, [1], 'tony') >> 1

        where:
        scenario      | parentId || expected
        'null'        | null     || null
        'zero'        | 0        || null
        'negative'    | -2       || null
        'positive'    | 4        || 4
    }

    @Unroll
    def "arrangeItems should #outcome when it is sent #count item ids"() {

        given:
        List<Integer> ids = (1..count).toList()
        Exception err = null

        when:
        try { service.arrangeItems(6, new ItemOrder(null, ids), 'tony') }
        catch (IllegalArgumentException ex) { err = ex }

        then:
        (saved ? 1 : 0) * repo.arrangeItems(6, null, ids, 'tony') >> count
        saved ? err == null : err.message == 'Arrange up to 500 items at a time.'

        where:
        scenario  | count || saved | outcome
        'one'     | 1     || true  | 'arrange'
        'at max'  | 500   || true  | 'arrange'
        'over'    | 501   || false | 'refuse'
    }

    @Unroll
    def "#seq. arrangeItems should refuse '#message' and never reach the repository when #scenario"() {

        when:
        service.arrangeItems(entryId, order, 'tony')

        then:
        IllegalArgumentException ex = thrown()
        ex.message == message
        0 * repo._

        where:
        seq | scenario                    | entryId | order                      || message
        1   | 'the story id is zero'      | 0       | new ItemOrder(null, [1])   || 'invalid id'
        2   | 'the story id is negative'  | -1      | new ItemOrder(null, [1])   || 'invalid id'
        3   | 'there is no body'          | 6       | null                       || 'itemIds is required'
        4   | 'the ids are null'          | 6       | new ItemOrder(null, null)  || 'itemIds is required'
        5   | 'the ids are empty'         | 6       | new ItemOrder(4, [])       || 'itemIds is required'
    }

    // ---- helpers -------------------------------------------------------------------------------

    /** Story 6934: a draft with only workDone and the given web links. */
    private static EntryDraft webDraft(List<WebLink> links) {
        new EntryDraft(null, 'W', null, null, null, null, null, null, null, null, null, links, null)
    }

    /** Story 6934: a draft with only workDone and the given dated notes. */
    private static EntryDraft notesDraft(List<NoteDraft> notes) {
        new EntryDraft(null, 'W', null, null, null, null, null, null, null, null, null, null, notes)
    }

    /** "3,null,7" -> [3, null, 7]; "" -> []; null -> null. */
    private static List<Integer> intsOf(String csv) {
        if (csv == null) return null
        if (csv.isEmpty()) return []
        csv.split(',').collect { String s -> s == 'null' ? null : Integer.valueOf(s) }
    }

    /** "a|b|null" -> ['a', 'b', null] (each item may hold newlines); "" -> []; null -> null. */
    private static List<String> linesOf(String items) {
        if (items == null) return null
        if (items.isEmpty()) return []
        items.split('\\|', -1).collect { String s -> s == 'null' ? null : s }
    }

    private static Object callAdd(DailyWorkService s, String what, String name) {
        switch (what) {
            case 'addTeam': return s.addTeam(name)
            case 'addContact': return s.addContact(name, null)
            case 'addKind': return s.addKind(name)
            default: throw new IllegalArgumentException(what)
        }
    }

    private static Object callById(DailyWorkService s, String what, int id) {
        switch (what) {
            case 'get': return s.get(id).isPresent()
            case 'setFollowUp': return s.setFollowUp(id, true, 'tony')
            case 'delete': return s.delete(id)
            default: throw new IllegalArgumentException(what)
        }
    }

    // ---- Story 6949: change or delete one note ----------------------------------------------------

    def "updateNote should trim the text and pass the day to the repository"() {

        when:
        def changed = service.updateNote(41, new NoteDraft(null, LocalDate.of(2026, 12, 3), '  Called Jill  '), 'tony')

        then:
        1 * repo.updateNote(41, LocalDate.of(2026, 12, 3), 'Called Jill', 'tony', null) >> true
        changed
    }

    @Unroll
    def "updateNote should refuse '#message' and never reach the repository when #scenario"() {

        when:
        service.updateNote(id, draft, 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message == message
        0 * repo._

        where:
        scenario              | id | draft                                                      || message
        'the id is zero'      | 0  | new NoteDraft(null, LocalDate.of(2026, 12, 3), 'N')        || 'invalid id'
        'there is no body'    | 41 | null                                                       || 'Write the note, or give it a label.'
        'the text is blank'   | 41 | new NoteDraft(null, LocalDate.of(2026, 12, 3), '   ')      || 'Write the note, or give it a label.'
        'there is no day'     | 41 | new NoteDraft(null, null, 'N')                             || 'A note needs its day.'
    }

    def "deleteNote should pass the id to the repository and refuse a bad id"() {

        when:
        def gone = service.deleteNote(41, 'tony')

        then:
        1 * repo.deleteNote(41, 'tony') >> true
        gone

        when:
        service.deleteNote(0, 'tony')

        then:
        thrown(IllegalArgumentException)
        0 * repo._
    }

    // ---- Story 6949: a note's label ----------------------------------------------------------------

    @Unroll
    def "a note's label should reach the repository as #expected when it is #scenario"() {

        when:
        service.addNote(6, new NoteDraft(null, LocalDate.of(2026, 12, 4), 'N', null, raw), 'tony')
        service.updateNote(41, new NoteDraft(null, LocalDate.of(2026, 12, 4), 'N', null, raw), 'tony')

        then:
        1 * repo.addNote(6, LocalDate.of(2026, 12, 4), 'N', 'tony', null, expected) >> 1
        1 * repo.updateNote(41, LocalDate.of(2026, 12, 4), 'N', 'tony', expected) >> true

        where:
        scenario           | raw            || expected
        'given'            | 'Call notes'   || 'Call notes'
        'padded'           | '  Call  '     || 'Call'
        'blank'            | '   '          || null
        'missing'          | null           || null
    }

    def "a note's label longer than 200 characters should be refused before the repository"() {

        when:
        service.updateNote(41, new NoteDraft(null, LocalDate.of(2026, 12, 4), 'N', null, 'x' * 201), 'tony')

        then:
        def ex = thrown(IllegalArgumentException)
        ex.message == 'A note label is up to 200 characters.'
        0 * repo._
    }

    // ---- Story 6949: the add-at-top arrow ---------------------------------------------------------

    def "saveItem should add a new item at the top when the draft says atTop"() {

        when:
        def id = service.saveItem(6, 0, new ItemDraft(20, ' Call Jill ', null, null, null, null, null, true), 'tony')

        then:
        1 * repo.addItemAtTop(6, 20, 'Call Jill', null, null, 'tony', null, null, null) >> 31
        0 * repo.saveItem(*_)
        id == 31
    }

    def "saveItem should ignore atTop on an edit"() {

        when:
        service.saveItem(6, 21, new ItemDraft(null, 'Call Jill', null, null, null, null, null, true), 'tony')

        then:
        0 * repo.addItemAtTop(*_)
        1 * repo.saveItem(21, 6, null, 'Call Jill', null, null, 'tony') >> 21
    }
}
