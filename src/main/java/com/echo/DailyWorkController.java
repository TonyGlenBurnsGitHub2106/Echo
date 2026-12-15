package com.echo;

import com.echo.DailyWorkModels.EntryDraft;
import com.echo.DailyWorkModels.NoteDraft;
import com.echo.DailyWorkModels.Resolve;
import com.echo.DailyWorkModels.TodoOrder;
import com.echo.DailyWorkModels.ItemOrder;
import com.echo.DailyWorkModels.ItemStatus;
import com.echo.DailyWorkModels.StatusChange;   // Leonardo Story 7101
import com.echo.DailyWorkModels.ItemDraft;
import com.echo.DailyWorkModels.ItemCheck;
import com.echo.DailyWorkModels.Filter;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

/**
 * Story 6852 (Daily Work): /api/daily-work -- the work log behind Daily Work.
 * Behind the /api/** sign-in; NOT in an agent's allowed paths (agents reach /api/solutions/ only).
 *
 *   GET    /api/daily-work/lookups                    teams, contacts, kinds
 *   POST   /api/daily-work/teams     {name}           find or create
 *   POST   /api/daily-work/contacts  {name, teamId}   find or create
 *   POST   /api/daily-work/kinds     {name}           find or create
 *   GET    /api/daily-work/entries?from&to&q&contactId&teamId&followUp&top&activity
 *          (Story 6934: activity=true -- a note's day counts as well, newest activity first)
 *   GET    /api/daily-work/notes?from&to&entryIds&top   dated notes (Story 6934)
 *   GET    /api/daily-work/entries/{id}
 *   POST   /api/daily-work/entries        EntryDraft  -> {id}
 *   PUT    /api/daily-work/entries/{id}   EntryDraft  -> {id}
 *   PUT    /api/daily-work/entries/{id}/follow-up {followUp}
 *   DELETE /api/daily-work/entries/{id}
 *   POST   /api/daily-work/entries/{id}/notes {noteDate, text, itemId?}  one note (Story 6935 / 6936)
 *   POST   /api/daily-work/entries/{id}/links {url, name?}   one link, any address (Story 6954)
 *   PUT    /api/daily-work/entries/{id}/links {oldUrl, url, name?}   change one link (Story 7090)
 *   DELETE /api/daily-work/entries/{id}/links?url=            take one link off (Story 7090)
 *   Leonardo Story 7099 -- stories linked to stories, both ways:
 *   GET    /api/daily-work/entries/{id}/related                the linked stories, open first
 *   POST   /api/daily-work/entries/{id}/related {storyIds}     link one or more -> {added}
 *   DELETE /api/daily-work/entries/{id}/related/{relationId}   unlink (both stories stay)
 *   Leonardo Story 7101 -- a story's status, and soft delete (?status=deleted on GET /entries lists deleted ones):
 *   PUT    /api/daily-work/entries/{id}/status {status}        open | inprogress | done | closed (closed = resolved)
 *   POST   /api/daily-work/entries/{id}/restore                bring a deleted story back
 *   DELETE /api/daily-work/entries/{id}                        soft: hidden, every row and file kept
 *   Story 6936 -- a story's checklist, and resolving it (?status=open|resolved|all on GET /entries):
 *   PUT    /api/daily-work/entries/{id}/resolved {resolved, resolution?}
 *   GET    /api/daily-work/items?entryIds              the checklist items of those stories
 *   POST   /api/daily-work/entries/{id}/items {parentId?, title, dueDate?, day?}  -> {id}
 *   PUT    /api/daily-work/entries/{id}/items/{itemId} {title, dueDate?}       -> {id}
 *   PUT    /api/daily-work/entries/{id}/items/order {parentId?, itemIds}       -> {arranged}
 *   PUT    /api/daily-work/items/{itemId}/status {status, day?}                -> {entryId}
 *   PUT    /api/daily-work/items/{itemId}/closed-date {day}                    -> {entryId}  (Story 6954)
 *   DELETE /api/daily-work/items/{itemId}?day
 *   Story 6947: PUT /api/daily-work/entries/todo-order {entryIds}; GET /entries?sort=todo
 *   Story 6949: GET /api/daily-work/items/{itemId}; PUT /api/daily-work/items/{itemId}/check {check, result};
 *               items take detail, priority, assigneeId; status takes inprogress / blocked and withSubItems
 *
 * 400 = bad input (the message says what), 404 = no such entry, 409 = the proc refused
 * (a double tap, a contact that is gone ...; nothing was saved).
 */
@RestController
@RequestMapping("/api/daily-work")
public class DailyWorkController {

    private final DailyWorkService service;
    private final DailyWorkFileService files;   // Story 6949 (unused since Leonardo Story 7101: delete is soft, files stay)

    public DailyWorkController(DailyWorkService service, DailyWorkFileService files) { this.service = service; this.files = files; }

    @GetMapping("/lookups")
    public ResponseEntity<?> lookups() {
        return ResponseEntity.ok(service.lookups());
    }

    @PostMapping("/teams")
    public ResponseEntity<?> addTeam(@RequestBody(required = false) NameRequest req) {
        return answer(() -> service.addTeam(req == null ? null : req.name));
    }

    @PostMapping("/contacts")
    public ResponseEntity<?> addContact(@RequestBody(required = false) NameRequest req) {
        return answer(() -> service.addContact(req == null ? null : req.name, req == null ? null : req.teamId));
    }

    @PostMapping("/kinds")
    public ResponseEntity<?> addKind(@RequestBody(required = false) NameRequest req) {
        return answer(() -> service.addKind(req == null ? null : req.name));
    }

    @GetMapping("/entries")
    public ResponseEntity<?> search(
            @RequestParam(name = "from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(name = "to", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(name = "q", required = false) String q,
            @RequestParam(name = "contactId", required = false) Integer contactId,
            @RequestParam(name = "teamId", required = false) Integer teamId,
            @RequestParam(name = "followUp", defaultValue = "false") boolean followUp,
            @RequestParam(name = "top", defaultValue = "500") int top,
            @RequestParam(name = "activity", defaultValue = "false") boolean activity,
            @RequestParam(name = "status", required = false) String status,     // Story 6936: open | resolved | all
            @RequestParam(name = "sort", required = false) String sort) {       // Story 6947: todo
        return answer(() -> service.search(new Filter(from, to, q, contactId, teamId, followUp, top, activity, status, sort)));
    }

    /** Story 6934: the dated notes in a span of days and / or of the listed stories. */
    @GetMapping("/notes")
    public ResponseEntity<?> notes(
            @RequestParam(name = "from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(name = "to", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(name = "entryIds", required = false) List<Integer> entryIds,
            @RequestParam(name = "top", defaultValue = "2000") int top) {
        return answer(() -> service.searchNotes(from, to, entryIds, top));
    }

    @GetMapping("/entries/{id}")
    public ResponseEntity<?> get(@PathVariable int id) {
        return service.get(id).<ResponseEntity<?>>map(ResponseEntity::ok)
            .orElseGet(() -> ResponseEntity.status(404).body(Map.of("error", "That entry is not in Echo.")));
    }

    /**
     * Story 6958: the whole story as ONE markdown document (title, details, checklist, notes, links), for the
     * Reader's Read button: /reader/reader.html?src=/api/daily-work/entries/{id}/reader&amp;type=md&amp;md=full.
     */
    @GetMapping("/entries/{id}/reader")
    public ResponseEntity<?> reader(@PathVariable int id,
                                    @RequestParam(name = "noteId", required = false) Integer noteId) {   // Story 6959: one note
        if (noteId != null) {
            return service.readerNoteMarkdown(id, noteId).<ResponseEntity<?>>map(md -> ResponseEntity.ok()
                    .contentType(new org.springframework.http.MediaType("text", "markdown", java.nio.charset.StandardCharsets.UTF_8))
                    .body(md))
                .orElseGet(() -> ResponseEntity.status(404).body(Map.of("error", "That note is not on the story.")));
        }
        return service.readerMarkdown(id).<ResponseEntity<?>>map(md -> ResponseEntity.ok()
                .contentType(new org.springframework.http.MediaType("text", "markdown", java.nio.charset.StandardCharsets.UTF_8))
                .body(md))
            .orElseGet(() -> ResponseEntity.status(404).body(Map.of("error", "That story is not in Echo.")));
    }

    @PostMapping("/entries")
    public ResponseEntity<?> create(@RequestBody(required = false) EntryDraft draft) {
        return answer(() -> Map.of("id", service.save(0, draft, user())));
    }

    @PutMapping("/entries/{id}")
    public ResponseEntity<?> update(@PathVariable int id, @RequestBody(required = false) EntryDraft draft) {
        if (id <= 0) return ResponseEntity.badRequest().body(Map.of("error", "invalid id"));
        return answer(() -> Map.of("id", service.save(id, draft, user())));
    }

    @PutMapping("/entries/{id}/follow-up")
    public ResponseEntity<?> followUp(@PathVariable int id, @RequestBody(required = false) FollowUpRequest req) {
        if (req == null || req.followUp == null)
            return ResponseEntity.badRequest().body(Map.of("error", "followUp is required"));
        if (!service.setFollowUp(id, req.followUp, user()))
            return ResponseEntity.status(404).body(Map.of("error", "That entry is not in Echo."));
        return ResponseEntity.ok(Map.of("ok", true));
    }

    /** Story 6935: add one dated note to a story (the Note modal), body {noteDate, text}. */
    @PostMapping("/entries/{id}/notes")
    public ResponseEntity<?> addNote(@PathVariable int id, @RequestBody(required = false) NoteDraft draft) {
        if (id <= 0) return ResponseEntity.badRequest().body(Map.of("error", "invalid id"));
        return answer(() -> Map.of("id", service.addNote(id, draft, user())));
    }

    /** Story 6954: add one link to a story (the Links tab's + Add link), body {url, name}. Any address. */
    @PostMapping("/entries/{id}/links")
    public ResponseEntity<?> addLink(@PathVariable int id, @RequestBody(required = false) DailyWorkModels.WebLink link) {
        if (id <= 0) return ResponseEntity.badRequest().body(Map.of("error", "invalid id"));
        return answer(() -> Map.of("id", service.addLink(id, link, user())));
    }

    /** Story 7090: change one link on a story, body {oldUrl, url, name}. The link is known by its old address. */
    @PutMapping("/entries/{id}/links")
    public ResponseEntity<?> updateLink(@PathVariable int id, @RequestBody(required = false) LinkChange req) {
        return linkAnswer(() -> service.updateLink(id, req == null ? null : req.oldUrl(),
            req == null ? null : new DailyWorkModels.WebLink(req.url(), req.name()), user()));
    }

    /** Story 7090: take one link off a story (the page asks first), ?url=the link's address. */
    @DeleteMapping("/entries/{id}/links")
    public ResponseEntity<?> deleteLink(@PathVariable int id, @RequestParam(name = "url", required = false) String url) {
        return linkAnswer(() -> service.deleteLink(id, url, user()));
    }

    private ResponseEntity<?> linkAnswer(Supplier<Boolean> work) {   // Story 7090
        try {
            if (!work.get()) return ResponseEntity.status(404).body(Map.of("error", "That link is no longer on the story."));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        } catch (SaveRefusedException ex) {
            return ResponseEntity.status(409).body(Map.of("error", ex.getMessage()));
        }
        return ResponseEntity.ok(Map.of("ok", true));
    }

    /** Story 7090: the body of PUT /entries/{id}/links. */
    public record LinkChange(String oldUrl, String url, String name) { }

    // ---- Leonardo Story 7099: stories linked to stories (a link goes both ways) ------------------

    /** The stories linked to this one, open first. */
    @GetMapping("/entries/{id}/related")
    public ResponseEntity<?> related(@PathVariable int id) {
        return answer(() -> service.listRelated(id));
    }

    /** Link this story to one or more others, body {storyIds: [12, 30]} -> {added}. Already linked ones are passed over. */
    @PostMapping("/entries/{id}/related")
    public ResponseEntity<?> addRelated(@PathVariable int id, @RequestBody(required = false) DailyWorkModels.RelatedAdd req) {
        return answer(() -> Map.of("added", service.addRelated(id, req, user())));
    }

    /** Unlink two stories (the page asks first). Both stories stay. */
    @DeleteMapping("/entries/{id}/related/{relationId}")
    public ResponseEntity<?> deleteRelated(@PathVariable int id, @PathVariable int relationId) {
        try {
            if (!service.deleteRelated(id, relationId))
                return ResponseEntity.status(404).body(Map.of("error", "Those stories are no longer linked."));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        }
        return ResponseEntity.ok(Map.of("ok", true));
    }

    /** Story 6949: change one note, body {noteDate, text}. */
    @PutMapping("/notes/{noteId}")
    public ResponseEntity<?> updateNote(@PathVariable int noteId, @RequestBody(required = false) NoteDraft draft) {
        try {
            if (!service.updateNote(noteId, draft, user()))
                return ResponseEntity.status(404).body(Map.of("error", "That note is no longer in Echo."));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        } catch (SaveRefusedException ex) {
            return ResponseEntity.status(409).body(Map.of("error", ex.getMessage()));
        }
        return ResponseEntity.ok(Map.of("ok", true));
    }

    /** Story 6949: delete one note (the page asks first). */
    @DeleteMapping("/notes/{noteId}")
    public ResponseEntity<?> deleteNote(@PathVariable int noteId) {
        try {
            if (!service.deleteNote(noteId, user()))
                return ResponseEntity.status(404).body(Map.of("error", "That note is no longer in Echo."));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        } catch (SaveRefusedException ex) {
            return ResponseEntity.status(409).body(Map.of("error", ex.getMessage()));
        }
        return ResponseEntity.ok(Map.of("ok", true));
    }

    // ---- Story 6936: resolve, and the story's checklist ----------------------------------------

    /** Resolve a story (body {resolved: true, resolution: "optional line"}) or reopen it ({resolved: false}). */
    @PutMapping("/entries/{id}/resolved")
    public ResponseEntity<?> resolve(@PathVariable int id, @RequestBody(required = false) Resolve req) {
        if (req == null || req.resolved() == null)
            return ResponseEntity.badRequest().body(Map.of("error", "resolved is required"));
        try {
            if (!service.setResolved(id, req.resolved(), req.resolution(), user()))
                return ResponseEntity.status(404).body(Map.of("error", "That entry is not in Echo."));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        } catch (SaveRefusedException ex) {
            return ResponseEntity.status(409).body(Map.of("error", ex.getMessage()));
        }
        return ResponseEntity.ok(Map.of("ok", true));
    }

    /** Story 6947: the To Do tab's standing order of stories (body {entryIds}). */
    @PutMapping("/entries/todo-order")
    public ResponseEntity<?> todoOrder(@RequestBody(required = false) TodoOrder order) {
        return answer(() -> Map.of("arranged", service.arrangeTodo(order, user())));
    }

    /** The checklist items of the listed stories, in order; the page builds the tree from parentId. */
    @GetMapping("/items")
    public ResponseEntity<?> items(@RequestParam(name = "entryIds", required = false) List<Integer> entryIds) {
        return answer(() -> service.listItems(entryIds));
    }

    /** Add a checklist item to a story (body {parentId?, title, dueDate?, day?}). */
    @PostMapping("/entries/{id}/items")
    public ResponseEntity<?> addItem(@PathVariable int id, @RequestBody(required = false) ItemDraft draft) {
        if (id <= 0) return ResponseEntity.badRequest().body(Map.of("error", "invalid id"));
        return answer(() -> Map.of("id", service.saveItem(id, 0, draft, user())));
    }

    /** Change a checklist item's title or due day (body {title, dueDate?}). */
    @PutMapping("/entries/{id}/items/{itemId}")
    public ResponseEntity<?> editItem(@PathVariable int id, @PathVariable int itemId, @RequestBody(required = false) ItemDraft draft) {
        if (id <= 0 || itemId <= 0) return ResponseEntity.badRequest().body(Map.of("error", "invalid id"));
        return answer(() -> Map.of("id", service.saveItem(id, itemId, draft, user())));
    }

    /** Put one level of a story's checklist in order (body {parentId?, itemIds}). */
    @PutMapping("/entries/{id}/items/order")
    public ResponseEntity<?> arrangeItems(@PathVariable int id, @RequestBody(required = false) ItemOrder order) {
        return answer(() -> Map.of("arranged", service.arrangeItems(id, order, user())));
    }

    /** Story 6949: one checklist item, whole (its full detail). */
    @GetMapping("/items/{itemId}")
    public ResponseEntity<?> item(@PathVariable int itemId) {
        return service.getItem(itemId).<ResponseEntity<?>>map(ResponseEntity::ok)
            .orElseGet(() -> ResponseEntity.status(404).body(Map.of("error", "That action item is not in Echo.")));   // Story 6981: was "checklist item"
    }

    /** Story 6949: set one check (body {check: reviewed | qa | automated, result: pass | fail | done | wontdo | null}). */
    @PutMapping("/items/{itemId}/check")
    public ResponseEntity<?> itemCheck(@PathVariable int itemId, @RequestBody(required = false) ItemCheck check) {
        try {
            if (!service.setItemCheck(itemId, check, user()))
                return ResponseEntity.status(404).body(Map.of("error", "That action item is not in Echo."));   // Story 6981
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        } catch (SaveRefusedException ex) {
            return ResponseEntity.status(409).body(Map.of("error", ex.getMessage()));
        }
        return ResponseEntity.ok(Map.of("ok", true));
    }

    /** Tick, untick or skip a checklist item (body {status: done | open | skipped, day?}). */
    @PutMapping("/items/{itemId}/status")
    public ResponseEntity<?> itemStatus(@PathVariable int itemId, @RequestBody(required = false) ItemStatus status) {
        return answer(() -> Map.of("entryId", service.setItemStatus(itemId, status, user())));
    }

    /** Story 6954: change the day a done or skipped item was closed (body {day}). */
    @PutMapping("/items/{itemId}/closed-date")
    public ResponseEntity<?> itemClosedDate(@PathVariable int itemId, @RequestBody(required = false) DailyWorkModels.ItemClosedDate body) {
        return answer(() -> Map.of("entryId", service.setItemCompletedDate(itemId, body == null ? null : body.day(), user())));
    }

    /** Delete a checklist item and its sub-items (?day= the page's today, for the parent that follows). */
    @DeleteMapping("/items/{itemId}")
    public ResponseEntity<?> deleteItem(@PathVariable int itemId,
            @RequestParam(name = "day", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate day) {
        try {
            if (!service.deleteItem(itemId, day, user()))
                return ResponseEntity.status(404).body(Map.of("error", "That action item is not in Echo."));   // Story 6981
        } catch (SaveRefusedException ex) {
            return ResponseEntity.status(409).body(Map.of("error", ex.getMessage()));
        }
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @DeleteMapping("/entries/{id}")
    public ResponseEntity<?> delete(@PathVariable int id) {
        // Leonardo Story 7101: a soft delete. Every row and every file's bytes stay, so Restore brings it all back.
        // (Story 6949 moved the files' bytes to the trash here; nothing is moved now.)
        if (!service.delete(id, user()))
            return ResponseEntity.status(404).body(Map.of("error", "That entry is not in Echo."));
        return ResponseEntity.ok(Map.of("ok", true));
    }

    /** Leonardo Story 7101: bring a deleted story back, with everything under it. */
    @PostMapping("/entries/{id}/restore")
    public ResponseEntity<?> restore(@PathVariable int id) {
        if (!service.restore(id, user()))
            return ResponseEntity.status(404).body(Map.of("error", "That story is not in Deleted stories."));
        return ResponseEntity.ok(Map.of("ok", true));
    }

    /** Leonardo Story 7101: set a story's status (body {status: open | inprogress | done | closed}). */
    @PutMapping("/entries/{id}/status")
    public ResponseEntity<?> status(@PathVariable int id, @RequestBody(required = false) StatusChange req) {
        try {
            if (!service.setStatus(id, req == null ? null : req.status(), user()))
                return ResponseEntity.status(404).body(Map.of("error", "That entry is not in Echo."));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        } catch (SaveRefusedException ex) {
            return ResponseEntity.status(409).body(Map.of("error", ex.getMessage()));
        }
        return ResponseEntity.ok(Map.of("ok", true));
    }

    // ---- helpers ---------------------------------------------------------------------------

    private static ResponseEntity<?> answer(Supplier<Object> work) {
        try {
            return ResponseEntity.ok(work.get());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        } catch (SaveRefusedException ex) {
            return ResponseEntity.status(409).body(Map.of("error", ex.getMessage()));
        }
    }

    /** Who wrote it: the signed-in user's name ("service" for the house key). */
    static String user() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String name = auth == null ? null : auth.getName();
        return name == null || name.isBlank() || "anonymousUser".equals(name) ? null : name;
    }

    public static class NameRequest {
        public String name;
        public Integer teamId;
    }

    public static class FollowUpRequest {
        public Boolean followUp;
    }
}
