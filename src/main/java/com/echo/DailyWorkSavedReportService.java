package com.echo;

import com.echo.DailyWorkSavedReportModels.SavedReport;
import com.echo.DailyWorkSavedReportModels.SavedReportDraft;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

import java.util.List;
import java.util.regex.Pattern;

/**
 * Story 6961 (Echo, Story 5653): saved Daily Work reports. The page owns what the choices mean (ParamsJson is the
 * Reports tab's own settings); this checks the shape and the sizes the table holds, and the procs refuse a second
 * report of the same name.
 */
@Service
public class DailyWorkSavedReportService {

    static final int NAME_MAX = 100;
    static final int DESCRIPTION_MAX = 1000;
    static final int PARAMS_MAX = 4000;
    private static final Pattern KEY = Pattern.compile("^[a-z0-9][a-z0-9-]{0,39}$");
    private static final ObjectMapper JSON = new ObjectMapper();

    private final DailyWorkSavedReportRepository repo;

    public DailyWorkSavedReportService(DailyWorkSavedReportRepository repo) { this.repo = repo; }

    public List<SavedReport> list() { return repo.list(); }

    /** Saves (id 0 = new) and answers the saved report. Bad input is an IllegalArgumentException; a refusal by the
     *  proc (a name already used, the report gone) a SaveRefusedException. */
    public SavedReport save(int id, SavedReportDraft draft, String user) {
        SavedReportDraft d = check(draft);
        int saved = repo.save(Math.max(id, 0), d, user);
        return repo.list().stream().filter(r -> r.id() == saved).findFirst()
            .orElseThrow(() -> new SaveRefusedException("That saved report is no longer in Echo. Nothing was saved."));
    }

    public boolean delete(int id) { return id > 0 && repo.delete(id); }

    /** Story 7023: the saved reports in a new order. Answers the list in that order. */
    public List<SavedReport> reorder(List<Integer> ids, String user) {
        if (ids == null || ids.isEmpty()) throw new IllegalArgumentException("Send the saved reports' ids in the new order.");
        if (ids.stream().anyMatch(i -> i == null || i <= 0)) throw new IllegalArgumentException("A saved report id is missing.");
        return repo.reorder(ids, user);
    }

    static SavedReportDraft check(SavedReportDraft d) {
        if (d == null) throw new IllegalArgumentException("Nothing to save.");
        String name = trim(d.name());
        if (name.isEmpty()) throw new IllegalArgumentException("Give the report a name.");
        if (name.length() > NAME_MAX) throw new IllegalArgumentException("A report name holds " + NAME_MAX + " characters at most.");
        String desc = trim(d.description());
        if (desc.length() > DESCRIPTION_MAX) throw new IllegalArgumentException("A description holds " + DESCRIPTION_MAX + " characters at most.");
        String key = trim(d.reportKey()).toLowerCase();
        if (!KEY.matcher(key).matches()) throw new IllegalArgumentException("Pick the report to save.");
        String params = trim(d.params());
        if (params.isEmpty()) params = "{}";
        if (!params.startsWith("{") || !params.endsWith("}")) throw new IllegalArgumentException("The report's choices could not be read.");
        params = withoutDates(params);
        if (params.length() > PARAMS_MAX) throw new IllegalArgumentException("The report has too many choices to save.");
        return new SavedReportDraft(name, desc.isEmpty() ? null : desc, key, params);
    }

    /** Story 6974 (Tony: "The report saves the day also. This should still be supplied by the user ... once it has a
     *  saved date ... it is of no value"): a saved report never keeps a day or dates. A ready-made range ("Last week")
     *  is not a date and stays. */
    static final List<String> DATE_KEYS = List.of("day", "from", "to", "dayRel");

    static String withoutDates(String params) {
        JsonNode n;
        try { n = JSON.readTree(params); }
        catch (RuntimeException e) { throw new IllegalArgumentException("The report's choices could not be read."); }
        if (!(n instanceof ObjectNode o)) throw new IllegalArgumentException("The report's choices could not be read.");
        if (DATE_KEYS.stream().noneMatch(o::has)) return params;
        DATE_KEYS.forEach(o::remove);
        return JSON.writeValueAsString(o);
    }

    private static String trim(String s) { return s == null ? "" : s.strip(); }
}
