package com.echo;

import com.echo.ReadingNookService.NookFile;
import jakarta.servlet.http.HttpServletResponse;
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
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Story 7043 / 7047 (Echo, Story 5653): Echo's Reading Nook -- Inbox, Notifications, Archive, the nooks you add,
 * and Trash (ReadingNookService). Behind the /api/** sign-in; NOT in an agent's allowed paths unless an API client
 * is given it on purpose.
 *
 *   GET    /api/reading-nook?view=inbox                  the nook's files, newest first
 *   GET    /api/reading-nook/counts                      {key: count} for every nook (open files only, Story 7052)
 *   GET    /api/reading-nook/nooks                       every nook in menu order: {key, label, description, builtIn, id, count}
 *   POST   /api/reading-nook/nooks      {label, description}   add a nook (its folder is named from the label)
 *   PUT    /api/reading-nook/nooks/{id} {label, description}   rename an added nook (its folder never changes)
 *   DELETE /api/reading-nook/nooks/{id}                  take an added nook away (only when it is empty)
 *   GET    /api/reading-nook/file?view=&name=            one file: {file, text} (text / Markdown files only)
 *   PUT    /api/reading-nook/file   {view, name, text}   save an edited text or Markdown file
 *   GET    /api/reading-nook/download?view=&name=        the bytes, ALWAYS as a download
 *   POST   /api/reading-nook/download-zip {view, names}  several files as one zip
 *   POST   /api/reading-nook/move   {view, name, to}     to another nook; answers the file where it landed
 *   POST   /api/reading-nook/copy   {view, name, to}     a copy in another nook
 *   POST   /api/reading-nook/rename {view, name, newName}
 *   POST   /api/reading-nook/resolve {view, name, resolved}  Story 7052: handled (true) or open again (false)
 *   DELETE /api/reading-nook/file?view=&name=            into the Trash (never off the disk)
 *   POST   /api/reading-nook/empty-trash                 every Trash file to the Windows Recycle Bin; {emptied}
 *   GET    /api/reading-nook/search?q=                   every nook: [{file, snippet}]
 *   POST   /api/reading-nook/note   {view, title, body}  a new Markdown note in a nook
 *   POST   /api/reading-nook/upload multipart: view, file (one or more)
 *   POST   /api/reading-nook/open-folder {view}          Explorer at the nook's folder (a person on this computer)
 *
 * 400 = bad input (the message says what), 404 = no such file or nook.
 */
@RestController
@RequestMapping("/api/reading-nook")
public class ReadingNookController {

    private final ReadingNookService nook;

    public ReadingNookController(ReadingNookService nook) { this.nook = nook; }

    @GetMapping
    public ResponseEntity<?> list(@RequestParam(defaultValue = "inbox") String view) {
        return ResponseEntity.ok(Map.of("view", nook.normalView(view), "files", nook.list(view)));
    }

    @GetMapping("/counts")
    public ResponseEntity<?> counts() { return ResponseEntity.ok(nook.counts()); }

    // ---- the nooks themselves ----

    @GetMapping("/nooks")
    public ResponseEntity<?> nooks() { return ResponseEntity.ok(nook.nooks()); }

    @PostMapping("/nooks")
    public ResponseEntity<?> addNook(@RequestBody(required = false) NookRequest b) {
        if (b == null) throw new IllegalArgumentException("A nook needs a name.");
        return ResponseEntity.ok(nook.addNook(b.label, b.description, "tony"));
    }

    @PutMapping("/nooks/{id:\\d+}")
    public ResponseEntity<?> renameNook(@PathVariable int id, @RequestBody(required = false) NookRequest b) {
        if (b == null) throw new IllegalArgumentException("Say the new name.");
        return ResponseEntity.ok(nook.renameNook(id, b.label, b.description, "tony"));
    }

    @DeleteMapping("/nooks/{id:\\d+}")
    public ResponseEntity<?> removeNook(@PathVariable int id) {
        nook.removeNook(id);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    // ---- files ----

    @GetMapping("/file")
    public ResponseEntity<?> file(@RequestParam String view, @RequestParam String name) {
        NookFile f = nook.describe(view, name);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("file", f);
        m.put("text", f.text() ? nook.text(view, name) : null);
        return ResponseEntity.ok(m);
    }

    @PutMapping("/file")
    public ResponseEntity<?> save(@RequestBody(required = false) TextRequest b) {
        if (b == null) throw new IllegalArgumentException("Say which file to save.");
        return ResponseEntity.ok(nook.saveText(b.view, b.name, b.text));
    }

    @GetMapping("/download")
    public ResponseEntity<?> download(@RequestParam String view, @RequestParam String name) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_OCTET_STREAM);
        headers.setContentDisposition(ContentDisposition.attachment().filename(name, StandardCharsets.UTF_8).build());
        headers.set("X-Content-Type-Options", "nosniff");
        headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
        return ResponseEntity.ok().headers(headers).body(new FileSystemResource(nook.path(view, name)));
    }

    @PostMapping("/download-zip")
    public void downloadZip(@RequestBody(required = false) ZipRequest b, HttpServletResponse res) throws IOException {
        if (b == null || b.names == null || b.names.isEmpty()) throw new IllegalArgumentException("Choose the files to download.");
        for (String n : b.names) nook.describe(b.view, n);          // every name checked before a byte is sent
        res.setContentType("application/zip");
        res.setHeader(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
            .filename("Reading Nook - " + nook.normalView(b.view) + ".zip", StandardCharsets.UTF_8).build().toString());
        res.setHeader("X-Content-Type-Options", "nosniff");
        nook.zip(b.view, b.names, res.getOutputStream());
    }

    @PostMapping("/move")
    public ResponseEntity<?> move(@RequestBody(required = false) MoveRequest b) {
        if (b == null) throw new IllegalArgumentException("Say which file to move, and where.");
        return ResponseEntity.ok(nook.move(b.view, b.name, b.to));
    }

    /** Story 7052: Resolve -- a handled file stays in its nook but drops out of the open list and the counts. */
    @PostMapping("/resolve")
    public ResponseEntity<?> resolve(@RequestBody(required = false) ResolveRequest b) {
        if (b == null || b.resolved == null) throw new IllegalArgumentException("Say which file, and resolved true or false.");
        return ResponseEntity.ok(nook.resolve(b.view, b.name, b.resolved));
    }
    @PostMapping("/copy")
    public ResponseEntity<?> copy(@RequestBody(required = false) MoveRequest b) {
        if (b == null) throw new IllegalArgumentException("Say which file to copy, and where.");
        return ResponseEntity.ok(nook.copy(b.view, b.name, b.to));
    }

    @PostMapping("/rename")
    public ResponseEntity<?> rename(@RequestBody(required = false) RenameRequest b) {
        if (b == null) throw new IllegalArgumentException("Say which file, and its new name.");
        return ResponseEntity.ok(nook.rename(b.view, b.name, b.newName));
    }

    @DeleteMapping("/file")
    public ResponseEntity<?> delete(@RequestParam String view, @RequestParam String name) {
        nook.delete(view, name);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @PostMapping("/empty-trash")
    public ResponseEntity<?> emptyTrash() { return ResponseEntity.ok(Map.of("ok", true, "emptied", nook.emptyTrash())); }

    @GetMapping("/search")
    public ResponseEntity<?> search(@RequestParam(required = false) String q) { return ResponseEntity.ok(nook.search(q)); }

    @PostMapping("/note")
    public ResponseEntity<?> note(@RequestBody(required = false) NoteRequest b) {
        if (b == null) throw new IllegalArgumentException("A title is required.");
        return ResponseEntity.ok(nook.write(b.view == null ? "inbox" : b.view, b.title, b.body, null));
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> upload(@RequestParam(defaultValue = "inbox") String view,
                                    @RequestParam("file") List<MultipartFile> files) throws IOException {
        if (files == null || files.isEmpty()) throw new IllegalArgumentException("Pick a file to add.");
        List<NookFile> saved = new ArrayList<>();
        for (MultipartFile f : files) {
            try (InputStream in = f.getInputStream()) {
                saved.add(nook.upload(view, f.getOriginalFilename(), f.getSize(), in));
            }
        }
        return ResponseEntity.ok(Map.of("files", saved));
    }

    /** Explorer at the nook's folder, when Echo runs in the signed-in person's own Windows session. */
    @PostMapping("/open-folder")
    public ResponseEntity<?> openFolder(@RequestBody(required = false) Map<String, Object> b) {
        String view = b == null || b.get("view") == null ? "inbox" : b.get("view").toString();
        java.nio.file.Path p = nook.folderOf(view);
        try {
            new ProcessBuilder("explorer.exe", p.toString()).start();
        } catch (IOException ex) {
            return ResponseEntity.ok(Map.of("ok", false, "folder", p.toString()));
        }
        return ResponseEntity.ok(Map.of("ok", true, "folder", p.toString()));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<?> bad(IllegalArgumentException ex) { return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage())); }

    @ExceptionHandler(SolutionNotFoundException.class)
    public ResponseEntity<?> missing(SolutionNotFoundException ex) {
        return ResponseEntity.status(404).body(Map.of("error", "That is not in the nook any more."));
    }

    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<?> failed(IllegalStateException ex) { return ResponseEntity.status(500).body(Map.of("error", ex.getMessage())); }

    public static class MoveRequest { public String view; public String name; public String to; }

    public static class ResolveRequest { public String view; public String name; public Boolean resolved; }

    public static class RenameRequest { public String view; public String name; public String newName; }

    public static class TextRequest { public String view; public String name; public String text; }

    public static class ZipRequest { public String view; public List<String> names; }

    public static class NoteRequest { public String view; public String title; public String body; }

    public static class NookRequest { public String label; public String description; }
}
