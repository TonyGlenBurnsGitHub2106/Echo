package com.echo;

import com.echo.ReviewModels.Finding;
import com.echo.ReviewModels.FindingDraft;
import com.echo.ReviewModels.FindingHit;
import com.echo.ReviewModels.Kind;
import com.echo.ReviewModels.Link;
import com.echo.ReviewModels.Related;
import com.echo.ReviewModels.Review;
import com.echo.ReviewModels.ReviewDraft;
import com.echo.ReviewModels.Round;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import javax.sql.DataSource;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** SQL Server backed {@link ReviewRepository} (Story 7051, Echo / Story 5653). Procedures only. */
@Repository
public class JdbcReviewRepository implements ReviewRepository {

    private final JdbcTemplate jdbc;

    public JdbcReviewRepository(DataSource ds) { this.jdbc = new JdbcTemplate(ds); }

    // ---- kinds -------------------------------------------------------------------------------------------------------

    @Override
    public List<Kind> kinds() {
        return jdbc.queryForList("EXEC dbo.stp_ReviewKind_List").stream().map(r -> new Kind(
            num(r.get("ReviewKindID")), str(r.get("KindCode")), str(r.get("KindName")), str(r.get("RoundTemplate")),
            num(r.get("SortOrder")), bool(r.get("IsActive")))).toList();
    }

    @Override
    public int saveKind(int id, String name, String roundTemplate, boolean active, String user) {
        return scalar("ReviewKindID", "EXEC dbo.stp_ReviewKind_Save ?, ?, ?, ?, ?", id, name, roundTemplate, active, user);
    }

    // ---- reviews -----------------------------------------------------------------------------------------------------

    @Override
    public List<Review> search(String text, String status, Integer contactId, Integer kindId, int top) {
        return jdbc.queryForList("EXEC dbo.stp_Review_Search @prmText = ?, @prmStatus = ?, @prmContactID = ?, @prmKindID = ?, @prmTop = ?",
            text, status, contactId, kindId, top).stream().map(JdbcReviewRepository::review).toList();
    }

    /** Story 7061 (Echo, Story 5653): the reviews tied to one Daily Work story. */
    @Override
    public List<Review> forStory(int entryId) {
        return jdbc.queryForList("EXEC dbo.stp_Review_Search @prmEntryID = ?, @prmStatus = 'all', @prmTop = 500", entryId)
            .stream().map(JdbcReviewRepository::review).toList();
    }

    @Override
    public Review get(int id) {
        List<Map<String, Object>> rows = jdbc.queryForList(
            "EXEC dbo.stp_Review_Search @prmReviewID = ?, @prmStatus = 'all', @prmTop = 1", id);
        return rows.isEmpty() ? null : review(rows.get(0));
    }

    @Override
    public int save(int id, ReviewDraft d, String user) {
        return scalar("ReviewID", "EXEC dbo.stp_Review_Save ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?",
            id, d.title(), d.subjectKey(), d.subjectUrl(), d.kindId(), d.authorContactId(), d.secondReviewerContactId(),
            d.teamId(), d.description(), d.dailyWorkEntryId(), user);
    }

    @Override
    public boolean setStatus(int id, String status, String user) {
        return scalar("RowsAffected", "EXEC dbo.stp_Review_SetStatus ?, ?, ?", id, status, user) > 0;
    }

    @Override
    public boolean delete(int id) { return scalar("RowsAffected", "EXEC dbo.stp_Review_Delete ?", id) > 0; }

    @Override
    public List<Related> related(int id) {
        return jdbc.queryForList("EXEC dbo.stp_Review_Related ?", id).stream().map(r -> new Related(
            num(r.get("ReviewID")), str(r.get("Title")), str(r.get("SubjectKey")), str(r.get("StatusCode")),
            str(r.get("AuthorName")), str(r.get("KindName")), ts(r.get("CreatedDate")), str(r.get("Reason")))).toList();
    }

    // ---- rounds ------------------------------------------------------------------------------------------------------

    @Override
    public List<Round> rounds(int reviewId) {
        return jdbc.queryForList("EXEC dbo.stp_ReviewRound_List ?", reviewId).stream().map(r -> new Round(
            num(r.get("ReviewRoundID")), num(r.get("ReviewID")), num(r.get("RoundNumber")), day(r.get("RoundDate")),
            str(r.get("VerdictCode")), str(r.get("Summary")), numOrNull(r.get("DailyWorkNoteID")), str(r.get("CreatedBy")),
            ts(r.get("CreatedDate")), str(r.get("ModifiedBy")), ts(r.get("ModifiedDate")), num(r.get("FindingCount")),
            num(r.get("OpenCount")))).toList();
    }

    @Override
    public int startRound(int reviewId, LocalDate day, String summary, String user) {
        return scalar("ReviewRoundID", "EXEC dbo.stp_ReviewRound_Start ?, ?, ?, ?", reviewId, java.sql.Date.valueOf(day), summary, user);
    }

    @Override
    public boolean saveRound(int roundId, LocalDate day, String verdict, String summary, String user) {
        return scalar("RowsAffected", "EXEC dbo.stp_ReviewRound_Save ?, ?, ?, ?, ?", roundId, java.sql.Date.valueOf(day),
            verdict, summary, user) > 0;
    }

    @Override
    public boolean deleteRound(int roundId, String user) {
        return scalar("RowsAffected", "EXEC dbo.stp_ReviewRound_Delete ?, ?", roundId, user) > 0;
    }

    // ---- findings ----------------------------------------------------------------------------------------------------

    @Override
    public List<Finding> findings(int reviewId) {
        return jdbc.queryForList("EXEC dbo.stp_ReviewFinding_List ?", reviewId).stream().map(r -> new Finding(
            num(r.get("ReviewFindingID")), num(r.get("ReviewID")), num(r.get("ReviewRoundID")), num(r.get("RoundNumber")),
            numOrNull(r.get("CarriedFromFindingID")), num(r.get("OriginFindingID")), str(r.get("SeverityCode")),
            str(r.get("Location")), str(r.get("WhatText")), str(r.get("WhyText")), str(r.get("AnswerText")),
            str(r.get("StatusCode")), str(r.get("PriorStatusCode")), num(r.get("SortOrder")), str(r.get("CreatedBy")),
            ts(r.get("CreatedDate")), str(r.get("ModifiedBy")), ts(r.get("ModifiedDate")))).toList();
    }

    @Override
    public int saveFinding(int id, int roundId, FindingDraft d, String user) {
        return scalar("ReviewFindingID", "EXEC dbo.stp_ReviewFinding_Save ?, ?, ?, ?, ?, ?, ?, ?, ?",
            id, roundId, d.severity(), d.location(), d.what(), d.why(), d.answer(), d.status(), user);
    }

    @Override
    public boolean setFindingStatus(int id, String status, String user) {
        return scalar("RowsAffected", "EXEC dbo.stp_ReviewFinding_SetStatus ?, ?, ?", id, status, user) > 0;
    }

    @Override
    public boolean deleteFinding(int id, String user) {
        return scalar("RowsAffected", "EXEC dbo.stp_ReviewFinding_Delete ?, ?", id, user) > 0;
    }

    @Override
    public List<FindingHit> searchFindings(String text, String status, String severity, Integer contactId, int top) {
        return jdbc.queryForList("EXEC dbo.stp_ReviewFinding_Search @prmText = ?, @prmStatus = ?, @prmSeverity = ?, @prmContactID = ?, @prmTop = ?",
            text, status, severity, contactId, top).stream().map(r -> new FindingHit(
            num(r.get("ReviewFindingID")), num(r.get("ReviewID")), str(r.get("ReviewTitle")), str(r.get("SubjectKey")),
            str(r.get("ReviewStatus")), num(r.get("ReviewRoundID")), num(r.get("RoundNumber")), day(r.get("RoundDate")),
            str(r.get("VerdictCode")), num(r.get("OriginFindingID")), numOrNull(r.get("FirstRoundNumber")),
            str(r.get("SeverityCode")), str(r.get("Location")), str(r.get("WhatText")), str(r.get("WhyText")),
            str(r.get("AnswerText")), str(r.get("StatusCode")), numOrNull(r.get("AuthorContactID")), str(r.get("AuthorName")),
            str(r.get("KindName")), ts(r.get("CreatedDate")), ts(r.get("ModifiedDate")))).toList();
    }

    // ---- links -------------------------------------------------------------------------------------------------------

    @Override
    public List<Link> links(int reviewId) {
        return jdbc.queryForList("EXEC dbo.stp_ReviewLink_List ?", reviewId).stream().map(r -> new Link(
            num(r.get("ReviewLinkID")), num(r.get("ReviewID")), str(r.get("Url")), str(r.get("LinkName")),
            str(r.get("CreatedBy")), ts(r.get("CreatedDate")))).toList();
    }

    @Override
    public int addLink(int reviewId, String url, String name, String user) {
        return scalar("ReviewLinkID", "EXEC dbo.stp_ReviewLink_Add ?, ?, ?, ?", reviewId, url, name, user);
    }

    @Override
    public boolean deleteLink(int linkId) { return scalar("RowsAffected", "EXEC dbo.stp_ReviewLink_Delete ?", linkId) > 0; }

    // ---- helpers -----------------------------------------------------------------------------------------------------

    private int scalar(String column, String sql, Object... args) {
        try {
            List<Map<String, Object>> rows = jdbc.queryForList(sql, args);
            Object v = rows.isEmpty() ? null : rows.get(0).get(column);
            return v instanceof Number n ? n.intValue() : 0;
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    static Review review(Map<String, Object> r) {
        return new Review(num(r.get("ReviewID")), str(r.get("Title")), str(r.get("SubjectKey")), str(r.get("SubjectUrl")),
            num(r.get("ReviewKindID")), str(r.get("KindName")), str(r.get("KindCode")), numOrNull(r.get("AuthorContactID")),
            str(r.get("AuthorName")), numOrNull(r.get("SecondReviewerContactID")), str(r.get("SecondReviewerName")),
            numOrNull(r.get("TeamID")), str(r.get("TeamName")), str(r.get("StatusCode")), str(r.get("Description")),
            numOrNull(r.get("DailyWorkEntryID")), str(r.get("StoryTitle")), ts(r.get("ClosedDate")), str(r.get("CreatedBy")),
            ts(r.get("CreatedDate")), str(r.get("ModifiedBy")), ts(r.get("ModifiedDate")), num(r.get("RoundCount")),
            num(r.get("FindingCount")), num(r.get("OpenFindings")), num(r.get("OpenMust")),
            numOrNull(r.get("LastRoundNumber")), day(r.get("LastRoundDate")), str(r.get("LastVerdict")));
    }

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
