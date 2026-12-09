package com.echo;

import com.echo.DailyWorkSavedReportModels.SavedReportDraft;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.function.Supplier;

/**
 * Story 6961 (Echo, Story 5653): the Saved Reports tab of Daily Work.
 *
 *   GET    /api/daily-work/saved-reports              every saved report, in order
 *   POST   /api/daily-work/saved-reports              {name, description?, reportKey, params}   a new one; answers it
 *   PUT    /api/daily-work/saved-reports/{id}         the same body; changes one; answers it
 *   DELETE /api/daily-work/saved-reports/{id}         deletes one (the page asks first)
 *   PUT    /api/daily-work/saved-reports/order        {ids} the new order, first shown first; answers the list (Story 7023)
 *
 * Signed-in people only; an API client is fenced out like the rest of /api/daily-work.
 */
@RestController
@RequestMapping("/api/daily-work/saved-reports")
public class DailyWorkSavedReportController {

    private final DailyWorkSavedReportService service;

    public DailyWorkSavedReportController(DailyWorkSavedReportService service) { this.service = service; }

    @GetMapping
    public ResponseEntity<?> list() { return ResponseEntity.ok(service.list()); }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody(required = false) SavedReportDraft draft) {
        return answer(() -> service.save(0, draft, DailyWorkController.user()));
    }

    @PutMapping("/{id:\\d+}")
    public ResponseEntity<?> update(@PathVariable int id, @RequestBody(required = false) SavedReportDraft draft) {
        return answer(() -> service.save(id, draft, DailyWorkController.user()));
    }

    /** Story 7023: PUT /api/daily-work/saved-reports/order {ids: [3, 1, 2]}, first shown first. Answers the list. */
    @PutMapping("/order")
    public ResponseEntity<?> reorder(@RequestBody(required = false) OrderRequest req) {
        return answer(() -> service.reorder(req == null ? null : req.ids, DailyWorkController.user()));
    }

    public static class OrderRequest { public java.util.List<Integer> ids; }

    @DeleteMapping("/{id:\\d+}")
    public ResponseEntity<?> delete(@PathVariable int id) {
        if (!service.delete(id)) return ResponseEntity.status(404).body(Map.of("error", "That saved report is no longer in Echo."));
        return ResponseEntity.ok(Map.of("ok", true));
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
}
