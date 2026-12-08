package com.echo;

import com.echo.DailyWorkFileModels.FileRow;
import com.echo.DailyWorkFileModels.FileVersion;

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

/** Story 6949: {@link DailyWorkFileRepository} over the stored procedures. No inline SQL. */
@Repository
public class JdbcDailyWorkFileRepository implements DailyWorkFileRepository {

    private final JdbcTemplate jdbc;

    public JdbcDailyWorkFileRepository(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    // ---- the files ----

    @Override
    public int insert(int entryId, String title, String originalFileName, String storedFolder, String storedFileName, String contentType,
                      long sizeBytes, String notes, String by) {
        return refusing(() -> num(jdbc.queryForList("EXEC dbo.stp_DailyWorkFile_Save ?, ?, ?, ?, ?, ?, ?, ?, ?, ?",
            0, entryId, title, originalFileName, storedFolder, storedFileName, contentType, sizeBytes, notes, by), "DailyWorkFileID"));
    }

    @Override
    public boolean update(int fileId, String title, String notes, String by) {
        return refusing(() -> num(jdbc.queryForList("EXEC dbo.stp_DailyWorkFile_Save ?, ?, ?, ?, ?, ?, ?, ?, ?, ?",
            fileId, null, title, null, null, null, null, 0L, notes, by), "DailyWorkFileID") > 0);
    }

    @Override
    public FileRow find(int fileId) {
        List<Map<String, Object>> rows = jdbc.queryForList("EXEC dbo.stp_DailyWorkFile_Get ?", fileId);
        return rows.isEmpty() ? null : FileRow.of(rows.get(0));
    }

    @Override
    public List<FileRow> listForEntry(int entryId) {
        return jdbc.queryForList("EXEC dbo.stp_DailyWorkFile_ListForEntry ?", entryId).stream().map(FileRow::of).toList();
    }

    @Override
    public boolean delete(int fileId) {
        return num(jdbc.queryForList("EXEC dbo.stp_DailyWorkFile_Delete ?", fileId), "RowsAffected") > 0;
    }

    // ---- versions ----

    @Override
    public int newVersion(int fileId, String originalFileName, String storedFolder, String storedFileName, String contentType,
                          long sizeBytes, String changeNote, String by) {
        return refusing(() -> num(jdbc.queryForList("EXEC dbo.stp_DailyWorkFile_NewVersion ?, ?, ?, ?, ?, ?, ?, ?",
            fileId, originalFileName, storedFolder, storedFileName, contentType, sizeBytes, changeNote, by), "CurrentVersionNumber"));
    }

    @Override
    public List<FileVersion> versions(int fileId) {
        return jdbc.queryForList("EXEC dbo.stp_DailyWorkFileVersion_ListForFile ?", fileId).stream().map(FileVersion::of).toList();
    }

    @Override
    public List<FileVersion> versionsForEntry(int entryId) {
        return jdbc.queryForList("EXEC dbo.stp_DailyWorkFileVersion_ListForEntry ?", entryId).stream().map(FileVersion::of).toList();
    }

    @Override
    public FileVersion version(int versionId) {
        List<Map<String, Object>> rows = jdbc.queryForList("EXEC dbo.stp_DailyWorkFileVersion_Get ?", versionId);
        return rows.isEmpty() ? null : FileVersion.of(rows.get(0));
    }

    // ---- the organized list and filing ----

    @Override
    public List<Map<String, Object>> listFiled(int entryId, String groupBy, String sortKey, boolean sortDesc, String search,
                                               int offset, int pageSize) {
        return jdbc.queryForList(
            "EXEC dbo.stp_DailyWorkFile_ListFiled @prmDailyWorkEntryID=?, @prmGroupBy=?, @prmSortKey=?, @prmSortDesc=?, " +
                "@prmSearch=?, @prmOffset=?, @prmPageSize=?", entryId, groupBy, sortKey, sortDesc, search, offset, pageSize);
    }

    @Override
    public List<Map<String, Object>> countsFiled(int entryId, String groupBy, String search) {
        return jdbc.queryForList("EXEC dbo.stp_DailyWorkFile_CountsFiled @prmDailyWorkEntryID=?, @prmGroupBy=?, @prmSearch=?",
            entryId, groupBy, search);
    }

    @Override
    public Map<String, Object> setFiling(int entryId, int fileId, Integer categoryId, LocalDate documentDate, boolean important, String by) {
        return refusing(() -> {
            List<Map<String, Object>> rows = jdbc.queryForList(
                "EXEC dbo.stp_DailyWorkFileFiling_Set @prmDailyWorkEntryID=?, @prmDailyWorkFileID=?, @prmDailyWorkFileCategoryID=?, " +
                    "@prmDocumentDate=?, @prmIsImportant=?, @prmModifiedBy=?",
                entryId, fileId, categoryId, documentDate == null ? null : Date.valueOf(documentDate), important, by);
            return rows.isEmpty() ? null : rows.get(0);
        });
    }

    @Override
    public boolean setImportant(int entryId, int fileId, boolean important, String by) {
        return num(jdbc.queryForList("EXEC dbo.stp_DailyWorkFileFiling_SetImportant ?, ?, ?, ?", entryId, fileId, important, by),
            "RowsAffected") > 0;
    }

    @Override
    public int fileMany(int entryId, List<Integer> fileIds, Integer categoryId, String by) {
        String csv = fileIds == null ? "" : fileIds.stream().map(String::valueOf).collect(Collectors.joining(","));
        return refusing(() -> num(jdbc.queryForList("EXEC dbo.stp_DailyWorkFileFiling_FileMany ?, ?, ?, ?", entryId, csv, categoryId, by),
            "Filed"));
    }

    // ---- Story 7002: files linked to a note ----

    @Override
    public Map<String, Object> linkNoteFile(int noteId, int fileId, String by) {
        return refusing(() -> first(jdbc.queryForList("EXEC dbo.stp_DailyWorkNoteFile_Link ?, ?, ?", noteId, fileId, by)));
    }

    @Override
    public boolean unlinkNoteFile(int noteId, int fileId) {
        return num(jdbc.queryForList("EXEC dbo.stp_DailyWorkNoteFile_Unlink ?, ?", noteId, fileId), "Removed") > 0;
    }

    @Override
    public List<Map<String, Object>> noteFilesForEntry(int entryId) {
        return jdbc.queryForList("EXEC dbo.stp_DailyWorkNoteFile_ListForEntry ?", entryId);
    }

    // ---- categories ----

    @Override
    public List<Map<String, Object>> listCategories() { return jdbc.queryForList("EXEC dbo.stp_DailyWorkFileCategory_List"); }

    @Override
    public Map<String, Object> saveCategory(int id, String name, String color, Integer sortOrder) {
        return refusing(() -> first(jdbc.queryForList("EXEC dbo.stp_DailyWorkFileCategory_Save ?, ?, ?, ?", id, name, color, sortOrder)));
    }

    @Override
    public Map<String, Object> findOrCreateCategory(String name) {
        return refusing(() -> first(jdbc.queryForList("EXEC dbo.stp_DailyWorkFileCategory_FindOrCreate ?", name)));
    }

    @Override
    public int deleteCategory(int id) {
        return num(jdbc.queryForList("EXEC dbo.stp_DailyWorkFileCategory_Delete ?", id), "FilesReturned");
    }

    @Override
    public List<Map<String, Object>> reorderCategories(List<Integer> ids) {
        String csv = ids.stream().map(String::valueOf).collect(Collectors.joining(","));
        return jdbc.queryForList("EXEC dbo.stp_DailyWorkFileCategory_Reorder ?", csv);
    }

    // ---- settings ----

    @Override
    public String setting(String key) {
        List<Map<String, Object>> rows = jdbc.queryForList("EXEC dbo.stp_DailyWorkSetting_Get ?", key);
        Object v = rows.isEmpty() ? null : rows.get(0).get("SettingValue");
        return v == null ? null : String.valueOf(v);
    }

    @Override
    public void saveSetting(String key, String value, String by) {
        refusing(() -> jdbc.queryForList("EXEC dbo.stp_DailyWorkSetting_Save ?, ?, ?", key, value, by));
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
