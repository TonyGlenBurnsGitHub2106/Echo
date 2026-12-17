package com.echo;

import com.echo.MeetingModels.FromStoriesRequest;
import com.echo.MeetingModels.Meeting;
import com.echo.MeetingModels.MeetingDraft;
import com.echo.MeetingModels.RatingRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.function.Supplier;

/**
 * Leonardo Story 7114 (Echo, Story 5653): Daily Work's Meetings tab.
 *
 *   GET    /api/daily-work/meetings?q=&from=&to=&when=&typeId=&teamId=&entryId=&cancelled=&deleted=&notes=&top=
 *              find meetings. when: all (default) | upcoming (today on) | past | held (not cancelled, today or before:
 *              what counts as work done). cancelled=false leaves cancelled ones out. deleted=true lists only deleted
 *              ones. notes=true sends the whole notes (else the first 300 characters, notesCut true). "M-12" alone
 *              finds meeting 12.
 *   GET    /api/daily-work/meetings/{id}                one meeting with its whole notes (a deleted one too)
 *   POST   /api/daily-work/meetings                     a new meeting (MeetingDraft); answers it
 *   PUT    /api/daily-work/meetings/{id}                the same body; changes one; answers it
 *   PUT    /api/daily-work/meetings/{id}/rating         {rating}: 1 to 5, or null for none; answers it
 *   DELETE /api/daily-work/meetings/{id}                soft delete
 *   POST   /api/daily-work/meetings/{id}/restore        bring a deleted one back
 *   GET    /api/daily-work/meetings/types               the kinds of meeting
 *   POST   /api/daily-work/meetings/types               {name}: find or make one; answers {id, name}
 *   GET    /api/daily-work/meetings/story-candidates?q= stories to bring in (with no q: kind or title says meet)
 *   POST   /api/daily-work/meetings/from-stories        {entryIds, typeId?, perDay?}: make each story into meetings
 *              and soft-delete it; answers {meetingIds, storiesMoved, refused}
 *
 * Under /api/daily-work/, so an agent key that allows Daily Work reaches it too (Story 7060: Echo's users have full
 * rights to every vertical). Its reference for agents is the echo-daily-work skill.
 */
@RestController
@RequestMapping("/api/daily-work/meetings")
public class MeetingController {

    private final MeetingService service;

    public MeetingController(MeetingService service) { this.service = service; }

    private static String user() { return DailyWorkController.user(); }

    @GetMapping
    public ResponseEntity<?> search(@RequestParam(name = "q", required = false) String q,
                                    @RequestParam(name = "from", required = false) String from,
                                    @RequestParam(name = "to", required = false) String to,
                                    @RequestParam(name = "when", required = false) String when,
                                    @RequestParam(name = "typeId", required = false) Integer typeId,
                                    @RequestParam(name = "teamId", required = false) Integer teamId,
                                    @RequestParam(name = "entryId", required = false) Integer entryId,
                                    @RequestParam(name = "cancelled", required = false) Boolean cancelled,
                                    @RequestParam(name = "deleted", required = false) Boolean deleted,
                                    @RequestParam(name = "notes", required = false) Boolean notes,
                                    @RequestParam(name = "top", required = false) Integer top) {
        return answer(() -> service.search(q, from, to, when, typeId, teamId, entryId, cancelled, deleted, notes, top));
    }

    @GetMapping("/{id:\\d+}")
    public ResponseEntity<?> get(@PathVariable int id) {
        Meeting m = service.get(id);
        return m == null ? gone() : ResponseEntity.ok(m);
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody(required = false) MeetingDraft draft) {
        return answer(() -> service.save(0, draft, user()));
    }

    @PutMapping("/{id:\\d+}")
    public ResponseEntity<?> update(@PathVariable int id, @RequestBody(required = false) MeetingDraft draft) {
        return answer(() -> service.save(id, draft, user()));
    }

    @PutMapping("/{id:\\d+}/rating")
    public ResponseEntity<?> rating(@PathVariable int id, @RequestBody(required = false) RatingRequest req) {
        return answerOrGone(() -> service.setRating(id, req == null ? null : req.rating(), user()));
    }

    @DeleteMapping("/{id:\\d+}")
    public ResponseEntity<?> delete(@PathVariable int id) {
        return answerOrGone(() -> service.delete(id, user()) ? Map.of("ok", true) : null);
    }

    @PostMapping("/{id:\\d+}/restore")
    public ResponseEntity<?> restore(@PathVariable int id) {
        return answerOrGone(() -> service.restore(id, user()) ? Map.of("ok", true) : null);
    }

    @GetMapping("/types")
    public ResponseEntity<?> types() { return ResponseEntity.ok(service.types()); }

    @PostMapping("/types")
    public ResponseEntity<?> addType(@RequestBody(required = false) DailyWorkController.NameRequest req) {
        return answer(() -> service.addType(req == null ? null : req.name, user()));
    }

    @GetMapping("/story-candidates")
    public ResponseEntity<?> storyCandidates(@RequestParam(name = "q", required = false) String q) {
        return answer(() -> service.storyCandidates(q));
    }

    @PostMapping("/from-stories")
    public ResponseEntity<?> fromStories(@RequestBody(required = false) FromStoriesRequest req) {
        return answer(() -> service.fromStories(req, user()));
    }

    // ---- answers -----------------------------------------------------------------------------------------------------

    private static ResponseEntity<?> gone() {
        return ResponseEntity.status(404).body(Map.of("error", "That meeting is no longer in Echo."));
    }

    private static ResponseEntity<?> answer(Supplier<Object> work) {
        try {
            return ResponseEntity.ok(work.get());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        } catch (SaveRefusedException ex) {
            return ResponseEntity.status(409).body(Map.of("error", ex.getMessage()));
        }
    }

    /** As answer, but a null result (the meeting is gone) is a 404. */
    private static ResponseEntity<?> answerOrGone(Supplier<Object> work) {
        try {
            Object v = work.get();
            return v == null ? gone() : ResponseEntity.ok(v);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        } catch (SaveRefusedException ex) {
            return ResponseEntity.status(409).body(Map.of("error", ex.getMessage()));
        }
    }
}
