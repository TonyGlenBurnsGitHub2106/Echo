package com.echo;

import com.echo.ReadingNookService.NookFile;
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
 * Story 7043 (Echo, Story 5653): Echo's Reading Nook -- Inbox, Notifications, Archive (ReadingNookService).
 * Behind the /api/** sign-in; NOT in an agent's allowed paths unless an API client is given it on purpose.
 *
 *   GET    /api/reading-nook?view=inbox                 the nook's files, newest first
 *   GET    /api/reading-nook/counts                     {inbox, notifications, archive}
 *   GET    /api/reading-nook/file?view=&name=           one file: {file, text} (text / Markdown files only)
 *   GET    /api/reading-nook/download?view=&name=       the bytes, ALWAYS as a download
 *   POST   /api/reading-nook/move    {view, name, to}   to another nook; answers the file where it landed
 *   DELETE /api/reading-nook/file?view=&name=           into the trash (never off the disk)
 *   POST   /api/reading-nook/note    {view, title, body} a new Markdown note in a nook
 *   POST   /api/reading-nook/upload  multipart: view, file (one or more)
 *
 * 400 = bad input (the message says what), 404 = no such file.
 */
@RestController
@RequestMapping("/api/reading-nook")
public class ReadingNookController {

    private final ReadingNookService nook;

    public ReadingNookController(ReadingNookService nook) { this.nook = nook; }

    @GetMapping
    public ResponseEntity<?> list(@RequestParam(defaultValue = "inbox") String view) {
        return ResponseEntity.ok(Map.of("view", ReadingNookService.normalView(view), "files", nook.list(view)));
    }

    @GetMapping("/counts")
    public ResponseEntity<?> counts() { return ResponseEntity.ok(nook.counts()); }

    @GetMapping("/file")
    public ResponseEntity<?> file(@RequestParam String view, @RequestParam String name) {
        NookFile f = nook.describe(view, name);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("file", f);
        m.put("text", f.text() ? nook.text(view, name) : null);
        return ResponseEntity.ok(m);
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

    @PostMapping("/move")
    public ResponseEntity<?> move(@RequestBody MoveRequest b) {
        if (b == null) throw new IllegalArgumentException("Say which file to move, and where.");
        return ResponseEntity.ok(nook.move(b.view, b.name, b.to));
    }

    @DeleteMapping("/file")
    public ResponseEntity<?> delete(@RequestParam String view, @RequestParam String name) {
        nook.delete(view, name);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @PostMapping("/note")
    public ResponseEntity<?> note(@RequestBody NoteRequest b) {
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

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<?> bad(IllegalArgumentException ex) { return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage())); }

    @ExceptionHandler(SolutionNotFoundException.class)
    public ResponseEntity<?> missing(SolutionNotFoundException ex) {
        return ResponseEntity.status(404).body(Map.of("error", "That file is not in the nook any more."));
    }

    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<?> failed(IllegalStateException ex) { return ResponseEntity.status(500).body(Map.of("error", ex.getMessage())); }

    public static class MoveRequest { public String view; public String name; public String to; }

    public static class NoteRequest { public String view; public String title; public String body; }
}
