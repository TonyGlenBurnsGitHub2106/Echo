package com.echo;

import com.echo.DailyWorkFileModels.FileRow;
import com.echo.DailyWorkFileModels.FileVersion;

import org.springframework.core.io.FileSystemResource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

/**
 * Story 6949: a Daily Work story's Files tab -- every door Solutions' Files tab has (SolutionFileController,
 * SolutionFileFilingController, FileCategoryController), on Daily Work's own tables. Tony: "We need a files tab also,
 * much like solutions has, with the same features." Behind the /api/** sign-in; NOT in an agent's allowed paths.
 *
 *   GET    /api/daily-work/entries/{id}/files                   every file of the story (the print)
 *   GET    /api/daily-work/entries/{id}/files/filed             ?group=&sort=&desc=&q=&offset=&size=  one page, organized
 *   GET    /api/daily-work/entries/{id}/files/counts            ?group=&q=   the band counts
 *   POST   /api/daily-work/entries/{id}/files                   multipart: file, [title], [notes]   lands in Staging
 *   PUT    /api/daily-work/entries/{id}/files/{fileId}/filing    {categoryId | categoryName | staging, documentDate, important}
 *   PUT    /api/daily-work/entries/{id}/files/{fileId}/important {important}
 *   POST   /api/daily-work/entries/{id}/files/file              {fileIds, categoryId | categoryName | staging}
 *   GET    /api/daily-work/files/{fileId}                       one file (notes in full)
 *   PUT    /api/daily-work/files/{fileId}                       {title, notes}
 *   DELETE /api/daily-work/files/{fileId}                       rows go; the bytes MOVE to the trash beside them
 *   GET    /api/daily-work/files/{fileId}/content               the bytes, ALWAYS as a download
 *   GET    .../files/{fileId}/plain    Story 7119: a Word file's text (.docx), for View
 *   POST   /api/daily-work/files/{fileId}/versions              multipart: file, [changeNote]
 *   GET    /api/daily-work/files/{fileId}/versions              {currentVersion, versions}
 *   GET    /api/daily-work/files/versions/{versionId}/content   an earlier version's bytes, as a download
 *   POST   /api/daily-work/files/{fileId}/open-folder           Explorer at the file; answers {folder}
 *   GET|POST /api/daily-work/file-categories, PUT|DELETE /api/daily-work/file-categories/{id}, POST .../reorder
 *   GET|PUT  /api/daily-work/settings/files-folder              {folder, defaultFolder, custom} / {folder}
 *
 * Downloads are application/octet-stream, attachment, nosniff, sandboxed: nothing a file holds can run on this origin.
 * 400 = bad input (the message says what), 404 = no such file, 409 = the proc refused (nothing was saved).
 */
@RestController
@RequestMapping("/api/daily-work")
public class DailyWorkFileController {

    private final DailyWorkFileService service;

    public DailyWorkFileController(DailyWorkFileService service) { this.service = service; }

    // ---- a story's files ----

    @GetMapping("/entries/{id:\\d+}/files")
    public ResponseEntity<?> list(@PathVariable int id) {
        return ResponseEntity.ok(service.listForEntry(id).stream().map(FileRow::view).toList());
    }

    @GetMapping("/entries/{id:\\d+}/files/filed")
    public ResponseEntity<?> filed(@PathVariable int id,
                                   @RequestParam(required = false) String group,
                                   @RequestParam(required = false) String sort,
                                   @RequestParam(required = false, defaultValue = "true") boolean desc,
                                   @RequestParam(required = false) String q,
                                   @RequestParam(required = false, defaultValue = "0") int offset,
                                   @RequestParam(required = false, defaultValue = "50") int size) {
        return ResponseEntity.ok(service.list(id, group, sort, desc, q, offset, size));
    }

    @GetMapping("/entries/{id:\\d+}/files/counts")
    public ResponseEntity<?> counts(@PathVariable int id, @RequestParam(required = false) String group,
                                    @RequestParam(required = false) String q) {
        return ResponseEntity.ok(service.counts(id, group, q));
    }

    @PostMapping(value = "/entries/{id:\\d+}/files", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> upload(@PathVariable int id,
                                    @RequestParam(value = "file", required = false) MultipartFile file,
                                    @RequestParam(value = "title", required = false) String title,
                                    @RequestParam(value = "notes", required = false) String notes) throws IOException {
        if (file == null || file.isEmpty()) throw new IllegalArgumentException("A file is required.");
        try (InputStream in = file.getInputStream()) {
            return ResponseEntity.ok(service.upload(id, title, notes, file.getOriginalFilename(), file.getContentType(), file.getSize(),
                in, DailyWorkController.user()).view());
        }
    }

    @PutMapping("/entries/{id:\\d+}/files/{fileId:\\d+}/filing")
    public ResponseEntity<?> setFiling(@PathVariable int id, @PathVariable int fileId, @RequestBody(required = false) FilingRequest body) {
        if (body == null) throw new IllegalArgumentException("Nothing to change.");
        Integer cat = service.resolveCategory(body.categoryId, body.categoryName, body.staging);
        Map<String, Object> out = service.setFiling(id, fileId, cat, body.documentDate, Boolean.TRUE.equals(body.important),
            DailyWorkController.user());
        if (out == null) throw new SolutionNotFoundException("That file");
        return ResponseEntity.ok(out);
    }

    @PutMapping("/entries/{id:\\d+}/files/{fileId:\\d+}/important")
    public ResponseEntity<?> setImportant(@PathVariable int id, @PathVariable int fileId,
                                          @RequestBody(required = false) ImportantRequest body) {
        boolean important = body != null && Boolean.TRUE.equals(body.important);
        if (!service.setImportant(id, fileId, important, DailyWorkController.user())) throw new SolutionNotFoundException("That file");
        return ResponseEntity.ok(Map.of("fileId", fileId, "important", important));
    }

    @PostMapping("/entries/{id:\\d+}/files/file")
    public ResponseEntity<?> fileMany(@PathVariable int id, @RequestBody(required = false) FileManyRequest body) {
        if (body == null || body.fileIds == null || body.fileIds.isEmpty()) throw new IllegalArgumentException("Pick at least one file.");
        Integer cat = service.resolveCategory(body.categoryId, body.categoryName, body.staging);
        int filed = service.fileMany(id, body.fileIds, cat, DailyWorkController.user());
        return ResponseEntity.ok(Map.of("filed", filed, "categoryId", cat == null ? 0 : cat));
    }

    // ---- Story 7002: files linked to a note (the file stays on the story, filed under Notes when it was in Staging) ----

    @GetMapping("/entries/{id:\\d+}/note-files")
    public ResponseEntity<?> noteFiles(@PathVariable int id) { return ResponseEntity.ok(service.noteFiles(id)); }

    @PostMapping("/notes/{noteId:\\d+}/files/{fileId:\\d+}")
    public ResponseEntity<?> linkNoteFile(@PathVariable int noteId, @PathVariable int fileId) {
        return ResponseEntity.ok(service.linkNoteFile(noteId, fileId, DailyWorkController.user()));
    }

    @DeleteMapping("/notes/{noteId:\\d+}/files/{fileId:\\d+}")
    public ResponseEntity<?> unlinkNoteFile(@PathVariable int noteId, @PathVariable int fileId) {
        return ResponseEntity.ok(Map.of("removed", service.unlinkNoteFile(noteId, fileId)));
    }

    // ---- one file ----

    @GetMapping("/files/{fileId:\\d+}")
    public ResponseEntity<?> get(@PathVariable int fileId) { return ResponseEntity.ok(service.get(fileId).view()); }

    @PutMapping("/files/{fileId:\\d+}")
    public ResponseEntity<?> update(@PathVariable int fileId, @RequestBody(required = false) FileRequest body) {
        if (body == null) throw new IllegalArgumentException("Nothing to change.");
        return ResponseEntity.ok(service.update(fileId, body.title, body.notes, DailyWorkController.user()).view());
    }

    @DeleteMapping("/files/{fileId:\\d+}")
    public ResponseEntity<?> delete(@PathVariable int fileId) throws IOException {
        service.delete(fileId);
        return ResponseEntity.ok(Map.of("ok", true, "deletedId", fileId));
    }

    /** Leonardo Story 7119: the text of a Word file (.docx), for the sepia View (WordDocText, shared by every file door). */
    @GetMapping("/files/{fileId:\\d+}/plain")
    public ResponseEntity<?> plain(@PathVariable int fileId) {
        FileRow f = service.get(fileId);
        return WordDocText.answer(service.pathOf(f), f.originalFileName());
    }

    @GetMapping("/files/{fileId:\\d+}/content")
    public ResponseEntity<?> content(@PathVariable int fileId) {
        FileRow f = service.get(fileId);
        return download(service.pathOf(f), f.originalFileName());
    }

    @PostMapping(value = "/files/{fileId:\\d+}/versions", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> newVersion(@PathVariable int fileId,
                                        @RequestParam(value = "file", required = false) MultipartFile file,
                                        @RequestParam(value = "changeNote", required = false) String changeNote) throws IOException {
        if (file == null || file.isEmpty()) throw new IllegalArgumentException("A file is required.");
        try (InputStream in = file.getInputStream()) {
            return ResponseEntity.ok(service.newVersion(fileId, changeNote, file.getOriginalFilename(), file.getContentType(),
                file.getSize(), in, DailyWorkController.user()).view());
        }
    }

    @GetMapping("/files/{fileId:\\d+}/versions")
    public ResponseEntity<?> versions(@PathVariable int fileId) { return ResponseEntity.ok(service.versions(fileId)); }

    @GetMapping("/files/versions/{versionId:\\d+}/content")
    public ResponseEntity<?> versionContent(@PathVariable int versionId) {
        FileVersion v = service.version(versionId);
        return download(service.pathOf(v), v.originalFileName());
    }

    @PostMapping("/files/{fileId:\\d+}/open-folder")
    public ResponseEntity<?> openFolder(@PathVariable int fileId) {
        return ResponseEntity.ok(Map.of("ok", true, "folder", service.openFolder(fileId)));
    }

    // ---- Daily Work's own file categories (the FileKit contract) ----

    @GetMapping("/file-categories")
    public ResponseEntity<?> categories() { return ResponseEntity.ok(service.categories()); }

    @PostMapping("/file-categories")
    public ResponseEntity<?> findOrCreate(@RequestBody(required = false) CategoryRequest req) {
        if (req == null || req.name == null || req.name.isBlank()) throw new IllegalArgumentException("name is required");
        Map<String, Object> cat = service.findOrCreateCategory(req.name);
        if (req.color != null && !req.color.isBlank() && Boolean.TRUE.equals(cat.get("created"))) {
            Map<String, Object> saved = service.saveCategory(((Number) cat.get("id")).intValue(), (String) cat.get("name"), req.color, null);
            saved.put("created", true);
            return ResponseEntity.ok(saved);
        }
        return ResponseEntity.ok(cat);
    }

    @PutMapping("/file-categories/{catId:\\d+}")
    public ResponseEntity<?> saveCategory(@PathVariable int catId, @RequestBody(required = false) CategoryRequest req) {
        if (catId <= 0 || req == null) throw new IllegalArgumentException("Nothing to change.");
        return ResponseEntity.ok(service.saveCategory(catId, req.name, req.color, req.sortOrder));
    }

    @DeleteMapping("/file-categories/{catId:\\d+}")
    public ResponseEntity<?> deleteCategory(@PathVariable int catId) {
        if (catId <= 0) throw new IllegalArgumentException("invalid id");
        return ResponseEntity.ok(Map.of("deleted", true, "filesReturned", service.deleteCategory(catId)));
    }

    @PostMapping("/file-categories/reorder")
    public ResponseEntity<?> reorder(@RequestBody(required = false) ReorderRequest req) {
        if (req == null || req.ids == null || req.ids.isEmpty()) throw new IllegalArgumentException("ids is required");
        return ResponseEntity.ok(service.reorderCategories(req.ids));
    }

    // ---- the Daily Work files folder (Echo -> Settings) ----

    @GetMapping("/settings/files-folder")
    public ResponseEntity<?> folder() { return ResponseEntity.ok(service.folderInfo()); }

    @PutMapping("/settings/files-folder")
    public ResponseEntity<?> setFolder(@RequestBody(required = false) FolderRequest body) {
        return ResponseEntity.ok(service.setFolder(body == null ? null : body.folder, DailyWorkController.user()));
    }

    // ---- errors ----

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<?> bad(IllegalArgumentException ex) { return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage())); }

    @ExceptionHandler(SaveRefusedException.class)
    public ResponseEntity<?> refused(SaveRefusedException ex) { return ResponseEntity.status(409).body(Map.of("error", ex.getMessage())); }

    @ExceptionHandler(SolutionNotFoundException.class)
    public ResponseEntity<?> missing(SolutionNotFoundException ex) {
        return ResponseEntity.status(404).body(Map.of("error", "That file is not in Echo."));
    }

    // ---- helpers ----

    private static ResponseEntity<?> download(Path path, String name) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_OCTET_STREAM);
        headers.setContentDisposition(ContentDisposition.attachment().filename(name == null ? "file" : name, StandardCharsets.UTF_8).build());
        headers.set("X-Content-Type-Options", "nosniff");
        headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
        return ResponseEntity.ok().headers(headers).body(new FileSystemResource(path));
    }

    public static class FileRequest { public String title; public String notes; }

    public static class FilingRequest {
        public Integer categoryId;
        public String  categoryName;
        public Boolean staging;
        public String  documentDate;
        public Boolean important;
    }

    public static class ImportantRequest { public Boolean important; }

    public static class FileManyRequest {
        public List<Integer> fileIds;
        public Integer categoryId;
        public String  categoryName;
        public Boolean staging;
    }

    public static class CategoryRequest { public String name; public String color; public Integer sortOrder; }

    public static class ReorderRequest { public List<Integer> ids; }

    public static class FolderRequest { public String folder; }
}
