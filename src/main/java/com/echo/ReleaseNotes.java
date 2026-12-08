package com.echo;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Story 7015 (Echo, 2026-12-08): the release notes that travel inside the program (classpath
 * release-notes.md), read once. Tony: "Need release notes that stay on the system and show in an expand
 * that defaults to collapsed, so the user can see what updates they just got."
 *
 * The file is one section per version, newest first:
 *     ## 1.35.0 (2026-12-08)
 *     - a change, in the words of someone who uses Echo
 * Anything that is not a section heading or a "- " line (the title, comments, blank lines) is ignored.
 */
public final class ReleaseNotes {

    public static final String RESOURCE = "/release-notes.md";

    private static final Pattern HEADING = Pattern.compile("^##\\s+(\\d+(?:\\.\\d+)*)\\s*(?:\\((\\d{4}-\\d{2}-\\d{2})\\))?\\s*$");
    private static final Pattern VERSION = Pattern.compile("^\\d+(?:\\.\\d+)*$");

    /** One version's notes. */
    public record Version(String version, String date, List<String> notes) {
        public Map<String, Object> toMap() {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("version", version);
            m.put("date", date == null ? "" : date);
            m.put("notes", notes);
            return m;
        }
    }

    private final List<Version> versions;

    private ReleaseNotes(List<Version> versions) { this.versions = versions; }

    /** The notes shipped in this program; none when the file is missing (never an error). */
    public static ReleaseNotes load() {
        try (InputStream in = ReleaseNotes.class.getResourceAsStream(RESOURCE)) {
            if (in == null) return parse("");
            return parse(new String(in.readAllBytes(), StandardCharsets.UTF_8));
        } catch (IOException ex) {
            return parse("");
        }
    }

    public static ReleaseNotes parse(String text) {
        List<Version> out = new ArrayList<>();
        String version = null, date = null;
        List<String> notes = null;
        boolean inComment = false;
        for (String raw : String.valueOf(text == null ? "" : text).split("\\r?\\n")) {
            String line = raw.trim();
            if (inComment) { if (line.contains("-->")) inComment = false; continue; }
            if (line.startsWith("<!--")) { inComment = !line.contains("-->"); continue; }
            Matcher h = HEADING.matcher(line);
            if (h.matches()) {
                if (version != null) out.add(new Version(version, date, Collections.unmodifiableList(notes)));
                version = h.group(1);
                date = h.group(2);
                notes = new ArrayList<>();
            } else if (version != null && (line.startsWith("- ") || line.startsWith("* "))) {
                notes.add(line.substring(2).trim());
            }
        }
        if (version != null) out.add(new Version(version, date, Collections.unmodifiableList(notes)));
        out.sort((a, b) -> compare(b.version(), a.version()));   // newest first, whatever order the file is in
        return new ReleaseNotes(Collections.unmodifiableList(out));
    }

    /** Every version, newest first. */
    public List<Version> versions() { return versions; }

    /** The newest version that has notes; empty when there are none. */
    public String newest() { return versions.isEmpty() ? "" : versions.get(0).version(); }

    /** True for "1.35.0" and the like. */
    public static boolean isVersion(String v) { return v != null && VERSION.matcher(v.trim()).matches(); }

    /** Compares 1.9.0 and 1.10.0 by their numbers, not as text. A missing part counts as 0. */
    public static int compare(String a, String b) {
        String[] x = String.valueOf(a).trim().split("\\.");
        String[] y = String.valueOf(b).trim().split("\\.");
        for (int i = 0; i < Math.max(x.length, y.length); i++) {
            int p = i < x.length ? number(x[i]) : 0;
            int q = i < y.length ? number(y[i]) : 0;
            if (p != q) return Integer.compare(p, q);
        }
        return 0;
    }

    private static int number(String s) {
        try { return Integer.parseInt(s); } catch (NumberFormatException ex) { return 0; }
    }
}
