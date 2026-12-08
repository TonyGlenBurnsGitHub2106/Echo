package com.echo;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.jar.JarFile;
import java.util.stream.Stream;

/**
 * Story 7015 (Echo, 2026-12-08): which versions this Echo has run, so the release notes can show what an update
 * just brought. Tony: "If they were three versions behind, then the release notes should show for those three
 * versions."
 *
 * Kept in config/version-history.json beside the program: {"runs":[{"version":"1.34.0","since":"..."}, ...]},
 * oldest first. Each start adds the running version when it differs from the last one, so it works the same
 * whether Echo was updated from Settings, by update-echo.cmd or by hand.
 *
 * The first start with no history looks for the program the last update put aside (target/previous/*.jar, the
 * newest) and reads its version from its manifest, so the very first update that brings this feature already knows
 * where it came from. A fresh install has nothing put aside and starts with no "before".
 *
 * Nothing here may stop Echo from starting: any trouble reading or writing is ignored.
 */
@Component
public class VersionHistory {

    static final String FILE = "version-history.json";
    static final int KEEP = 200;

    private static final ObjectMapper JSON = new ObjectMapper();

    private final Path home;

    public VersionHistory(@Value("${echo.home:}") String home) {
        this.home = Path.of(home == null || home.isBlank() ? System.getProperty("user.dir") : home).toAbsolutePath().normalize();
    }

    Path file() { return home.resolve("config").resolve(FILE); }
    Path previousJars() { return home.resolve("target").resolve("previous"); }

    /** The version this program is: the jar's own, else (run from classes) the newest in the release notes. */
    public static String runningVersion(ReleaseNotes notes) {
        Package p = VersionHistory.class.getPackage();
        String v = p == null ? null : p.getImplementationVersion();
        return ReleaseNotes.isVersion(v) ? v.trim() : notes.newest();
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onReady() {
        record(runningVersion(ReleaseNotes.load()));
    }

    /** Adds the version when it differs from the last run; returns the history as it now stands. */
    public synchronized List<Map<String, Object>> record(String version) {
        List<Map<String, Object>> runs = runs();
        if (!ReleaseNotes.isVersion(version)) return runs;
        if (runs.isEmpty()) {
            Map<String, Object> before = previousJarRun();
            if (before != null && !version.equals(before.get("version"))) runs.add(before);
        }
        String last = runs.isEmpty() ? null : String.valueOf(runs.get(runs.size() - 1).get("version"));
        if (!version.equals(last)) {
            Map<String, Object> run = new LinkedHashMap<>();
            run.put("version", version);
            run.put("since", LocalDateTime.now().withNano(0).toString());
            runs.add(run);
            while (runs.size() > KEEP) runs.remove(0);
            write(runs);
        }
        return runs;
    }

    /** Oldest first. Empty when there is no history (or it cannot be read). */
    @SuppressWarnings("unchecked")
    public synchronized List<Map<String, Object>> runs() {
        try {
            if (!Files.isRegularFile(file())) return new ArrayList<>();
            Map<String, Object> m = JSON.readValue(Files.readString(file(), StandardCharsets.UTF_8), LinkedHashMap.class);
            Object runs = m.get("runs");
            List<Map<String, Object>> out = new ArrayList<>();
            if (runs instanceof List<?> list) {
                for (Object o : list) {
                    if (o instanceof Map<?, ?> r && ReleaseNotes.isVersion(String.valueOf(r.get("version")))) out.add((Map<String, Object>) r);
                }
            }
            return out;
        } catch (IOException | RuntimeException ex) {
            return new ArrayList<>();
        }
    }

    /** The run before the one now running, or null: the version an update came from. */
    public Map<String, Object> previous(String current) {
        List<Map<String, Object>> runs = runs();
        for (int i = runs.size() - 1; i >= 0; i--) {
            if (current.equals(runs.get(i).get("version"))) return i > 0 ? runs.get(i - 1) : null;
        }
        return null;
    }

    /** When the running version first ran here, or "" when not known. */
    public String since(String current) {
        List<Map<String, Object>> runs = runs();
        for (int i = runs.size() - 1; i >= 0; i--) {
            if (current.equals(runs.get(i).get("version"))) return String.valueOf(runs.get(i).getOrDefault("since", ""));
        }
        return "";
    }

    private void write(List<Map<String, Object>> runs) {
        try {
            Files.createDirectories(file().getParent());
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("runs", runs);
            Files.writeString(file(), JSON.writerWithDefaultPrettyPrinter().writeValueAsString(m), StandardCharsets.UTF_8);
        } catch (IOException | RuntimeException ex) {
            // Story 7015: the history is a nicety; Echo runs without it.
        }
    }

    /** The newest program an update put aside, as a run, or null. */
    Map<String, Object> previousJarRun() {
        if (!Files.isDirectory(previousJars())) return null;
        try (Stream<Path> s = Files.list(previousJars())) {
            List<Path> jars = s.filter(p -> p.getFileName().toString().toLowerCase().endsWith(".jar"))
                               .filter(p -> !p.getFileName().toString().contains("did-not-start"))
                               .sorted(Comparator.comparing(VersionHistory::modified).reversed())
                               .toList();
            for (Path jar : jars) {
                String v = jarVersion(jar);
                if (ReleaseNotes.isVersion(v)) {
                    Map<String, Object> run = new LinkedHashMap<>();
                    run.put("version", v.trim());
                    run.put("since", "");
                    return run;
                }
            }
        } catch (IOException | RuntimeException ex) {
            return null;
        }
        return null;
    }

    private static long modified(Path p) {
        try { return Files.getLastModifiedTime(p).toMillis(); } catch (IOException ex) { return 0L; }
    }

    static String jarVersion(Path jar) {
        try (JarFile j = new JarFile(jar.toFile())) {
            return j.getManifest() == null ? null : j.getManifest().getMainAttributes().getValue("Implementation-Version");
        } catch (IOException | RuntimeException ex) {
            return null;
        }
    }
}
