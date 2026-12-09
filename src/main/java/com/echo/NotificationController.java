package com.echo;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * Story 7043 (Echo, Story 5653): notifications, the way Leonardo has them (the same NAME and paths as
 * LeonardoWeb's NotificationController, Echo's own code). A notification is a Markdown file in the Reading Nook's
 * Notifications nook; while it is there it is unread. The main menu and any Quick Launch tile whose address
 * names "notification" show the count (quick-launch.js polls /unread-count, as in Leonardo).
 *
 *   POST /api/notifications                {title, body, source}   drop one; answers {ok, name, view}
 *   GET  /api/notifications/unread-count                           {count}
 *   POST /api/notifications/mark-all-read                          every notification to Archive; {ok, moved}
 *
 * Scripts that run while Echo is stopped (Update Echo) write the file themselves: scripts\EchoCommon.ps1
 * Write-EchoNotification, the same shape as write() here.
 */
@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final ReadingNookService nook;

    public NotificationController(ReadingNookService nook) { this.nook = nook; }

    @PostMapping
    public ResponseEntity<?> log(@RequestBody(required = false) Map<String, Object> body) {
        if (body == null) throw new IllegalArgumentException("A title is required.");
        String source = str(body.get("source"));
        ReadingNookService.NookFile f = nook.write("notifications", str(body.get("title")), str(body.get("body")),
            source == null || source.isBlank() ? "Echo" : source);
        return ResponseEntity.ok(Map.of("ok", true, "name", f.name(), "view", "notifications"));
    }

    @GetMapping("/unread-count")
    public ResponseEntity<?> unreadCount() { return ResponseEntity.ok(Map.of("count", nook.count("notifications"))); }

    @PostMapping("/mark-all-read")
    public ResponseEntity<?> markAllRead() {
        return ResponseEntity.ok(Map.of("ok", true, "moved", nook.archiveAll("notifications")));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<?> bad(IllegalArgumentException ex) { return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage())); }

    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<?> failed(IllegalStateException ex) { return ResponseEntity.status(500).body(Map.of("error", ex.getMessage())); }

    private static String str(Object o) { return o == null ? null : o.toString(); }
}
