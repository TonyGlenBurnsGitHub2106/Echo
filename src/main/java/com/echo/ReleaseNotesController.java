package com.echo;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Story 7015 (Echo, 2026-12-08): the release notes, for the main menu's "What's new in Echo" and the Release
 * Notes page.
 *
 *   GET /api/system/release-notes   {current, previous, since, versions:[{version, date, notes[]}]} (signed in)
 *
 * current = the version running, previous = the version that ran before it here (what the last update came from;
 * "" when not known), since = when the current one first ran here. The page decides which notes are new to the
 * person from the version they last read (view state echo.releaseNotes.read) or, before they have read any, from
 * previous. Under /api/system/, so no API client (agent) reaches it (ApiClientPathFence).
 */
@RestController
public class ReleaseNotesController {

    private final ReleaseNotes notes = ReleaseNotes.load();
    private final VersionHistory history;

    public ReleaseNotesController(VersionHistory history) { this.history = history; }

    @GetMapping("/api/system/release-notes")
    public Map<String, Object> releaseNotes() {
        String current = VersionHistory.runningVersion(notes);
        Map<String, Object> prev = history.previous(current);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("current", current);
        m.put("previous", prev == null ? "" : String.valueOf(prev.get("version")));
        m.put("since", history.since(current));
        List<Map<String, Object>> versions = notes.versions().stream().map(ReleaseNotes.Version::toMap).toList();
        m.put("versions", versions);
        return m;
    }
}
