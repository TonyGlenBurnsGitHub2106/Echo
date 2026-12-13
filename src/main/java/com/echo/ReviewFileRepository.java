package com.echo;

import com.echo.ReviewFileModels.FileRow;
import com.echo.ReviewFileModels.FileVersion;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * Story 7091: the files on a review, their earlier versions, their filing and Reviews' own file categories --
 * every call a stored procedure (stp_ReviewFile*, stp_ReviewFileCategory_*). Daily Work's DailyWorkFileRepository
 * copied onto Review's own tables, never shared.
 */
public interface ReviewFileRepository {

    // ---- the files ----
    int insert(int reviewId, String title, String originalFileName, String storedFolder, String storedFileName, String contentType,
               long sizeBytes, String notes, String by);
    boolean update(int fileId, String title, String notes, String by);
    FileRow find(int fileId);
    List<FileRow> listForReview(int reviewId);
    boolean delete(int fileId);

    // ---- versions ----
    int newVersion(int fileId, String originalFileName, String storedFolder, String storedFileName, String contentType, long sizeBytes,
                   String changeNote, String by);
    List<FileVersion> versions(int fileId);
    List<FileVersion> versionsForReview(int reviewId);
    FileVersion version(int versionId);

    // ---- the organized list and filing ----
    List<Map<String, Object>> listFiled(int reviewId, String groupBy, String sortKey, boolean sortDesc, String search, int offset, int pageSize);
    List<Map<String, Object>> countsFiled(int reviewId, String groupBy, String search);
    Map<String, Object> setFiling(int reviewId, int fileId, Integer categoryId, LocalDate documentDate, boolean important, String by);
    boolean setImportant(int reviewId, int fileId, boolean important, String by);
    int fileMany(int reviewId, List<Integer> fileIds, Integer categoryId, String by);

    // ---- Reviews' own file categories ----
    List<Map<String, Object>> listCategories();
    Map<String, Object> saveCategory(int id, String name, String color, Integer sortOrder);
    Map<String, Object> findOrCreateCategory(String name);
    int deleteCategory(int id);
    List<Map<String, Object>> reorderCategories(List<Integer> ids);

}
