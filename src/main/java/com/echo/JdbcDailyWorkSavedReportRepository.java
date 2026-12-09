package com.echo;

import com.echo.DailyWorkSavedReportModels.SavedReport;
import com.echo.DailyWorkSavedReportModels.SavedReportDraft;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import javax.sql.DataSource;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** SQL Server backed {@link DailyWorkSavedReportRepository} (Story 6961, Echo / Story 5653). */
@Repository
public class JdbcDailyWorkSavedReportRepository implements DailyWorkSavedReportRepository {

    private final JdbcTemplate jdbc;

    public JdbcDailyWorkSavedReportRepository(DataSource ds) { this.jdbc = new JdbcTemplate(ds); }

    @Override
    public List<SavedReport> list() {
        return jdbc.queryForList("EXEC dbo.stp_DailyWorkSavedReport_List").stream()
            .map(JdbcDailyWorkSavedReportRepository::row).toList();
    }

    @Override
    public int save(int id, SavedReportDraft d, String user) {
        try {
            List<Map<String, Object>> rows = jdbc.queryForList("EXEC dbo.stp_DailyWorkSavedReport_Save ?, ?, ?, ?, ?, ?",
                id, d.name(), d.description(), d.reportKey(), d.params(), user);
            Object v = rows.isEmpty() ? null : rows.get(0).get("DailyWorkSavedReportID");
            return v instanceof Number n ? n.intValue() : 0;
        } catch (DataAccessException ex) {
            throw SaveRefusedException.translate(ex);
        }
    }

    @Override
    public boolean delete(int id) {
        List<Map<String, Object>> rows = jdbc.queryForList("EXEC dbo.stp_DailyWorkSavedReport_Delete ?", id);
        Object v = rows.isEmpty() ? null : rows.get(0).get("RowsAffected");
        return v instanceof Number n && n.intValue() > 0;
    }

    @Override
    public List<SavedReport> reorder(List<Integer> ids, String user) {   // Story 7023
        String csv = ids.stream().map(String::valueOf).collect(java.util.stream.Collectors.joining(","));
        return jdbc.queryForList("EXEC dbo.stp_DailyWorkSavedReport_Reorder ?, ?", csv, user).stream()
            .map(JdbcDailyWorkSavedReportRepository::row).toList();
    }

    static SavedReport row(Map<String, Object> r) {
        return new SavedReport(num(r.get("DailyWorkSavedReportID")), str(r.get("ReportName")), str(r.get("ReportDescription")),
            str(r.get("ReportKey")), str(r.get("ParamsJson")), num(r.get("SortOrder")), str(r.get("CreatedBy")),
            ts(r.get("CreatedDate")), str(r.get("ModifiedBy")), ts(r.get("ModifiedDate")));
    }

    private static int num(Object v) { return v instanceof Number n ? n.intValue() : 0; }
    private static String str(Object v) { return v == null ? null : v.toString(); }
    private static LocalDateTime ts(Object v) {
        if (v instanceof Timestamp t) return t.toLocalDateTime();
        if (v instanceof LocalDateTime l) return l;
        return null;
    }
}
