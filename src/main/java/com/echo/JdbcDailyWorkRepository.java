package com.echo;

import com.echo.DailyWorkModels.Contact;
import com.echo.DailyWorkModels.Entry;
import com.echo.DailyWorkModels.EntryContact;
import com.echo.DailyWorkModels.EntryDraft;
import com.echo.DailyWorkModels.Filter;
import com.echo.DailyWorkModels.Item;
import com.echo.DailyWorkModels.Kind;
import com.echo.DailyWorkModels.Note;
import com.echo.DailyWorkModels.NoteDraft;
import com.echo.DailyWorkModels.Team;
import com.echo.DailyWorkModels.WebLink;

import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

/**
 * Story 6852 (Daily Work): {@link DailyWorkRepository} over the stored procedures.
 * Contacts and links come back folded into one column each by vw_DailyWorkEntry
 * ("id:name" / URL items separated by a tab) and are unfolded here.
 */
@Repository
public class JdbcDailyWorkRepository implements DailyWorkRepository {

    static final String SEPARATOR = "\t";

    private final JdbcTemplate jdbc;

    public JdbcDailyWorkRepository(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    // ---- lookups ---------------------------------------------------------------------------

    @Override
    public List<Team> listTeams() {
        List<Team> out = new ArrayList<>();
        for (Map<String, Object> r : jdbc.queryForList("EXEC dbo.stp_Team_List"))
            out.add(new Team(intVal(r.get("TeamID")), str(r.get("TeamName"))));
        return out;
    }

    @Override
    public Team saveTeam(String name) {
        try {
            Map<String, Object> r = jdbc.queryForMap("EXEC dbo.stp_Team_Save @prmTeamName=?", name);
            return new Team(intVal(r.get("TeamID")), str(r.get("TeamName")));
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public List<Contact> listContacts() {
        List<Contact> out = new ArrayList<>();
        for (Map<String, Object> r : jdbc.queryForList("EXEC dbo.stp_Contact_List")) out.add(contactOf(r));
        return out;
    }

    @Override
    public Contact saveContact(String name, Integer teamId) {
        try {
            return contactOf(jdbc.queryForMap("EXEC dbo.stp_Contact_Save @prmContactName=?, @prmTeamID=?", name, teamId));
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public List<Kind> listKinds() {
        List<Kind> out = new ArrayList<>();
        for (Map<String, Object> r : jdbc.queryForList("EXEC dbo.stp_DailyWorkKind_List"))
            out.add(new Kind(intVal(r.get("DailyWorkKindID")), str(r.get("KindName"))));
        return out;
    }

    @Override
    public Kind saveKind(String name) {
        try {
            Map<String, Object> r = jdbc.queryForMap("EXEC dbo.stp_DailyWorkKind_Save @prmKindName=?", name);
            return new Kind(intVal(r.get("DailyWorkKindID")), str(r.get("KindName")));
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    // ---- entries ---------------------------------------------------------------------------

    @Override
    public List<Entry> search(Filter f) {
        List<Map<String, Object>> rows = jdbc.queryForList(
            "EXEC dbo.stp_DailyWorkEntry_Search @prmFromDate=?, @prmToDate=?, @prmText=?, @prmContactID=?,"
                + " @prmTeamID=?, @prmFollowUpOnly=?, @prmTop=?, @prmActivity=?, @prmStatus=?, @prmSort=?",
            f.fromDate() == null ? null : Date.valueOf(f.fromDate()),
            f.toDate() == null ? null : Date.valueOf(f.toDate()),
            f.text(), f.contactId(), f.teamId(), f.followUpOnly(), f.top(), f.activity(), f.status(), f.sort());
        List<Entry> out = new ArrayList<>(rows.size());
        for (Map<String, Object> r : rows) out.add(entryOf(r));
        return out;
    }

    @Override
    public Optional<Entry> get(int id) {
        List<Map<String, Object>> rows = jdbc.queryForList(
            "EXEC dbo.stp_DailyWorkEntry_Get @prmDailyWorkEntryID=?", id);
        if (rows.isEmpty()) return Optional.empty();
        Entry e = entryOf(rows.get(0));
        // Story 6934: a single read carries the story's dated notes, full text, oldest first.
        List<Note> notes = new ArrayList<>();
        for (Map<String, Object> r : jdbc.queryForList("EXEC dbo.stp_DailyWorkNote_List @prmDailyWorkEntryID=?", id))
            notes.add(noteOf(r));
        return Optional.of(new Entry(e.id(), e.workDate(), e.workDone(), e.storyRef(), e.teamId(), e.teamName(),
            e.kindId(), e.kindName(), e.minutesSpent(), e.followUp(), e.notes(), e.notesPreview(), e.notesCut(),
            e.contacts(), e.links(), e.createdBy(), e.createdDate(), e.modifiedBy(), e.modifiedDate(), e.title(),
            e.webLinks(), notes, e.noteCount(), e.lastActivity(), e.resolvedDate(), e.resolution(), e.itemCount(),
            e.itemOpenCount(), listItems(List.of(id)), e.todoRank(),   // Story 6936: and its checklist
            e.assigneeId(), e.assigneeName(),   // Story 7094
            e.status(), e.deletedOn()));   // Leonardo Story 7101
    }

    @Override
    public List<Note> searchNotes(LocalDate from, LocalDate to, List<Integer> entryIds, int top) {
        String ids = entryIds == null || entryIds.isEmpty() ? null
            : entryIds.stream().map(String::valueOf).collect(Collectors.joining(","));
        List<Note> out = new ArrayList<>();
        for (Map<String, Object> r : jdbc.queryForList(
                "EXEC dbo.stp_DailyWorkNote_Search @prmFromDate=?, @prmToDate=?, @prmEntryIDs=?, @prmTop=?",
                from == null ? null : Date.valueOf(from), to == null ? null : Date.valueOf(to), ids, top))
            out.add(noteOf(r));
        return out;
    }

    @Override
    public int save(int id, EntryDraft d, String user) {
        String contactIds = d.contactIds() == null ? null
            : d.contactIds().stream().filter(x -> x != null).map(String::valueOf).collect(Collectors.joining(","));
        // Story 6934: a named link goes as the URL, a TAB and its name.
        String links = d.webLinks() != null
            ? d.webLinks().stream().map(w -> w.name() == null ? w.url() : w.url() + "\t" + w.name()).collect(Collectors.joining("\n"))
            : (d.links() == null ? null : String.join("\n", d.links()));
        try {
            Map<String, Object> r = jdbc.queryForMap(
                "EXEC dbo.stp_DailyWorkEntry_Save @prmDailyWorkEntryID=?, @prmWorkDate=?, @prmWorkDone=?,"
                    + " @prmStoryRef=?, @prmTeamID=?, @prmDailyWorkKindID=?, @prmMinutesSpent=?, @prmIsFollowUp=?,"
                    + " @prmNotes=?, @prmContactIDs=?, @prmLinks=?, @prmUser=?, @prmTitle=?, @prmNoteItems=?,"
                    + " @prmAssigneeContactID=?",
                id, d.workDate() == null ? null : Timestamp.valueOf(d.workDate()), d.workDone(), d.storyRef(),
                d.teamId(), d.kindId(), d.minutesSpent(), d.isFollowUp(), d.notes(), contactIds, links, user, d.title(),
                notesXml(d.noteItems()),
                d.assigneeId() == null ? -1 : d.assigneeId());   // Story 7094: -1 = leave the assignee as it is
            return intVal(r.get("DailyWorkEntryID"));
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public boolean setFollowUp(int id, boolean followUp, String user) {
        Map<String, Object> r = jdbc.queryForMap(
            "EXEC dbo.stp_DailyWorkEntry_SetFollowUp @prmDailyWorkEntryID=?, @prmIsFollowUp=?, @prmUser=?",
            id, followUp, user);
        return intVal(r.get("Updated")) > 0;
    }

    @Override
    public int addLink(int entryId, String url, String name, String user) {   // Story 6954
        try {
            Map<String, Object> r = jdbc.queryForMap("EXEC dbo.stp_DailyWorkEntryLink_Add @prmDailyWorkEntryID=?, @prmLinkUrl=?, @prmLinkName=?, @prmUser=?",
                entryId, url, name, user);
            return intVal(r.get("DailyWorkEntryLinkID"));
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public boolean updateLink(int entryId, String oldUrl, String url, String name, String user) {   // Story 7090
        try {
            Map<String, Object> r = jdbc.queryForMap(
                "EXEC dbo.stp_DailyWorkEntryLink_Save @prmDailyWorkEntryID=?, @prmOldLinkUrl=?, @prmLinkUrl=?, @prmLinkName=?, @prmUser=?",
                entryId, oldUrl, url, name, user);
            return intVal(r.get("Changed")) > 0;
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public boolean deleteLink(int entryId, String url, String user) {   // Story 7090
        try {
            Map<String, Object> r = jdbc.queryForMap(
                "EXEC dbo.stp_DailyWorkEntryLink_Delete @prmDailyWorkEntryID=?, @prmLinkUrl=?, @prmUser=?", entryId, url, user);
            return intVal(r.get("Deleted")) > 0;
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    // ---- Leonardo Story 7099: stories linked to stories -----------------------------------------

    @Override
    public List<DailyWorkModels.RelatedStory> listRelated(int entryId) {
        List<DailyWorkModels.RelatedStory> out = new ArrayList<>();
        for (Map<String, Object> r : jdbc.queryForList("EXEC dbo.stp_DailyWorkEntryRelation_List @prmDailyWorkEntryID=?", entryId))
            out.add(new DailyWorkModels.RelatedStory(intVal(r.get("DailyWorkEntryRelationID")), intVal(r.get("StoryID")),
                strOrNull(r.get("Title")), strOrNull(r.get("WorkDonePreview")), ts(r.get("WorkDate")), ts(r.get("ResolvedDate")),
                intVal(r.get("ItemCount")), intVal(r.get("ItemOpenCount")), strOrNull(r.get("LinkedBy")), ts(r.get("LinkedDate"))));
        return out;
    }

    @Override
    public int addRelated(int entryId, List<Integer> storyIds, String user) {
        String ids = storyIds.stream().map(String::valueOf).collect(Collectors.joining(","));
        try {
            Map<String, Object> r = jdbc.queryForMap(
                "EXEC dbo.stp_DailyWorkEntryRelation_Add @prmDailyWorkEntryID=?, @prmRelatedIDs=?, @prmUser=?", entryId, ids, user);
            return intVal(r.get("Added"));
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public boolean deleteRelated(int entryId, int relationId) {
        try {
            Map<String, Object> r = jdbc.queryForMap(
                "EXEC dbo.stp_DailyWorkEntryRelation_Delete @prmDailyWorkEntryRelationID=?, @prmDailyWorkEntryID=?", relationId, entryId);
            return intVal(r.get("Deleted")) > 0;
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public int addNote(int entryId, LocalDate noteDate, String text, String user, Integer itemId, String label) {   // Story 6935 / 6936 / 6949
        try {
            Map<String, Object> r = jdbc.queryForMap(
                "EXEC dbo.stp_DailyWorkNote_Add @prmDailyWorkEntryID=?, @prmNoteDate=?, @prmNoteText=?, @prmUser=?,"
                    + " @prmDailyWorkItemID=?, @prmNoteLabel=?",
                entryId, java.sql.Date.valueOf(noteDate), text, user, itemId, label);
            return intVal(r.get("DailyWorkNoteID"));
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public boolean updateNote(int noteId, LocalDate noteDate, String text, String user, String label) {   // Story 6949
        try {
            Map<String, Object> r = jdbc.queryForMap(
                "EXEC dbo.stp_DailyWorkNote_Save @prmDailyWorkNoteID=?, @prmNoteDate=?, @prmNoteText=?, @prmUser=?, @prmNoteLabel=?",
                noteId, java.sql.Date.valueOf(noteDate), text, user, label);
            return intVal(r.get("Changed")) > 0;
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public boolean deleteNote(int noteId, String user) {   // Story 6949
        try {
            Map<String, Object> r = jdbc.queryForMap(
                "EXEC dbo.stp_DailyWorkNote_Delete @prmDailyWorkNoteID=?, @prmUser=?", noteId, user);
            return intVal(r.get("Deleted")) > 0;
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    // ---- Story 6936: resolve, and the checklist ------------------------------------------------

    @Override
    public boolean setResolved(int id, boolean resolved, String resolution, String user) {
        try {
            Map<String, Object> r = jdbc.queryForMap(
                "EXEC dbo.stp_DailyWorkEntry_SetResolved @prmDailyWorkEntryID=?, @prmResolved=?, @prmResolution=?, @prmUser=?",
                id, resolved, resolution, user);
            return intVal(r.get("Updated")) > 0;
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public List<Item> listItems(List<Integer> entryIds) {
        List<Item> out = new ArrayList<>();
        if (entryIds == null || entryIds.isEmpty()) return out;
        String ids = entryIds.stream().filter(x -> x != null).map(String::valueOf).collect(Collectors.joining(","));
        for (Map<String, Object> r : jdbc.queryForList("EXEC dbo.stp_DailyWorkItem_List @prmEntryIDs=?", ids))
            out.add(itemOf(r));
        return out;
    }

    @Override
    public int saveItem(int id, int entryId, Integer parentId, String title, LocalDate dueDate, LocalDate day, String user) {
        return saveItem(id, entryId, parentId, title, dueDate, day, user, null, null, null);
    }

    @Override
    public int saveItem(int id, int entryId, Integer parentId, String title, LocalDate dueDate, LocalDate day, String user,
                        String detail, Integer priority, Integer assigneeId) {   // Story 6949
        try {
            Map<String, Object> r = jdbc.queryForMap(
                "EXEC dbo.stp_DailyWorkItem_Save @prmItemID=?, @prmEntryID=?, @prmParentItemID=?, @prmTitle=?,"
                    + " @prmDueDate=?, @prmDay=?, @prmUser=?, @prmDetail=?, @prmPriority=?, @prmAssigneeContactID=?",
                id, entryId, parentId, title, dueDate == null ? null : Date.valueOf(dueDate),
                day == null ? null : Date.valueOf(day), user, detail, priority, assigneeId);
            return intVal(r.get("DailyWorkItemID"));
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public int addItemAtTop(int entryId, Integer parentId, String title, LocalDate dueDate, LocalDate day, String user,
                            String detail, Integer priority, Integer assigneeId) {   // Story 6949
        try {
            Map<String, Object> r = jdbc.queryForMap(
                "EXEC dbo.stp_DailyWorkItem_Save @prmItemID=0, @prmEntryID=?, @prmParentItemID=?, @prmTitle=?,"
                    + " @prmDueDate=?, @prmDay=?, @prmUser=?, @prmDetail=?, @prmPriority=?, @prmAssigneeContactID=?, @prmAtTop=1",
                entryId, parentId, title, dueDate == null ? null : Date.valueOf(dueDate),
                day == null ? null : Date.valueOf(day), user, detail, priority, assigneeId);
            return intVal(r.get("DailyWorkItemID"));
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public int setItemStatus(int id, String status, LocalDate day, String user) {
        return setItemStatus(id, status, day, user, true);
    }

    @Override
    public java.util.Optional<Item> getItem(int id) {   // Story 6949
        List<Map<String, Object>> rows = jdbc.queryForList("EXEC dbo.stp_DailyWorkItem_Get @prmItemID=?", id);
        return rows.isEmpty() ? java.util.Optional.empty() : java.util.Optional.of(itemOf(rows.get(0)));
    }

    @Override
    public boolean setItemCheck(int id, String check, String result, String user) {   // Story 6949
        try {
            Map<String, Object> r = jdbc.queryForMap(
                "EXEC dbo.stp_DailyWorkItem_SetCheck @prmItemID=?, @prmCheck=?, @prmResult=?, @prmUser=?", id, check, result, user);
            return intVal(r.get("Updated")) > 0;
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public int setItemCompletedDate(int id, LocalDate day, String user) {   // Story 6954
        try {
            Map<String, Object> r = jdbc.queryForMap("EXEC dbo.stp_DailyWorkItem_SetCompletedDate @prmItemID=?, @prmDay=?, @prmUser=?",
                id, day == null ? null : Date.valueOf(day), user);
            return intVal(r.get("EntryID"));
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public int setItemStatus(int id, String status, LocalDate day, String user, boolean withSubItems) {   // Story 6949
        try {
            Map<String, Object> r = jdbc.queryForMap(
                "EXEC dbo.stp_DailyWorkItem_SetStatus @prmItemID=?, @prmStatusCode=?, @prmDay=?, @prmUser=?, @prmWithSubItems=?",
                id, status, day == null ? null : Date.valueOf(day), user, withSubItems);
            return intVal(r.get("EntryID"));
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public int deleteItem(int id, LocalDate day, String user) {
        try {
            Map<String, Object> r = jdbc.queryForMap(
                "EXEC dbo.stp_DailyWorkItem_Delete @prmItemID=?, @prmDay=?, @prmUser=?",
                id, day == null ? null : Date.valueOf(day), user);
            return intVal(r.get("Deleted"));
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public int arrangeTodo(List<Integer> entryIds, String user) {   // Story 6947
        String ids = entryIds == null ? "" : entryIds.stream().filter(x -> x != null).map(String::valueOf).collect(Collectors.joining(","));
        try {
            Map<String, Object> r = jdbc.queryForMap(
                "EXEC dbo.stp_DailyWorkEntry_ArrangeTodo @prmEntryIDs=?, @prmUser=?", ids, user);
            return intVal(r.get("Arranged"));
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public int arrangeItems(int entryId, Integer parentId, List<Integer> itemIds, String user) {
        String ids = itemIds == null ? "" : itemIds.stream().filter(x -> x != null).map(String::valueOf).collect(Collectors.joining(","));
        try {
            Map<String, Object> r = jdbc.queryForMap(
                "EXEC dbo.stp_DailyWorkItem_Arrange @prmEntryID=?, @prmParentItemID=?, @prmItemIDs=?, @prmUser=?",
                entryId, parentId, ids, user);
            return intVal(r.get("Arranged"));
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public boolean delete(int id, String user) {   // Leonardo Story 7101: soft
        Map<String, Object> r = jdbc.queryForMap("EXEC dbo.stp_DailyWorkEntry_Delete @prmDailyWorkEntryID=?, @prmUser=?", id, user);
        return intVal(r.get("Deleted")) > 0;
    }

    @Override
    public boolean restore(int id, String user) {   // Leonardo Story 7101
        Map<String, Object> r = jdbc.queryForMap("EXEC dbo.stp_DailyWorkEntry_Restore @prmDailyWorkEntryID=?, @prmUser=?", id, user);
        return intVal(r.get("Restored")) > 0;
    }

    @Override
    public boolean setStatus(int id, String status, String user) {   // Leonardo Story 7101
        try {
            Map<String, Object> r = jdbc.queryForMap(
                "EXEC dbo.stp_DailyWorkEntry_SetStatus @prmDailyWorkEntryID=?, @prmStatus=?, @prmUser=?", id, status, user);
            return intVal(r.get("Updated")) > 0;
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    // ---- rows ------------------------------------------------------------------------------

    private static Contact contactOf(Map<String, Object> r) {
        return new Contact(intVal(r.get("ContactID")), str(r.get("ContactName")),
            intOrNull(r.get("TeamID")), strOrNull(r.get("TeamName")));
    }

    static Entry entryOf(Map<String, Object> r) {
        return new Entry(
            intVal(r.get("DailyWorkEntryID")), ts(r.get("WorkDate")), str(r.get("WorkDone")),
            strOrNull(r.get("StoryRef")), intOrNull(r.get("TeamID")), strOrNull(r.get("TeamName")),
            intOrNull(r.get("DailyWorkKindID")), strOrNull(r.get("KindName")), intOrNull(r.get("MinutesSpent")),
            bool(r.get("IsFollowUp")), strOrNull(r.get("Notes")), strOrNull(r.get("NotesPreview")),
            bool(r.get("NotesCut")), contactsOf(strOrNull(r.get("ContactList"))), linksOf(strOrNull(r.get("LinkList"))),
            strOrNull(r.get("CreatedBy")), ts(r.get("CreatedDate")), strOrNull(r.get("ModifiedBy")),
            ts(r.get("ModifiedDate")), strOrNull(r.get("Title")),   // Story 6933
            webLinksOf(strOrNull(r.get("LinkList")), strOrNull(r.get("LinkNameList"))),   // Story 6934
            null, intVal(r.get("NoteCount")),
            ts(r.get("LastActivity")) != null ? ts(r.get("LastActivity")) : ts(r.get("WorkDate")),
            ts(r.get("ResolvedDate")), strOrNull(r.get("Resolution")),   // Story 6936
            intVal(r.get("ItemCount")), intVal(r.get("ItemOpenCount")), null,
            intOrNull(r.get("TodoRank")),   // Story 6947
            intOrNull(r.get("AssigneeContactID")), strOrNull(r.get("AssigneeName")),   // Story 7094
            statusOf(r), ts(r.get("DeletedOn")));   // Leonardo Story 7101
    }

    /** Leonardo Story 7101: the story's status; a row from before 7101 reads closed when resolved, else open. */
    static String statusOf(Map<String, Object> r) {
        String s = strOrNull(r.get("StatusCode"));
        if (s != null && !s.isBlank()) return s.trim();
        return r.get("ResolvedDate") != null ? "closed" : "open";
    }

    /** "12:Jill\t7:Ron" -> [(12, Jill), (7, Ron)]. A malformed item is skipped. */
    static List<EntryContact> contactsOf(String folded) {
        List<EntryContact> out = new ArrayList<>();
        if (folded == null || folded.isEmpty()) return out;
        for (String item : folded.split(SEPARATOR)) {
            int colon = item.indexOf(':');
            if (colon <= 0) continue;
            try {
                out.add(new EntryContact(Integer.parseInt(item.substring(0, colon).trim()), item.substring(colon + 1)));
            } catch (NumberFormatException ignored) { /* skipped */ }
        }
        return out;
    }

    /** Story 6934: a note row (stp_DailyWorkNote_List / _Search). */
    static Note noteOf(Map<String, Object> r) {
        return new Note(intVal(r.get("DailyWorkNoteID")), intVal(r.get("DailyWorkEntryID")), day(r.get("NoteDate")),
            str(r.get("NoteText")), bool(r.get("NoteCut")), strOrNull(r.get("CreatedBy")), ts(r.get("CreatedDate")),
            strOrNull(r.get("ModifiedBy")), ts(r.get("ModifiedDate")),
            intOrNull(r.get("DailyWorkItemID")), strOrNull(r.get("ItemTitle")),   // Story 6936
            strOrNull(r.get("NoteLabel")));                                        // Story 6949
    }

    /** Story 6936: a checklist item row (stp_DailyWorkItem_List). */
    static Item itemOf(Map<String, Object> r) {
        return new Item(intVal(r.get("DailyWorkItemID")), intVal(r.get("DailyWorkEntryID")), intOrNull(r.get("ParentItemID")),
            str(r.get("ItemTitle")), str(r.get("StatusCode")), day(r.get("DueDate")), ts(r.get("CompletedDate")),
            intVal(r.get("SortOrder")), intVal(r.get("NoteCount")), strOrNull(r.get("CreatedBy")), ts(r.get("CreatedDate")),
            strOrNull(r.get("ModifiedBy")), ts(r.get("ModifiedDate")),
            strOrNull(r.get("DetailPreview")), bool(r.get("DetailCut")),                          // Story 6949
            r.get("Priority") == null ? 3 : intVal(r.get("Priority")), intOrNull(r.get("AssigneeContactID")),
            strOrNull(r.get("AssigneeName")), strOrNull(r.get("ReviewedCode")), strOrNull(r.get("QaCode")),
            strOrNull(r.get("AutomatedCode")));
    }

    /**
     * Story 6934: the URLs ("url1\turl2") and their names ("name1\t", aligned; an empty name is
     * empty) -> [(url1, name1), (url2, null)]. With no names column every name is null.
     */
    static List<WebLink> webLinksOf(String urls, String names) {
        List<WebLink> out = new ArrayList<>();
        if (urls == null || urls.isEmpty()) return out;
        String[] u = urls.split(SEPARATOR, -1);
        String[] n = names == null ? new String[0] : names.split(SEPARATOR, -1);
        for (int i = 0; i < u.length; i++) {
            if (u[i].isBlank()) continue;
            String name = i < n.length && !n[i].isBlank() ? n[i] : null;
            out.add(new WebLink(u[i], name));
        }
        return out;
    }

    private static final DateTimeFormatter YMD = DateTimeFormatter.ofPattern("yyyyMMdd");

    /**
     * Story 6934: the notes as the save proc reads them, or null (leave the notes alone):
     * &lt;notes&gt;&lt;n id="7" d="20261203"&gt;text&lt;/n&gt;&lt;/notes&gt;. Characters XML cannot hold are dropped.
     */
    static String notesXml(List<NoteDraft> notes) {
        if (notes == null) return null;
        StringBuilder sb = new StringBuilder("<notes>");
        for (NoteDraft n : notes) {
            if (n == null || n.text() == null) continue;
            sb.append("<n");
            if (n.id() != null && n.id() > 0) sb.append(" id=\"").append(n.id()).append('"');
            if (n.label() != null) sb.append(" l=\"").append(xmlText(n.label().strip()).replace("\"", "&quot;")).append('"');   // Story 6949
            sb.append(" d=\"").append(n.noteDate() == null ? "" : n.noteDate().format(YMD)).append("\">");
            sb.append(xmlText(n.text())).append("</n>");
        }
        return sb.append("</notes>").toString();
    }

    static String xmlText(String s) {
        StringBuilder sb = new StringBuilder(s.length() + 16);
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '&' -> sb.append("&amp;");
                case '<' -> sb.append("&lt;");
                case '>' -> sb.append("&gt;");
                case '\r' -> sb.append("&#13;");
                default -> {
                    if (c == '\t' || c == '\n' || (c >= 0x20 && c != 0xFFFE && c != 0xFFFF)) sb.append(c);
                }
            }
        }
        return sb.toString();
    }

    /** "url1\turl2" -> [url1, url2]. */
    static List<String> linksOf(String folded) {
        List<String> out = new ArrayList<>();
        if (folded == null || folded.isEmpty()) return out;
        for (String item : folded.split(SEPARATOR)) if (!item.isBlank()) out.add(item);
        return out;
    }

    private static int intVal(Object o) { return o instanceof Number n ? n.intValue() : 0; }
    private static Integer intOrNull(Object o) { return o instanceof Number n ? n.intValue() : null; }
    private static String str(Object o) { return o == null ? "" : o.toString(); }
    private static String strOrNull(Object o) { return o == null ? null : o.toString(); }
    private static boolean bool(Object o) {
        if (o instanceof Boolean b) return b;
        return o instanceof Number n && n.intValue() != 0;
    }
    private static LocalDate day(Object o) {
        if (o instanceof Date d) return d.toLocalDate();
        if (o instanceof LocalDate l) return l;
        if (o instanceof Timestamp t) return t.toLocalDateTime().toLocalDate();
        return null;
    }
    private static LocalDateTime ts(Object o) {
        if (o instanceof Timestamp t) return t.toLocalDateTime();
        if (o instanceof LocalDateTime l) return l;
        return null;
    }
}
