package com.echo;

import com.echo.MeetingModels.Meeting;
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

    // ---- helpers -----------------------------------------------------------------------------------------------------

    static Meeting meeting(Map<String, Object> r) {
        return new Meeting(num(r.get("MeetingID")), str(r.get("Title")), day(r.get("MeetingDate")), str(r.get("StartTime")),
            numOrNull(r.get("MeetingTypeID")), str(r.get("TypeName")), numOrNull(r.get("TeamID")), str(r.get("TeamName")),
            numOrNull(r.get("Rating")), bool(r.get("IsCancelled")), str(r.get("CancelledReason")), str(r.get("Notes")),
            bool(r.get("NotesCut")), numOrNull(r.get("DailyWorkEntryID")), str(r.get("StoryTitle")),
            numOrNull(r.get("FromEntryID")), str(r.get("StateCode")), bool(r.get("IsDeleted")), ts(r.get("DeletedOn")),
            str(r.get("DeletedBy")), str(r.get("CreatedBy")), ts(r.get("CreatedDate")), str(r.get("ModifiedBy")),
            ts(r.get("ModifiedDate")));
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
