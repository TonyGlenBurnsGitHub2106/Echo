package com.echo;

import com.echo.ReviewModels.Detail;
import com.echo.ReviewModels.FindingDraft;
import com.echo.ReviewModels.KindDraft;
import com.echo.ReviewModels.LinkDraft;
import com.echo.ReviewModels.Review;
import com.echo.ReviewModels.ReviewDraft;
import com.echo.ReviewModels.RoundDraft;
import com.echo.ReviewModels.StatusRequest;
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
 * Story 7051 (Echo, Story 5653): Reviews.
 *
 *   GET    /api/reviews?q=&status=&contactId=&kindId=&top=   find reviews (status: active (default) | open | changes |
 *                                                            approved | closed | all; "R-12" alone finds review 12)
 *   GET    /api/reviews/story/{entryId}                      Story 7061: the reviews tied to Daily Work story W-{entryId}
 *   GET    /api/reviews/{id}                                 the review page: {review, rounds, findings, links}
 *   POST   /api/reviews                                      a new review (ReviewDraft); answers it
 *   PUT    /api/reviews/{id}                                 the same body; changes one; answers it
 *   PUT    /api/reviews/{id}/status                          {status}: open | changes | approved | closed
 *   DELETE /api/reviews/{id}                                 with its rounds, findings and links (the page asks twice)
 *   GET    /api/reviews/{id}/related                         reviews of the same subject, person or area, with why
 *   POST   /api/reviews/{id}/rounds                          {roundDate?, summary?} the next round; the last round's
 *                                                            open findings come with it; answers the review page
 *   PUT    /api/reviews/rounds/{roundId}                     {roundDate, verdict, summary}
 *   DELETE /api/reviews/rounds/{roundId}                     the last round only
 *   POST   /api/reviews/rounds/{roundId}/findings            a new finding (FindingDraft); answers it
 *   PUT    /api/reviews/findings/{id}                        changes one; answers it
 *   PUT    /api/reviews/findings/{id}/status                 {status}: open | fixed | wontfix | disputed
 *   DELETE /api/reviews/findings/{id}
 *   GET    /api/reviews/findings?q=&status=&severity=&contactId=&top=   findings across every review
 *   POST   /api/reviews/{id}/links                           {url, name?}; answers the review's links
 *   DELETE /api/reviews/links/{linkId}
 *   GET    /api/reviews/kinds                                the kinds of review and their round templates
 *   POST   /api/reviews/kinds  /  PUT /api/reviews/kinds/{id} {name, roundTemplate, active}
 *
 * Signed-in people, and (Story 7060, Tony 2026-12-10: "Echo lives on his server ... He should have full rights") an agent
 * whose key allows /api/reviews/. The agent's reference is its echo-reviews skill (agent-skills), as Daily Work's is
 * echo-daily-work; neither is in the Solutions contract (api-spec.md).
 */
@RestController
@RequestMapping("/api/reviews")
public class ReviewController {

    private final ReviewService service;
    private final ReviewFileService files;   // Story 7091: a deleted review's files go to the trash

    public ReviewController(ReviewService service, ReviewFileService files) { this.service = service; this.files = files; }

    private static String user() { return DailyWorkController.user(); }

    // ---- reviews -----------------------------------------------------------------------------------------------------

    @GetMapping
    public ResponseEntity<?> search(@RequestParam(name = "q", required = false) String q,
                                    @RequestParam(name = "status", required = false) String status,
                                    @RequestParam(name = "contactId", required = false) Integer contactId,
                                    @RequestParam(name = "kindId", required = false) Integer kindId,
                                    @RequestParam(name = "top", defaultValue = "500") int top) {
        return answer(() -> service.search(q, status, contactId, kindId, top));
    }

    @GetMapping("/story/{entryId:\\d+}")
    public ResponseEntity<?> forStory(@PathVariable int entryId) {
        return answer(() -> service.forStory(entryId));
    }

    @GetMapping("/{id:\\d+}")
    public ResponseEntity<?> get(@PathVariable int id) {
        Detail d = service.detail(id);
        return d == null ? gone() : ResponseEntity.ok(d);
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody(required = false) ReviewDraft draft) {
        return answer(() -> service.save(0, draft, user()));
    }

    @PutMapping("/{id:\\d+}")
    public ResponseEntity<?> update(@PathVariable int id, @RequestBody(required = false) ReviewDraft draft) {
        return answer(() -> service.save(id, draft, user()));
    }

    @PutMapping("/{id:\\d+}/status")
    public ResponseEntity<?> status(@PathVariable int id, @RequestBody(required = false) StatusRequest req) {
        return answerOrGone(() -> service.setStatus(id, req == null ? null : req.status(), user()));
    }

    @DeleteMapping("/{id:\\d+}")
    public ResponseEntity<?> delete(@PathVariable int id) {
        // Story 7091: where its files' bytes are, read before the rows go; moved to the trash after
        java.util.List<String[]> bytes = files.bytesOf(id);
        if (!service.delete(id)) return gone();
        files.trash(bytes);
        return ResponseEntity.ok(Map.of("ok", true));
    }

    @GetMapping("/{id:\\d+}/related")
    public ResponseEntity<?> related(@PathVariable int id) { return ResponseEntity.ok(service.related(id)); }

    // ---- rounds ------------------------------------------------------------------------------------------------------

    @PostMapping("/{id:\\d+}/rounds")
    public ResponseEntity<?> startRound(@PathVariable int id, @RequestBody(required = false) RoundDraft draft) {
        return answerOrGone(() -> service.startRound(id, draft, user()));
    }

    @PutMapping("/rounds/{roundId:\\d+}")
    public ResponseEntity<?> saveRound(@PathVariable int roundId, @RequestBody(required = false) RoundDraft draft) {
        return answerOrGone(() -> service.saveRound(roundId, draft, user()) ? Map.of("ok", true) : null);
    }

    @DeleteMapping("/rounds/{roundId:\\d+}")
    public ResponseEntity<?> deleteRound(@PathVariable int roundId) {
        return answerOrGone(() -> service.deleteRound(roundId, user()) ? Map.of("ok", true) : null);
    }

    // ---- findings ----------------------------------------------------------------------------------------------------

    @PostMapping("/rounds/{roundId:\\d+}/findings")
    public ResponseEntity<?> addFinding(@PathVariable int roundId, @RequestBody(required = false) FindingDraft draft) {
        return answer(() -> Map.of("id", service.saveFinding(0, roundId, draft, user())));
    }

    @PutMapping("/findings/{id:\\d+}")
    public ResponseEntity<?> saveFinding(@PathVariable int id, @RequestBody(required = false) FindingDraft draft) {
        return answer(() -> Map.of("id", service.saveFinding(id, 0, draft, user())));
    }

    @PutMapping("/findings/{id:\\d+}/status")
    public ResponseEntity<?> findingStatus(@PathVariable int id, @RequestBody(required = false) StatusRequest req) {
        return answerOrGone(() -> service.setFindingStatus(id, req == null ? null : req.status(), user()) ? Map.of("ok", true) : null);
    }

    @DeleteMapping("/findings/{id:\\d+}")
    public ResponseEntity<?> deleteFinding(@PathVariable int id) {
        return answerOrGone(() -> service.deleteFinding(id, user()) ? Map.of("ok", true) : null);
    }

    @GetMapping("/findings")
    public ResponseEntity<?> searchFindings(@RequestParam(name = "q", required = false) String q,
                                            @RequestParam(name = "status", required = false) String status,
                                            @RequestParam(name = "severity", required = false) String severity,
                                            @RequestParam(name = "contactId", required = false) Integer contactId,
                                            @RequestParam(name = "top", defaultValue = "500") int top) {
        return answer(() -> service.searchFindings(q, status, severity, contactId, top));
    }

    // ---- links -------------------------------------------------------------------------------------------------------

    @PostMapping("/{id:\\d+}/links")
    public ResponseEntity<?> addLink(@PathVariable int id, @RequestBody(required = false) LinkDraft draft) {
        return answer(() -> service.addLink(id, draft, user()));
    }

    @DeleteMapping("/links/{linkId:\\d+}")
    public ResponseEntity<?> deleteLink(@PathVariable int linkId) {
        return service.deleteLink(linkId) ? ResponseEntity.ok(Map.of("ok", true)) : gone();
    }

    // ---- kinds -------------------------------------------------------------------------------------------------------

    @GetMapping("/kinds")
    public ResponseEntity<?> kinds() { return ResponseEntity.ok(service.kinds()); }

    @PostMapping("/kinds")
    public ResponseEntity<?> addKind(@RequestBody(required = false) KindDraft draft) {
        return answer(() -> service.saveKind(0, draft, user()));
    }

    @PutMapping("/kinds/{id:\\d+}")
    public ResponseEntity<?> saveKind(@PathVariable int id, @RequestBody(required = false) KindDraft draft) {
        return answer(() -> service.saveKind(id, draft, user()));
    }

    // ---- answers -----------------------------------------------------------------------------------------------------

    private static ResponseEntity<?> gone() {
        return ResponseEntity.status(404).body(Map.of("error", "That is no longer in Echo."));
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

    /** As answer, but a null result (the record is gone) is a 404. */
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
