package com.echo;

import com.echo.DailyWorkFileModels.FileRow;
import com.echo.DailyWorkFileModels.FileVersion;
import com.echo.DailyWorkFileModels.Versions;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Story 6949: the files on a Daily Work story -- everything Solutions' Files tab does (SolutionFileService +
 * SolutionFileFilingService + FileFilingService), duplicated on Daily Work's own tables. Tony: "We need a files tab
 * also, much like solutions has, with the same features."
 *
 * Where the bytes go is a SETTING (Tony: "We will need a place to save the files, so this should be configurable"):
 * the Daily Work files folder, set in Echo -> Settings and kept in DailyWorkSetting ('FilesFolder'). With none set, the
 * property {@code echo.dailywork.files.path}; with that blank too, a DailyWork folder inside {@code echo.files.path}.
 * Every file and version records the folder its bytes went to (StoredFolder) beside its name inside it
 * (<storyId>/<8 random characters>-<safe name>), so a changed folder never orphans a file: old files stay and still
 * open, new ones go to the new folder. A delete MOVES the bytes to a trash folder inside whichever folder holds them.
 *
 * Kept from Solutions: names are rebuilt from a safe alphabet, every resolved path is proven to sit inside its folder,
 * and downloads are always attachments (the controller).
 */
@Service
public class DailyWorkFileService {

    /** Story 7063: a folder on a lettered drive of this computer (C:\..., D:/...). */
    static final java.util.regex.Pattern LOCAL_DRIVE = java.util.regex.Pattern.compile("^[A-Za-z]:[\\\\/].*");

    private static final Logger log = LoggerFactory.getLogger(DailyWorkFileService.class);

    static final String FOLDER_KEY = "FilesFolder";
    static final long MAX_BYTES = 50L * 1024 * 1024;
    static final String MARKER = "echo-daily-work-files.txt";
    static final Set<String> GROUPS = Set.of("category", "type", "year", "none");
    static final Set<String> SORTS  = Set.of("added", "name", "docdate", "size", "type");
    private static final DateTimeFormatter US = DateTimeFormatter.ofPattern("M/d/yyyy");

    private final DailyWorkFileRepository repo;
    private final Path defaultFolder;

    public DailyWorkFileService(DailyWorkFileRepository repo,
                                @Value("${echo.files.path:EchoFiles}") String filesPath,
                                @Value("${echo.dailywork.files.path:}") String dailyWorkPath) {
        this.repo = repo;
        this.defaultFolder = (dailyWorkPath == null || dailyWorkPath.isBlank()
            ? Path.of(filesPath == null || filesPath.isBlank() ? "EchoFiles" : filesPath).resolve("DailyWork")
            : Path.of(dailyWorkPath.trim())).toAbsolutePath().normalize();
    }

    // ---- the folder (a setting) ---------------------------------------------------------------

    /** Where NEW files go now: the setting, else the default. */
    public Path folder() {
        String set = repo.setting(FOLDER_KEY);
        if (set == null || set.isBlank()) return defaultFolder;
        try { return Path.of(set.trim()).toAbsolutePath().normalize(); }
        catch (InvalidPathException ex) { return defaultFolder; }
    }

    public Map<String, Object> folderInfo() {
        String set = repo.setting(FOLDER_KEY);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("folder", folder().toString());
        m.put("defaultFolder", defaultFolder.toString());
        m.put("custom", set != null && !set.isBlank());
        return m;
    }

    /**
     * Sets the folder new files go to. Blank goes back to the default. The folder must be a full path; it is created
     * when missing, and Echo must be able to write in it (it writes a small marker file there), or nothing is saved and
     * the answer names the folder. Files already saved keep their place.
     */
    public Map<String, Object> setFolder(String value, String by) {
        String v = value == null ? "" : value.trim();
        Path target;
        if (v.isEmpty()) {
            target = defaultFolder;
        } else {
            if (v.length() > 400) throw new IllegalArgumentException("A folder can be at most 400 characters. Nothing was saved.");
            try { target = Path.of(v); }
            catch (InvalidPathException ex) { throw new IllegalArgumentException("\"" + v + "\" is not a folder name. Nothing was saved."); }
            if (!target.isAbsolute()) throw new IllegalArgumentException("Give the whole folder, like D:\\Work\\Daily Work Files. \""
                + v + "\" is not a full path. Nothing was saved.");
            // Story 7063 (security review 7062, M5): a drive on this computer only. A network share (\\host\share) or a
            // device path (\\?\, \\.\) would send every upload elsewhere, and touching a share hands over the Windows
            // sign-in's hash.
            if (!LOCAL_DRIVE.matcher(v).matches()) throw new IllegalArgumentException("Pick a folder on a drive of this computer, like "
                + "D:\\Work\\Daily Work Files. A network share is not allowed. Nothing was saved.");
            target = target.normalize();
        }
        prove(target);
        repo.saveSetting(FOLDER_KEY, v.isEmpty() ? null : target.toString(), by);
        return folderInfo();
    }

    /** The folder exists (made when missing) and Echo can write in it, or an IllegalArgumentException naming it. */
    static void prove(Path folder) {
        try {
            Files.createDirectories(folder);
            if (!Files.isDirectory(folder)) throw new IOException("it is not a folder");
            Files.writeString(folder.resolve(MARKER), "Echo keeps the files of Daily Work stories in this folder. Checked "
                + LocalDateTime.now() + ".\r\n", StandardCharsets.UTF_8,
                StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING, StandardOpenOption.WRITE);
        } catch (IOException | SecurityException | UnsupportedOperationException ex) {
            String why = ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage();
            throw new IllegalArgumentException("Echo cannot save files in " + folder + " (" + why + "). Nothing was saved.");
        }
    }

    // ---- the files -----------------------------------------------------------------------------

    public FileRow get(int fileId) {
        FileRow f = fileId <= 0 ? null : repo.find(fileId);
        if (f == null) throw new SolutionNotFoundException("File");
        return f;
    }

    public List<FileRow> listForEntry(int entryId) { return repo.listForEntry(entryId); }

    public FileRow upload(int entryId, String title, String notes, String originalName, String contentType, long sizeBytes,
                          InputStream content, String by) throws IOException {
        if (sizeBytes <= 0) throw new IllegalArgumentException("The file is empty.");
        if (sizeBytes > MAX_BYTES) throw new IllegalArgumentException("A file may be at most 50 MB.");
        String safe = safeName(originalName);
        byte[] bytes = content.readNBytes((int) MAX_BYTES + 1);
        if (bytes.length == 0) throw new IllegalArgumentException("The file is empty.");
        if (bytes.length > MAX_BYTES) throw new IllegalArgumentException("A file may be at most 50 MB.");
        Path base = folder();
        String stored = entryId + "/" + UUID.randomUUID().toString().substring(0, 8) + "-" + safe;
        Path target = write(base, stored, bytes);
        int id;
        try {
            id = repo.insert(entryId, title, safe, base.toString(), stored, contentType, bytes.length, notes, by);
        } catch (RuntimeException ex) {
            moveToTrash(base, target);                 // a refused row must not leave an orphan behind
            throw ex;
        }
        return repo.find(id);
    }

    /** A new version: the new bytes go to the folder of NOW, the old ones stay where they are, as a version. */
    public FileRow newVersion(int fileId, String changeNote, String originalName, String contentType, long sizeBytes,
                              InputStream content, String by) throws IOException {
        FileRow f = get(fileId);
        if (sizeBytes <= 0) throw new IllegalArgumentException("The file is empty.");
        if (sizeBytes > MAX_BYTES) throw new IllegalArgumentException("A file may be at most 50 MB.");
        String note = changeNote == null ? null : changeNote.trim();
        if (note != null && note.length() > 500) throw new IllegalArgumentException("What changed can be at most 500 characters.");
        String safe = safeName(originalName);
        byte[] bytes = content.readNBytes((int) MAX_BYTES + 1);
        if (bytes.length == 0) throw new IllegalArgumentException("The file is empty.");
        if (bytes.length > MAX_BYTES) throw new IllegalArgumentException("A file may be at most 50 MB.");
        Path base = folder();
        String stored = f.entryId() + "/" + UUID.randomUUID().toString().substring(0, 8) + "-" + safe;
        Path target = write(base, stored, bytes);
        try {
            repo.newVersion(fileId, safe, base.toString(), stored, contentType, bytes.length, note, by);
        } catch (RuntimeException ex) {
            moveToTrash(base, target);
            throw ex;
        }
        return repo.find(fileId);
    }

    public Versions versions(int fileId) {
        FileRow f = get(fileId);
        return Versions.of(f.currentVersion(), repo.versions(fileId));
    }

    public FileVersion version(int versionId) {
        FileVersion v = versionId <= 0 ? null : repo.version(versionId);
        if (v == null) throw new SolutionNotFoundException("Version");
        return v;
    }

    public FileRow update(int fileId, String title, String notes, String by) {
        FileRow current = get(fileId);
        String t = title == null ? current.title() : title.trim();
        if (t.isEmpty()) throw new IllegalArgumentException("A file needs a title.");
        if (t.length() > 300) throw new IllegalArgumentException("A title can be at most 300 characters.");
        String n = notes == null ? current.notes() : notes;
        // Story 6957: notes have no length cap (the 1000-character limit is gone).
        if (!repo.update(fileId, t, n, by)) throw new SolutionNotFoundException("File");
        return repo.find(fileId);
    }

    public Path pathOf(FileRow f) { return existing(f.storedFolder(), f.storedFileName(), "File"); }

    public Path pathOf(FileVersion v) { return existing(v.storedFolder(), v.storedFileName(), "Version"); }

    /** Opens Explorer at the file when Echo runs in the signed-in person's session; answers the folder either way. */
    public String openFolder(int fileId) {
        Path p = pathOf(get(fileId));
        try {
            new ProcessBuilder("explorer.exe", "/select,", p.toString()).start();
        } catch (IOException ex) {
            log.info("Daily Work: could not open Explorer at {}: {}", p, ex.getMessage());
        }
        return p.getParent().toString();
    }

    public void delete(int fileId) throws IOException {
        FileRow f = get(fileId);
        List<FileVersion> earlier = repo.versions(fileId);       // read before the rows go
        if (!repo.delete(fileId)) throw new SolutionNotFoundException("File");
        trashQuietly(f.storedFolder(), f.storedFileName());
        for (FileVersion v : earlier == null ? List.<FileVersion>of() : earlier) trashQuietly(v.storedFolder(), v.storedFileName());
    }

    /** Before a story is deleted: where every byte of its files is (folder, name), so it can go to the trash after. */
    public List<String[]> bytesOf(int entryId) {
        List<String[]> out = new ArrayList<>();
        for (FileRow f : repo.listForEntry(entryId)) out.add(new String[] { f.storedFolder(), f.storedFileName() });
        for (FileVersion v : repo.versionsForEntry(entryId)) out.add(new String[] { v.storedFolder(), v.storedFileName() });
        return out;
    }

    /** After a story is deleted: its bytes to the trash. A file already gone is left alone. */
    public void trash(List<String[]> bytes) {
        if (bytes == null) return;
        for (String[] b : bytes) {
            try { trashQuietly(b[0], b[1]); }
            catch (IOException | RuntimeException ex) { log.warn("Daily Work: could not move {} to the trash: {}", b[1], ex.getMessage()); }
        }
    }

    // ---- the organized list and filing ---------------------------------------------------------

    public Map<String, Object> list(int entryId, String group, String sort, boolean desc, String search, int offset, int pageSize) {
        String g = pick(group, GROUPS, "category");
        String s = pick(sort, SORTS, "added");
        String q = search == null || search.isBlank() ? null : search.trim();
        int size = pageSize >= 1 && pageSize <= 500 ? pageSize : 50;
        int from = Math.max(0, offset);
        List<Map<String, Object>> rows = new ArrayList<>();
        for (Map<String, Object> r : repo.listFiled(entryId, g, s, desc, q, from, size + 1)) rows.add(fileRow(r));
        boolean more = rows.size() > size;
        if (more) rows = new ArrayList<>(rows.subList(0, size));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("groupBy", g);
        out.put("sort", s);
        out.put("desc", desc);
        out.put("offset", from);
        out.put("rows", rows);
        out.put("hasMore", more);
        if (from == 0) out.putAll(counts(entryId, g, q));
        return out;
    }

    public Map<String, Object> counts(int entryId, String group, String search) {
        String g = pick(group, GROUPS, "category");
        String q = search == null || search.isBlank() ? null : search.trim();
        List<Map<String, Object>> groups = new ArrayList<>();
        int total = 0, staged = 0;
        for (Map<String, Object> r : repo.countsFiled(entryId, g, q)) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("key", r.get("GroupKey"));
            m.put("label", r.get("GroupLabel"));
            m.put("color", r.get("GroupColor") == null ? "" : r.get("GroupColor"));
            m.put("categoryId", r.get("FileCategoryID"));
            int cnt = num(r.get("Cnt")), st = num(r.get("StagedCnt"));
            m.put("count", cnt);
            m.put("stagedCount", st);
            total += cnt;
            staged += st;
            groups.add(m);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("groups", groups);
        out.put("total", total);
        out.put("staged", staged);
        return out;
    }

    public Integer resolveCategory(Integer categoryId, String categoryName, Boolean staging) {
        if (Boolean.TRUE.equals(staging)) return null;
        if (categoryId != null && categoryId > 0) return categoryId;
        if (categoryName != null && !categoryName.isBlank()) return ((Number) findOrCreateCategory(categoryName).get("id")).intValue();
        return null;
    }

    public Map<String, Object> setFiling(int entryId, int fileId, Integer categoryId, String documentDate, boolean important, String by) {
        Map<String, Object> row = repo.setFiling(entryId, fileId, categoryId, parseDate(documentDate), important, by);
        if (row == null) return null;
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("fileId", fileId);
        out.put("categoryId", row.get("FileCategoryID"));
        out.put("documentDate", dateOnly(row.get("DocumentDate")));
        out.put("important", truthy(row.get("IsImportant")));
        return out;
    }

    public boolean setImportant(int entryId, int fileId, boolean important, String by) {
        return repo.setImportant(entryId, fileId, important, by);
    }

    // ---- Story 7002: files linked to a note. Tony (2026-12-07): "If I link to a note, it should automatically also
    // link to the story, under a notes link category." The file is always the story's; a Staging file is filed
    // under "Notes" by the proc. ----

    public Map<String, Object> linkNoteFile(int noteId, int fileId, String by) {
        if (noteId <= 0) throw new IllegalArgumentException("Pick a note.");
        if (fileId <= 0) throw new IllegalArgumentException("Pick a file.");
        Map<String, Object> r = repo.linkNoteFile(noteId, fileId, by);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("noteId", noteId);
        out.put("fileId", fileId);
        out.put("categoryName", r == null ? null : r.get("CategoryName"));
        return out;
    }

    public boolean unlinkNoteFile(int noteId, int fileId) { return repo.unlinkNoteFile(noteId, fileId); }

    public List<Map<String, Object>> noteFiles(int entryId) {
        return repo.noteFilesForEntry(entryId).stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("noteId", num(r.get("NoteID")));
            m.put("fileId", num(r.get("FileID")));
            m.put("title", r.get("FileTitle"));
            m.put("originalFileName", r.get("OriginalFileName"));
            m.put("sizeBytes", r.get("FileSizeBytes") instanceof Number n ? n.longValue() : 0L);
            m.put("noteDate", dateOnly(r.get("NoteDate")));
            m.put("noteLabel", r.get("NoteLabel"));
            m.put("noteStart", r.get("NoteStart"));
            return m;
        }).toList();
    }

    public int fileMany(int entryId, List<Integer> fileIds, Integer categoryId, String by) {
        if (fileIds == null || fileIds.isEmpty()) return 0;
        return repo.fileMany(entryId, fileIds, categoryId, by);
    }

    // ---- Daily Work's own file categories ------------------------------------------------------

    public List<Map<String, Object>> categories() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> r : repo.listCategories()) out.add(category(r));
        return out;
    }

    public Map<String, Object> saveCategory(int id, String name, String color, Integer sortOrder) {
        return category(repo.saveCategory(id, cleanName(name), cleanColor(color), sortOrder));
    }

    public Map<String, Object> findOrCreateCategory(String name) {
        Map<String, Object> raw = repo.findOrCreateCategory(cleanName(name));
        Map<String, Object> out = category(raw);
        out.put("created", truthy(raw.get("WasCreated")));
        return out;
    }

    public int deleteCategory(int id) { return repo.deleteCategory(id); }

    public List<Map<String, Object>> reorderCategories(List<Integer> ids) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map<String, Object> r : repo.reorderCategories(ids == null ? List.of() : ids)) out.add(category(r));
        return out;
    }

    // ---- helpers -------------------------------------------------------------------------------

    private static Path write(Path base, String stored, byte[] bytes) throws IOException {
        try {
            Files.createDirectories(base);
        } catch (IOException ex) {
            throw new IllegalArgumentException("Echo cannot save files in " + base + " (" + ex.getMessage()
                + "). Change the Daily Work files folder in Echo, Settings. Nothing was saved.");
        }
        Path target = inside(base, base.resolve(stored));
        Files.createDirectories(target.getParent());
        Files.write(target, bytes, StandardOpenOption.CREATE_NEW);
        return target;
    }

    private static Path existing(String folder, String name, String what) {
        if (folder == null || folder.isBlank() || name == null || name.isBlank()) throw new SolutionNotFoundException(what);
        Path base = Path.of(folder).toAbsolutePath().normalize();
        Path p = inside(base, base.resolve(name));
        if (!Files.isRegularFile(p)) throw new SolutionNotFoundException(what);
        return p;
    }

    /** Refuses any path that has escaped its folder, however it was built. */
    private static Path inside(Path base, Path candidate) {
        Path p = candidate.toAbsolutePath().normalize();
        if (!p.startsWith(base) || p.equals(base)) throw new SolutionNotFoundException("File");
        return p;
    }

    private static void trashQuietly(String folder, String name) throws IOException {
        if (folder == null || folder.isBlank() || name == null || name.isBlank()) return;
        Path base = Path.of(folder).toAbsolutePath().normalize();
        Path p = inside(base, base.resolve(name));
        if (Files.isRegularFile(p)) moveToTrash(base, p);
    }

    /** Soft delete: <folder>/trash, where the file can still be found. Never an unlink. */
    private static void moveToTrash(Path base, Path file) throws IOException {
        Path trash = base.resolve("trash");
        Files.createDirectories(trash);
        Path target = trash.resolve(file.getFileName().toString());
        for (int n = 2; Files.exists(target); n++) target = trash.resolve(n + "-" + file.getFileName());
        Files.move(file, target, StandardCopyOption.ATOMIC_MOVE);
    }

    /** A file name rebuilt from a safe alphabet: no directories, no leading dot, no control or shell characters. */
    static String safeName(String original) {
        String name = original == null ? "" : original.replace('\\', '/');
        name = name.substring(name.lastIndexOf('/') + 1).replaceAll("[^A-Za-z0-9._ ()-]", "_").trim();
        while (name.startsWith(".")) name = name.substring(1);
        if (name.isEmpty()) name = "file";
        return name.length() > 120 ? name.substring(name.length() - 120) : name;
    }

    private static Map<String, Object> fileRow(Map<String, Object> r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.get("DailyWorkFileID"));
        m.put("entryId", r.get("DailyWorkEntryID"));
        m.put("title", r.get("FileTitle"));
        m.put("originalFileName", r.get("OriginalFileName"));
        m.put("contentType", r.get("ContentType"));
        m.put("sizeBytes", r.get("FileSizeBytes") instanceof Number n ? n.longValue() : 0L);
        m.put("notesPreview", r.get("NotesPreview") == null ? "" : r.get("NotesPreview"));
        m.put("uploadedByCode", r.get("UploadedByCode"));
        m.put("uploadedByName", r.get("UploadedByName"));
        m.put("currentVersion", num(r.get("CurrentVersionNumber")));
        m.put("createdDate", text(r.get("CreatedDate")));
        m.put("categoryId", r.get("FileCategoryID"));
        m.put("categoryName", r.get("CategoryName"));
        m.put("categoryColor", r.get("CategoryColor") == null ? "" : r.get("CategoryColor"));
        m.put("staged", truthy(r.get("IsStaged")));
        m.put("documentDate", dateOnly(r.get("DocumentDate")));
        m.put("important", truthy(r.get("IsImportant")));
        m.put("ext", r.get("Ext") == null ? "" : r.get("Ext"));
        m.put("typeFamily", r.get("TypeFamily"));
        m.put("groupKey", r.get("GroupKey"));
        m.put("groupLabel", r.get("GroupLabel"));
        m.put("groupColor", r.get("GroupColor") == null ? "" : r.get("GroupColor"));
        return m;
    }

    private static Map<String, Object> category(Map<String, Object> r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", num(r.get("FileCategoryID")));
        m.put("name", r.get("CategoryName") == null ? "" : String.valueOf(r.get("CategoryName")));
        m.put("color", r.get("ColorHex") == null ? "" : String.valueOf(r.get("ColorHex")));
        m.put("sortOrder", num(r.get("SortOrder")));
        if (r.containsKey("UseCount")) m.put("useCount", num(r.get("UseCount")));
        return m;
    }

    private static String cleanName(String name) {
        String clean = name == null ? "" : name.trim();
        if (clean.isEmpty()) throw new IllegalArgumentException("A category needs a name.");
        if (clean.length() > 100) throw new IllegalArgumentException("A category name is 100 characters at most.");
        return clean;
    }

    private static String cleanColor(String c) {
        if (c == null || c.isBlank()) return null;
        String t = c.trim();
        if (!t.matches("#[0-9A-Fa-f]{6}")) throw new IllegalArgumentException("Color must look like #1D4ED8.");
        return t.toUpperCase(Locale.ROOT);
    }

    private static String pick(String value, Set<String> allowed, String dflt) {
        String v = value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
        return allowed.contains(v) ? v : dflt;
    }

    /** "yyyy-MM-dd" or "mm/dd/yyyy"; blank clears it; anything else is a 400. */
    static LocalDate parseDate(String value) {
        if (value == null || value.isBlank()) return null;
        String v = value.trim();
        try {
            return v.contains("/") ? LocalDate.parse(v, US) : LocalDate.parse(v.length() > 10 ? v.substring(0, 10) : v);
        } catch (DateTimeParseException ex) {
            throw new IllegalArgumentException("The document date \"" + v + "\" is not a date. Use mm/dd/yyyy.");
        }
    }

    private static String dateOnly(Object o) {
        if (o == null) return null;
        String s = String.valueOf(o);
        return s.length() >= 10 ? s.substring(0, 10) : s;
    }

    private static String text(Object o) { return o == null ? null : String.valueOf(o).replace(' ', 'T'); }

    private static boolean truthy(Object o) {
        if (o instanceof Boolean b) return b;
        if (o instanceof Number n) return n.intValue() != 0;
        return o != null && "true".equalsIgnoreCase(String.valueOf(o));
    }

    private static int num(Object o) { return o instanceof Number n ? n.intValue() : 0; }
}
