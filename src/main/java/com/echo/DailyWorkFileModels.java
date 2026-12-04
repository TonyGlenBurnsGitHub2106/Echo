package com.echo;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static com.echo.SolutionRows.dateOf;
import static com.echo.SolutionRows.intOf;
import static com.echo.SolutionRows.strOf;

/**
 * Story 6949: the files on a Daily Work story (Tony: "We need a files tab also, much like solutions has, with the same
 * features"). Daily Work's own copy of SolutionModels.FileRow / SolutionFileVersionModels, over its own tables.
 *
 * Every file and version records the folder its bytes went to ({@code storedFolder}) beside the name inside it, so
 * changing the Daily Work files folder never orphans a file: old files stay where they are, new ones go to the new folder.
 */
final class DailyWorkFileModels {

    private DailyWorkFileModels() {}

    /** One file. {@code storedFolder} / {@code storedFileName} never leave the server (see the controller's JSON view). */
    public record FileRow(int id, int entryId, String entryTitle, String title, String originalFileName, String storedFolder,
                          String storedFileName, String contentType, long sizeBytes, String notes, int currentVersion,
                          String uploadedByCode, String uploadedByName, LocalDateTime createdDate, LocalDateTime modifiedDate) {
        static FileRow of(Map<String, Object> r) {
            Object size = r.get("FileSizeBytes");
            Object ver = r.get("CurrentVersionNumber");
            return new FileRow(intOf(r, "DailyWorkFileID"), intOf(r, "DailyWorkEntryID"), strOf(r, "EntryTitle"), strOf(r, "FileTitle"),
                strOf(r, "OriginalFileName"), strOf(r, "StoredFolder"), strOf(r, "StoredFileName"), strOf(r, "ContentType"),
                size instanceof Number n ? n.longValue() : 0L, strOf(r, "FileNotes"), ver instanceof Number v ? v.intValue() : 1,
                strOf(r, "UploadedBy"), strOf(r, "UploadedBy"), dateOf(r, "CreatedDate"), dateOf(r, "ModifiedDate"));
        }

        /** What the page sees: everything but where the bytes are on this computer. */
        Map<String, Object> view() {
            java.util.LinkedHashMap<String, Object> m = new java.util.LinkedHashMap<>();
            m.put("id", id); m.put("entryId", entryId); m.put("entryTitle", entryTitle); m.put("title", title);
            m.put("originalFileName", originalFileName); m.put("contentType", contentType); m.put("sizeBytes", sizeBytes);
            m.put("notes", notes); m.put("currentVersion", currentVersion); m.put("uploadedByCode", uploadedByCode);
            m.put("uploadedByName", uploadedByName); m.put("createdDate", createdDate); m.put("modifiedDate", modifiedDate);
            return m;
        }
    }

    /** An earlier version. changeNote says what the version AFTER this one changed. */
    public record FileVersion(int id, int fileId, int versionNumber, String originalFileName, String storedFolder, String storedFileName,
                              String contentType, long sizeBytes, String changeNote, LocalDateTime uploadedDate,
                              String uploadedByCode, String uploadedByName, Integer entryId) {
        static FileVersion of(Map<String, Object> r) {
            Object size = r.get("FileSizeBytes");
            Object e = r.get("DailyWorkEntryID");
            return new FileVersion(intOf(r, "DailyWorkFileVersionID"), intOf(r, "DailyWorkFileID"), intOf(r, "VersionNumber"),
                strOf(r, "OriginalFileName"), strOf(r, "StoredFolder"), strOf(r, "StoredFileName"), strOf(r, "ContentType"),
                size instanceof Number n ? n.longValue() : 0L, strOf(r, "ChangeNote"), dateOf(r, "UploadedDate"),
                strOf(r, "UploadedByCode"), strOf(r, "UploadedByName"), e instanceof Number n2 ? n2.intValue() : null);
        }

        Map<String, Object> view() {
            java.util.LinkedHashMap<String, Object> m = new java.util.LinkedHashMap<>();
            m.put("id", id); m.put("fileId", fileId); m.put("versionNumber", versionNumber); m.put("originalFileName", originalFileName);
            m.put("contentType", contentType); m.put("sizeBytes", sizeBytes); m.put("changeNote", changeNote);
            m.put("uploadedDate", uploadedDate); m.put("uploadedByCode", uploadedByCode); m.put("uploadedByName", uploadedByName);
            return m;
        }
    }

    /** The number the file's current bytes are, and the earlier ones, newest first. */
    public record Versions(int currentVersion, List<Map<String, Object>> versions) {
        static Versions of(int current, List<FileVersion> earlier) {
            return new Versions(current, earlier.stream().map(FileVersion::view).toList());
        }
    }
}
