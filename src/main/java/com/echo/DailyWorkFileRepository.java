package com.echo;

import com.echo.DailyWorkFileModels.FileRow;
import com.echo.DailyWorkFileModels.FileVersion;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * Story 6949: the files on a Daily Work story, their earlier versions, their filing, Daily Work's own file categories
 * and its settings -- every call a stored procedure (stp_DailyWorkFile*, stp_DailyWorkFileCategory_*,
 * stp_DailyWorkSetting_*). Solutions' SolutionFileRepository duplicated, never shared.
 */
public interface DailyWorkFileRepository {

    // ---- the files ----
    int insert(int entryId, String title, String originalFileName, String storedFolder, String storedFileName, String contentType,
               long sizeBytes, String notes, String by);
    boolean update(int fileId, String title, String notes, String by);
    FileRow find(int fileId);
    List<FileRow> listForEntry(int entryId);
    boolean delete(int fileId);

    // ---- versions ----
    int newVersion(int fileId, String originalFileName, String storedFolder, String storedFileName, String contentType, long sizeBytes,
                   String changeNote, String by);
    List<FileVersion> versions(int fileId);
    List<FileVersion> versionsForEntry(int entryId);
    FileVersion version(int versionId);

    // ---- the organized list and filing ----
    List<Map<String, Object>> listFiled(int entryId, String groupBy, String sortKey, boolean sortDesc, String search, int offset, int pageSize);
    List<Map<String, Object>> countsFiled(int entryId, String groupBy, String search);
    Map<String, Object> setFiling(int entryId, int fileId, Integer categoryId, LocalDate documentDate, boolean important, String by);
    boolean setImportant(int entryId, int fileId, boolean important, String by);
    int fileMany(int entryId, List<Integer> fileIds, Integer categoryId, String by);

    // ---- Story 7002: files linked to a note (the file stays the story's) ----
    Map<String, Object> linkNoteFile(int noteId, int fileId, String by);
    boolean unlinkNoteFile(int noteId, int fileId);
    List<Map<String, Object>> noteFilesForEntry(int entryId);

    // ---- Daily Work's own file categories ----
    List<Map<String, Object>> listCategories();
    Map<String, Object> saveCategory(int id, String name, String color, Integer sortOrder);
    Map<String, Object> findOrCreateCategory(String name);
    int deleteCategory(int id);
    List<Map<String, Object>> reorderCategories(List<Integer> ids);

    // ---- settings ----
    String setting(String key);
    void saveSetting(String key, String value, String by);
}
