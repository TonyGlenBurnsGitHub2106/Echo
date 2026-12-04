package com.echo;

import com.echo.DailyWorkModels.Contact;
import com.echo.DailyWorkModels.Entry;
import com.echo.DailyWorkModels.EntryContact;
import com.echo.DailyWorkModels.EntryDraft;
import com.echo.DailyWorkModels.Filter;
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
                + " @prmTeamID=?, @prmFollowUpOnly=?, @prmTop=?, @prmActivity=?",
            f.fromDate() == null ? null : Date.valueOf(f.fromDate()),
            f.toDate() == null ? null : Date.valueOf(f.toDate()),
            f.text(), f.contactId(), f.teamId(), f.followUpOnly(), f.top(), f.activity());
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
            e.webLinks(), notes, e.noteCount(), e.lastActivity()));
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
                    + " @prmNotes=?, @prmContactIDs=?, @prmLinks=?, @prmUser=?, @prmTitle=?, @prmNoteItems=?",
                id, d.workDate() == null ? null : Timestamp.valueOf(d.workDate()), d.workDone(), d.storyRef(),
                d.teamId(), d.kindId(), d.minutesSpent(), d.isFollowUp(), d.notes(), contactIds, links, user, d.title(),
                notesXml(d.noteItems()));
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
    public int addNote(int entryId, LocalDate noteDate, String text, String user) {   // Story 6935
        try {
            Map<String, Object> r = jdbc.queryForMap(
                "EXEC dbo.stp_DailyWorkNote_Add @prmDailyWorkEntryID=?, @prmNoteDate=?, @prmNoteText=?, @prmUser=?",
                entryId, java.sql.Date.valueOf(noteDate), text, user);
            return intVal(r.get("DailyWorkNoteID"));
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public boolean delete(int id) {
        Map<String, Object> r = jdbc.queryForMap("EXEC dbo.stp_DailyWorkEntry_Delete @prmDailyWorkEntryID=?", id);
        return intVal(r.get("Deleted")) > 0;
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
            ts(r.get("LastActivity")) != null ? ts(r.get("LastActivity")) : ts(r.get("WorkDate")));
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
            strOrNull(r.get("ModifiedBy")), ts(r.get("ModifiedDate")));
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
