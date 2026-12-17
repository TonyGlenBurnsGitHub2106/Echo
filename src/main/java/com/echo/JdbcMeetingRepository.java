package com.echo;

import com.echo.MeetingModels.Attendee;
import com.echo.MeetingModels.Link;
import com.echo.MeetingModels.Meeting;
import com.echo.MeetingModels.Minute;
import com.echo.MeetingModels.Note;
import com.echo.MeetingModels.NoteFile;
import com.echo.MeetingModels.StoryFile;
import com.echo.MeetingModels.MeetingType;
import com.echo.MeetingModels.Search;
import com.echo.MeetingModels.StoryCandidate;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import javax.sql.DataSource;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** SQL Server backed {@link MeetingRepository} (Leonardo Story 7114, Echo / Story 5653). Procedures only. */
@Repository
public class JdbcMeetingRepository implements MeetingRepository {

    private final JdbcTemplate jdbc;

    public JdbcMeetingRepository(DataSource ds) { this.jdbc = new JdbcTemplate(ds); }

    @Override
    public List<MeetingType> types() {
        return jdbc.queryForList("EXEC dbo.stp_MeetingType_List").stream()
            .map(r -> new MeetingType(num(r.get("MeetingTypeID")), str(r.get("TypeName")))).toList();
    }

    @Override
    public MeetingType addType(String name, String user) {
        List<Map<String, Object>> rows = rows("EXEC dbo.stp_MeetingType_Save ?, ?", name, user);
        if (rows.isEmpty()) return null;
        return new MeetingType(num(rows.get(0).get("MeetingTypeID")), str(rows.get(0).get("TypeName")));
    }

    @Override
    public List<Meeting> search(Search s) {
        return rows("EXEC dbo.stp_Meeting_Search @prmText = ?, @prmFrom = ?, @prmTo = ?, @prmWhen = ?, @prmMeetingTypeID = ?, "
                + "@prmTeamID = ?, @prmDailyWorkEntryID = ?, @prmIncludeCancelled = ?, @prmDeleted = ?, @prmWithNotes = ?, @prmTop = ?",
            s.text(), sqlDay(s.from()), sqlDay(s.to()), s.when(), s.typeId(), s.teamId(), s.entryId(), s.includeCancelled(),
            s.deleted(), s.withNotes(), s.top()).stream().map(JdbcMeetingRepository::meeting).toList();
    }

    @Override
    public Meeting get(int id) {
        List<Map<String, Object>> rows = rows("EXEC dbo.stp_Meeting_Search @prmMeetingID = ?", id);
        return rows.isEmpty() ? null : meeting(rows.get(0));
    }

    @Override
    public int save(int id, String title, LocalDate day, String startTime, Integer typeId, Integer teamId, Integer rating,
                    boolean cancelled, String cancelledReason, String notes, Integer entryId, String user) {
        return scalar("MeetingID", "EXEC dbo.stp_Meeting_Save ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?",
            id, title, sqlDay(day), startTime, typeId, teamId, rating, cancelled, cancelledReason, notes, entryId, user);
    }

    @Override
    public boolean setRating(int id, Integer rating, String user) {
        return scalar("RowsAffected", "EXEC dbo.stp_Meeting_SetRating ?, ?, ?", id, rating, user) > 0;
    }

    @Override
    public boolean setAttendance(int id, String code, String user) {   // Story 7118
        return scalar("RowsAffected", "EXEC dbo.stp_Meeting_SetAttendance ?, ?, ?", id, code, user) > 0;
    }

    @Override
    public boolean delete(int id, String user) { return scalar("Deleted", "EXEC dbo.stp_Meeting_Delete ?, ?", id, user) > 0; }

    @Override
    public boolean restore(int id, String user) { return scalar("Restored", "EXEC dbo.stp_Meeting_Restore ?, ?", id, user) > 0; }

    @Override
    public List<StoryCandidate> storyCandidates(String text, int top) {
        return rows("EXEC dbo.stp_Meeting_StoryCandidates ?, ?", text, top).stream().map(r -> new StoryCandidate(
            num(r.get("DailyWorkEntryID")), str(r.get("Title")), ts(r.get("WorkDate")), numOrNull(r.get("DailyWorkKindID")),
            str(r.get("KindName")), numOrNull(r.get("TeamID")), str(r.get("TeamName")), str(r.get("StatusCode")),
            num(r.get("NoteCount")), num(r.get("NoteDays")))).toList();
    }

    @Override
    public List<Integer> fromStory(int entryId, Integer typeId, boolean perDay, String user) {
        return rows("EXEC dbo.stp_Meeting_FromStory ?, ?, ?, ?", entryId, typeId, perDay, user).stream()
            .map(r -> num(r.get("MeetingID"))).toList();
    }

    // ---- Leonardo Story 7115: notes, who was there, minutes, links, files on notes, files from a story ----------------

    @Override
    public List<Note> notes(int meetingId) {
        return rows("EXEC dbo.stp_MeetingNote_List ?", meetingId).stream().map(r -> new Note(num(r.get("MeetingNoteID")),
            num(r.get("MeetingID")), day(r.get("NoteDate")), str(r.get("NoteLabel")), str(r.get("NoteText")), str(r.get("CreatedBy")),
            ts(r.get("CreatedDate")), str(r.get("ModifiedBy")), ts(r.get("ModifiedDate")))).toList();
    }

    @Override
    public int saveNote(int noteId, int meetingId, LocalDate day, String label, String text, String user) {
        return scalar("MeetingNoteID", "EXEC dbo.stp_MeetingNote_Save ?, ?, ?, ?, ?, ?", noteId, meetingId, sqlDay(day), label, text, user);
    }

    @Override
    public boolean deleteNote(int noteId) { return scalar("Deleted", "EXEC dbo.stp_MeetingNote_Delete ?", noteId) > 0; }

    @Override
    public List<Attendee> attendees(int meetingId) {
        return rows("EXEC dbo.stp_MeetingAttendee_List ?", meetingId).stream().map(r -> new Attendee(num(r.get("MeetingAttendeeID")),
            num(r.get("ContactID")), str(r.get("ContactName")))).toList();
    }

    @Override
    public int setAttendees(int meetingId, String contactIdsCsv, String user) {
        return scalar("AttendeeCount", "EXEC dbo.stp_MeetingAttendee_Set ?, ?, ?", meetingId, contactIdsCsv, user);
    }

    @Override
    public List<Minute> minutes(int meetingId) {
        return rows("EXEC dbo.stp_MeetingMinute_List ?", meetingId).stream().map(r -> new Minute(num(r.get("MeetingMinuteID")),
            num(r.get("MeetingID")), str(r.get("KindCode")), str(r.get("MinuteText")), numOrNull(r.get("ContactID")),
            str(r.get("ContactName")), day(r.get("DueDate")), bool(r.get("IsDone")), num(r.get("SortOrder")),
            str(r.get("CreatedBy")), ts(r.get("CreatedDate")))).toList();
    }

    @Override
    public int saveMinute(int minuteId, int meetingId, String kind, String text, Integer contactId, LocalDate due, boolean done, String user) {
        return scalar("MeetingMinuteID", "EXEC dbo.stp_MeetingMinute_Save ?, ?, ?, ?, ?, ?, ?, ?",
            minuteId, meetingId, kind, text, contactId, sqlDay(due), done, user);
    }

    @Override
    public boolean setMinuteDone(int minuteId, boolean done, String user) {
        return scalar("RowsAffected", "EXEC dbo.stp_MeetingMinute_SetDone ?, ?, ?", minuteId, done, user) > 0;
    }

    @Override
    public boolean deleteMinute(int minuteId) { return scalar("Deleted", "EXEC dbo.stp_MeetingMinute_Delete ?", minuteId) > 0; }

    @Override
    public List<Link> links(int meetingId) {
        return rows("EXEC dbo.stp_MeetingLink_List ?", meetingId).stream().map(r -> new Link(num(r.get("MeetingLinkID")),
            num(r.get("MeetingID")), str(r.get("LinkUrl")), str(r.get("LinkName")), num(r.get("SortOrder")))).toList();
    }

    @Override
    public int saveLink(int linkId, int meetingId, String url, String name, String user) {
        return scalar("MeetingLinkID", "EXEC dbo.stp_MeetingLink_Save ?, ?, ?, ?, ?", linkId, meetingId, url, name, user);
    }

    @Override
    public boolean deleteLink(int linkId) { return scalar("Deleted", "EXEC dbo.stp_MeetingLink_Delete ?", linkId) > 0; }

    @Override
    public List<NoteFile> noteFiles(int meetingId) {
        return rows("EXEC dbo.stp_MeetingNoteFile_ListForMeeting ?", meetingId).stream().map(r -> new NoteFile(num(r.get("NoteID")),
            num(r.get("FileID")), str(r.get("FileTitle")), str(r.get("OriginalFileName")),
            r.get("FileSizeBytes") instanceof Number n ? n.longValue() : 0L)).toList();
    }

    @Override
    public void linkNoteFile(int noteId, int fileId, String user) {
        rows("EXEC dbo.stp_MeetingNoteFile_Link ?, ?, ?", noteId, fileId, user);
    }

    @Override
    public boolean unlinkNoteFile(int noteId, int fileId) {
        return scalar("Removed", "EXEC dbo.stp_MeetingNoteFile_Unlink ?, ?", noteId, fileId) > 0;
    }

    @Override
    public List<StoryFile> storyFiles(int entryId) {
        return rows("EXEC dbo.stp_Meeting_FromStoryFiles ?", entryId).stream().map(r -> {
            List<Integer> notes = new ArrayList<>();
            String csv = str(r.get("MeetingNoteIDs"));
            if (csv != null) for (String s : csv.split(",")) if (!s.isBlank()) notes.add(Integer.parseInt(s.trim()));
            return new StoryFile(num(r.get("DailyWorkFileID")), str(r.get("FileTitle")), str(r.get("OriginalFileName")),
                str(r.get("StoredFolder")), str(r.get("StoredFileName")), str(r.get("ContentType")),
                r.get("FileSizeBytes") instanceof Number n ? n.longValue() : 0L, str(r.get("FileNotes")), str(r.get("UploadedBy")),
                num(r.get("MeetingID")), notes);
        }).toList();
    }

    // ---- helpers -----------------------------------------------------------------------------------------------------

    static Meeting meeting(Map<String, Object> r) {
        return new Meeting(num(r.get("MeetingID")), str(r.get("Title")), day(r.get("MeetingDate")), str(r.get("StartTime")),
            numOrNull(r.get("MeetingTypeID")), str(r.get("TypeName")), numOrNull(r.get("TeamID")), str(r.get("TeamName")),
            numOrNull(r.get("Rating")), bool(r.get("IsCancelled")), str(r.get("CancelledReason")), str(r.get("Notes")),
            bool(r.get("NotesCut")), numOrNull(r.get("DailyWorkEntryID")), str(r.get("StoryTitle")),
            numOrNull(r.get("FromEntryID")), str(r.get("StateCode")), bool(r.get("IsDeleted")), ts(r.get("DeletedOn")),
            str(r.get("DeletedBy")), str(r.get("CreatedBy")), ts(r.get("CreatedDate")), str(r.get("ModifiedBy")),
            ts(r.get("ModifiedDate")), num(r.get("NoteCount")), num(r.get("FileCount")), num(r.get("MinuteCount")),
            num(r.get("OpenActionCount")), num(r.get("AttendeeCount")), num(r.get("LinkCount")),   // Story 7115
            str(r.get("AttendanceCode")));   // Story 7118
    }

    private List<Map<String, Object>> rows(String sql, Object... args) {
        try {
            return jdbc.queryForList(sql, args);
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    private int scalar(String column, String sql, Object... args) {
        List<Map<String, Object>> rows = rows(sql, args);
        Object v = rows.isEmpty() ? null : rows.get(0).get(column);
        return v instanceof Number n ? n.intValue() : 0;
    }

    private static java.sql.Date sqlDay(LocalDate d) { return d == null ? null : java.sql.Date.valueOf(d); }
    private static int num(Object v) { return v instanceof Number n ? n.intValue() : 0; }
    private static Integer numOrNull(Object v) { return v instanceof Number n ? n.intValue() : null; }
    private static boolean bool(Object v) { return v instanceof Boolean b ? b : v instanceof Number n && n.intValue() != 0; }
    private static String str(Object v) { return v == null ? null : v.toString(); }
    private static LocalDateTime ts(Object v) {
        if (v instanceof Timestamp t) return t.toLocalDateTime();
        if (v instanceof LocalDateTime l) return l;
        return null;
    }
    private static LocalDate day(Object v) {
        if (v instanceof java.sql.Date d) return d.toLocalDate();
        if (v instanceof LocalDate l) return l;
        if (v instanceof Timestamp t) return t.toLocalDateTime().toLocalDate();
        if (v instanceof LocalDateTime l) return l.toLocalDate();
        if (v instanceof String s && s.length() >= 10) return LocalDate.parse(s.substring(0, 10));
        return null;
    }
}
