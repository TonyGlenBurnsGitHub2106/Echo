package com.echo;

import com.echo.MeetingFileModels.FileRow;
import com.echo.MeetingFileModels.FileVersion;

import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Date;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;
import java.util.stream.Collectors;

/** Story 7091 (copied from Story 6949's JdbcDailyWorkFileRepository): {@link MeetingFileRepository} over the stored procedures. No inline SQL. */
@Repository
public class JdbcMeetingFileRepository implements MeetingFileRepository {

    private final JdbcTemplate jdbc;

    public JdbcMeetingFileRepository(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    // ---- the files ----

    @Override
    public int insert(int meetingId, String title, String originalFileName, String storedFolder, String storedFileName, String contentType,
                      long sizeBytes, String notes, String by) {
        return refusing(() -> num(jdbc.queryForList("EXEC dbo.stp_MeetingFile_Save ?, ?, ?, ?, ?, ?, ?, ?, ?, ?",
            0, meetingId, title, originalFileName, storedFolder, storedFileName, contentType, sizeBytes, notes, by), "MeetingFileID"));
    }

    @Override
    public boolean update(int fileId, String title, String notes, String by) {
        return refusing(() -> num(jdbc.queryForList("EXEC dbo.stp_MeetingFile_Save ?, ?, ?, ?, ?, ?, ?, ?, ?, ?",
            fileId, null, title, null, null, null, null, 0L, notes, by), "MeetingFileID") > 0);
    }

    @Override
    public FileRow find(int fileId) {
        List<Map<String, Object>> rows = jdbc.queryForList("EXEC dbo.stp_MeetingFile_Get ?", fileId);
        return rows.isEmpty() ? null : FileRow.of(rows.get(0));
    }

    @Override
    public List<FileRow> listForMeeting(int meetingId) {
        return jdbc.queryForList("EXEC dbo.stp_MeetingFile_ListForMeeting ?", meetingId).stream().map(FileRow::of).toList();
    }

    @Override
    public boolean delete(int fileId) {
        return num(jdbc.queryForList("EXEC dbo.stp_MeetingFile_Delete ?", fileId), "RowsAffected") > 0;
    }

    // ---- versions ----

    @Override
    public int newVersion(int fileId, String originalFileName, String storedFolder, String storedFileName, String contentType,
                          long sizeBytes, String changeNote, String by) {
        return refusing(() -> num(jdbc.queryForList("EXEC dbo.stp_MeetingFile_NewVersion ?, ?, ?, ?, ?, ?, ?, ?",
            fileId, originalFileName, storedFolder, storedFileName, contentType, sizeBytes, changeNote, by), "CurrentVersionNumber"));
    }

    @Override
    public List<FileVersion> versions(int fileId) {
        return jdbc.queryForList("EXEC dbo.stp_MeetingFileVersion_ListForFile ?", fileId).stream().map(FileVersion::of).toList();
    }

    @Override
    public List<FileVersion> versionsForMeeting(int meetingId) {
        return jdbc.queryForList("EXEC dbo.stp_MeetingFileVersion_ListForMeeting ?", meetingId).stream().map(FileVersion::of).toList();
    }

    @Override
    public FileVersion version(int versionId) {
        List<Map<String, Object>> rows = jdbc.queryForList("EXEC dbo.stp_MeetingFileVersion_Get ?", versionId);
        return rows.isEmpty() ? null : FileVersion.of(rows.get(0));
    }

    // ---- the organized list and filing ----

    @Override
    public List<Map<String, Object>> listFiled(int meetingId, String groupBy, String sortKey, boolean sortDesc, String search,
                                               int offset, int pageSize) {
        return jdbc.queryForList(
            "EXEC dbo.stp_MeetingFile_ListFiled @prmMeetingID=?, @prmGroupBy=?, @prmSortKey=?, @prmSortDesc=?, " +
                "@prmSearch=?, @prmOffset=?, @prmPageSize=?", meetingId, groupBy, sortKey, sortDesc, search, offset, pageSize);
    }

    @Override
    public List<Map<String, Object>> countsFiled(int meetingId, String groupBy, String search) {
        return jdbc.queryForList("EXEC dbo.stp_MeetingFile_CountsFiled @prmMeetingID=?, @prmGroupBy=?, @prmSearch=?",
            meetingId, groupBy, search);
    }

    @Override
    public Map<String, Object> setFiling(int meetingId, int fileId, Integer categoryId, LocalDate documentDate, boolean important, String by) {
        return refusing(() -> {
            List<Map<String, Object>> rows = jdbc.queryForList(
                "EXEC dbo.stp_MeetingFileFiling_Set @prmMeetingID=?, @prmMeetingFileID=?, @prmMeetingFileCategoryID=?, " +
                    "@prmDocumentDate=?, @prmIsImportant=?, @prmModifiedBy=?",
                meetingId, fileId, categoryId, documentDate == null ? null : Date.valueOf(documentDate), important, by);
            return rows.isEmpty() ? null : rows.get(0);
        });
    }

    @Override
    public boolean setImportant(int meetingId, int fileId, boolean important, String by) {
        return num(jdbc.queryForList("EXEC dbo.stp_MeetingFileFiling_SetImportant ?, ?, ?, ?", meetingId, fileId, important, by),
            "RowsAffected") > 0;
    }

    @Override
    public int fileMany(int meetingId, List<Integer> fileIds, Integer categoryId, String by) {
        String csv = fileIds == null ? "" : fileIds.stream().map(String::valueOf).collect(Collectors.joining(","));
        return refusing(() -> num(jdbc.queryForList("EXEC dbo.stp_MeetingFileFiling_FileMany ?, ?, ?, ?", meetingId, csv, categoryId, by),
            "Filed"));
    }

    // ---- categories ----

    @Override
    public List<Map<String, Object>> listCategories() { return jdbc.queryForList("EXEC dbo.stp_MeetingFileCategory_List"); }

    @Override
    public Map<String, Object> saveCategory(int id, String name, String color, Integer sortOrder) {
        return refusing(() -> first(jdbc.queryForList("EXEC dbo.stp_MeetingFileCategory_Save ?, ?, ?, ?", id, name, color, sortOrder)));
    }

    @Override
    public Map<String, Object> findOrCreateCategory(String name) {
        return refusing(() -> first(jdbc.queryForList("EXEC dbo.stp_MeetingFileCategory_FindOrCreate ?", name)));
    }

    @Override
    public int deleteCategory(int id) {
        return num(jdbc.queryForList("EXEC dbo.stp_MeetingFileCategory_Delete ?", id), "FilesReturned");
    }

    @Override
    public List<Map<String, Object>> reorderCategories(List<Integer> ids) {
        String csv = ids.stream().map(String::valueOf).collect(Collectors.joining(","));
        return jdbc.queryForList("EXEC dbo.stp_MeetingFileCategory_Reorder ?", csv);
    }

    // ---- helpers ----

    private static Map<String, Object> first(List<Map<String, Object>> rows) { return rows.isEmpty() ? Map.of() : rows.get(0); }

    private static int num(List<Map<String, Object>> rows, String col) {
        Object v = rows.isEmpty() ? null : rows.get(0).get(col);
        return v instanceof Number n ? n.intValue() : 0;
    }

    /** A proc's RAISERROR: "... Nothing was saved." is a refusal (409); any other is bad input (400). */
    static <T> T refusing(Supplier<T> work) {
        try {
            return work.get();
        } catch (DataAccessException ex) {
            for (Throwable t = ex; t != null; t = t.getCause()) {
                if (t instanceof SQLException sql && sql.getErrorCode() == 50000) {
                    String m = sql.getMessage() == null ? "" : sql.getMessage().trim();
                    if (m.endsWith("Nothing was saved.")) throw new SaveRefusedException(m);
                    throw new IllegalArgumentException(m);
                }
            }
            throw ex;
        }
    }
}
