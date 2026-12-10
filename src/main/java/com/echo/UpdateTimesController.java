package com.echo;

import com.echo.UpdateRunModels.Run;
import com.echo.UpdateRunModels.Step;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Settings -> Update Times (Leonardo Story 7045, Echo Story 5653). Tony: "I would like a UI page in echo that allows me
 * to see the times and such myself."
 *
 *   GET /api/system/update/runs?offset=0&pageSize=50&lastN=10
 *       {total, offset, pageSize, runs: [run with its steps], averages: [where the time goes over the last lastN]}
 *
 * Signed in. /api/system/ is fenced off from every API client (ApiClientPathFence), so no agent reads it.
 */
@RestController
public class UpdateTimesController {

    static final int DEFAULT_PAGE = 50;
    static final int MAX_PAGE = 200;
    static final int DEFAULT_LAST_N = 10;

    private final UpdateRunRepository repo;

    public UpdateTimesController(UpdateRunRepository repo) { this.repo = repo; }

    @GetMapping("/api/system/update/runs")
    public Map<String, Object> runs(@RequestParam(defaultValue = "0") int offset,
                                    @RequestParam(defaultValue = "" + DEFAULT_PAGE) int pageSize,
                                    @RequestParam(defaultValue = "" + DEFAULT_LAST_N) int lastN) {
        int off = Math.max(0, offset);
        int size = pageSize < 1 || pageSize > MAX_PAGE ? DEFAULT_PAGE : pageSize;
        int last = lastN < 1 || lastN > 100 ? DEFAULT_LAST_N : lastN;

        List<Run> page = repo.list(off, size);
        Map<Integer, List<Step>> byRun = new LinkedHashMap<>();
        for (Step s : repo.stepsForPage(off, size)) byRun.computeIfAbsent(s.runId(), k -> new ArrayList<>()).add(s);
        List<Run> runs = page.stream().map(r -> r.withSteps(byRun.getOrDefault(r.id(), List.of()))).toList();

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("total", runs.isEmpty() ? 0 : runs.get(0).totalCount());
        out.put("offset", off);
        out.put("pageSize", size);
        out.put("lastN", last);
        out.put("runs", runs);
        out.put("averages", repo.averages(last));
        return out;
    }
}
