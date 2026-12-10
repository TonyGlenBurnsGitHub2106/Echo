package com.echo;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Story 7048 (Echo, Story 5653): every Echo update leaves Rex a note in the Rex Inbox nook saying what changed for
 * him and which agent skills he needs for it. Tony (2026-12-09): "make it a policy for echo changes to drop a
 * notification for Rex saying what skills he needs to use them, going forward. And for this, we need a Rex Inbox."
 *
 * The notes travel inside the program, like the release notes: {@code agent-notes.md}, one "## version" section per
 * version, Markdown under it. A section whose body is just "None." means nothing changed for agents (no note).
 * tools\Publish-EchoRelease.ps1 refuses a version with no section, so the policy cannot be skipped.
 *
 * When Echo starts on a version it has not run before, every section after the version it came from, up to this
 * one, becomes a note in the Rex Inbox ("Echo 1.49.0: what Rex needs"). Each version's note is left once: the
 * versions already left are listed in {@code reading-nook\agent-notes-written.txt}. With no Rex Inbox (removed by
 * hand) nothing is left and nothing fails.
 */
@Component
public class AgentNotes {

    public static final String RESOURCE = "/agent-notes.md";
    public static final String NOOK = "rex-inbox";
    private static final Pattern HEADING = Pattern.compile("^##\\s+(\\d+\\.\\d+\\.\\d+)\\b.*$");

    /** One version's note. */
    public record Note(String version, String body) {
        public boolean none() { return body.strip().replaceAll("[.\\s]+$", "").equalsIgnoreCase("none"); }
    }

    private final ReadingNookService nook;
    private final VersionHistory history;

    public AgentNotes(ReadingNookService nook, VersionHistory history) {
        this.nook = nook;
        this.history = history;
    }

    /** The notes shipped in this program, newest first; none when the file is missing. */
    public static List<Note> load() {
        try (InputStream in = AgentNotes.class.getResourceAsStream(RESOURCE)) {
            return in == null ? List.of() : parse(new String(in.readAllBytes(), StandardCharsets.UTF_8));
        } catch (IOException ex) {
            return List.of();
        }
    }

    public static List<Note> parse(String text) {
        List<Note> out = new ArrayList<>();
        if (text == null) return out;
        String t = text.replace("\r\n", "\n").replaceAll("(?s)<!--.*?-->", "");
        String version = null;
        StringBuilder body = new StringBuilder();
        for (String line : t.split("\n", -1)) {
            Matcher m = HEADING.matcher(line);
            if (m.matches()) {
                if (version != null) out.add(new Note(version, body.toString().strip()));
                version = m.group(1);
                body.setLength(0);
            } else if (version != null) {
                body.append(line).append('\n');
            }
        }
        if (version != null) out.add(new Note(version, body.toString().strip()));
        out.sort((a, b) -> ReleaseNotes.compare(b.version(), a.version()));
        return out;
    }

    /** The notes to leave when moving from {@code previous} (null = unknown) to {@code current}, oldest first. */
    public static List<Note> due(List<Note> notes, String previous, String current) {
        List<Note> out = new ArrayList<>();
        for (Note n : notes) {
            boolean upTo = ReleaseNotes.compare(n.version(), current) <= 0;
            boolean after = previous == null ? n.version().equals(current) : ReleaseNotes.compare(n.version(), previous) > 0;
            if (upTo && after) out.add(0, n);
        }
        return out;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onReady() {
        try { leaveNotes(); } catch (RuntimeException ignored) { /* a note for Rex never stops Echo from starting */ }
    }

    /** Leaves the notes due for this start. Answers how many notes were written. */
    public int leaveNotes() {
        String current = VersionHistory.runningVersion(ReleaseNotes.load());
        if (!ReleaseNotes.isVersion(current)) return 0;
        history.record(current);                                     // the same record VersionHistory keeps (idempotent)
        Map<String, Object> prev = history.previous(current);
        String previous = prev == null ? null : String.valueOf(prev.get("version"));
        Set<String> written = written();
        int n = 0;
        for (Note note : due(load(), previous, current)) {
            if (written.contains(note.version())) continue;
            if (!note.none()) {
                try {
                    nook.write(NOOK, "Echo " + note.version() + ": what Rex needs", note.body(), "Echo update");
                    n++;
                } catch (IllegalArgumentException noNook) {
                    return n;                                        // no Rex Inbox: leave nothing, mark nothing
                }
            }
            written.add(note.version());
        }
        saveWritten(written);
        return n;
    }

    private Path marker() { return nook.root().resolve("agent-notes-written.txt"); }

    private Set<String> written() {
        Set<String> s = new LinkedHashSet<>();
        try {
            if (Files.isRegularFile(marker()))
                for (String line : Files.readAllLines(marker(), StandardCharsets.UTF_8)) if (!line.isBlank()) s.add(line.strip());
        } catch (IOException ignored) { /* treated as none */ }
        return s;
    }

    private void saveWritten(Set<String> versions) {
        try {
            Files.createDirectories(marker().getParent());
            Files.write(marker(), versions, StandardCharsets.UTF_8);
        } catch (IOException ignored) { /* the next start tries again */ }
    }
}
