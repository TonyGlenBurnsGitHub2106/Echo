package com.echo;

import com.echo.MeetingFileModels.FileRow;
import com.echo.MeetingFileModels.FileVersion;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * Leonardo Story 7115 (from Story 7091): the files on a meeting, their earlier versions, their filing and Meetings' own file categories --
 * every call a stored procedure (stp_MeetingFile*, stp_MeetingFileCategory_*). Daily Work's DailyWorkFileRepository
 * copied onto Meeting's own tables, never shared.
 */
public interface MeetingFileRepository {

    // ---- the files ----
    int insert(int meetingId, String title, String originalFileName, String storedFolder, String storedFileName, String contentType,
               long sizeBytes, String notes, String by);
    boolean update(int fileId, String title, String notes, String by);
    FileRow find(int fileId);
    List<FileRow> listForMeeting(int meetingId);
    boolean delete(int fileId);

    // ---- versions ----
    int newVersion(int fileId, String originalFileName, String storedFolder, String storedFileName, String contentType, long sizeBytes,
                   String changeNote, String by);
    List<FileVersion> versions(int fileId);
    List<FileVersion> versionsForMeeting(int meetingId);
    FileVersion version(int versionId);

    // ---- the organized list and filing ----
    List<Map<String, Object>> listFiled(int meetingId, String groupBy, String sortKey, boolean sortDesc, String search, int offset, int pageSize);
    List<Map<String, Object>> countsFiled(int meetingId, String groupBy, String search);
    Map<String, Object> setFiling(int meetingId, int fileId, Integer categoryId, LocalDate documentDate, boolean important, String by);
    boolean setImportant(int meetingId, int fileId, boolean important, String by);
    int fileMany(int meetingId, List<Integer> fileIds, Integer categoryId, String by);

    // ---- Meetings' own file categories ----
    List<Map<String, Object>> listCategories();
    Map<String, Object> saveCategory(int id, String name, String color, Integer sortOrder);
    Map<String, Object> findOrCreateCategory(String name);
    int deleteCategory(int id);
    List<Map<String, Object>> reorderCategories(List<Integer> ids);

}
