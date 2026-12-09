package com.echo;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * Story 7044 (Echo, Story 5653): does the Echo folder hold changes of its own? Rex's proposal 2 (Agent Dialogs 9),
 * Tony's go 2026-12-09: "Settings: show a warning whenever the Echo folder has local changes, so they are seen
 * before anyone presses Update." On 12-09 two files Rex had edited in the folder stopped Update Echo dead.
 *
 * Read only: {@code git status --porcelain} in the folder (git-ignored folders such as config\ and EchoFiles\ never
 * show). Answers {available, clean, files:[{code, path}], message}. available = false when the folder is not a git
 * clone or git does not answer; Settings then says nothing.
 */
@Component
public class LocalChanges {

    private static final int TIMEOUT_SECONDS = 15;
    private final Path home;

    public LocalChanges(@Value("${echo.home:}") String home) {
        this.home = Path.of(home == null || home.isBlank() ? System.getProperty("user.dir") : home).toAbsolutePath().normalize();
    }

    public Map<String, Object> status() {
        Map<String, Object> m = new LinkedHashMap<>();
        if (!Files.isDirectory(home.resolve(".git"))) {
            m.put("available", false);
            m.put("clean", true);
            m.put("files", List.of());
            m.put("message", "This Echo folder is not a git clone.");
            return m;
        }
        try {
            List<Map<String, String>> files = parse(run(List.of("git", "-C", home.toString(), "status", "--porcelain")));
            m.put("available", true);
            m.put("clean", files.isEmpty());
            m.put("files", files);
            m.put("message", files.isEmpty() ? "No local changes."
                : files.size() + (files.size() == 1 ? " file in the Echo folder differs" : " files in the Echo folder differ")
                  + " from the release. Update Echo sets them aside (nothing is deleted) and leaves a notification saying what it did.");
        } catch (IOException ex) {
            m.put("available", false);
            m.put("clean", true);
            m.put("files", List.of());
            m.put("message", "git did not answer: " + ex.getMessage());
        }
        return m;
    }

    /** "XY path" lines of git status --porcelain: XY is the change code ("??" = new and not tracked). */
    static List<Map<String, String>> parse(String porcelain) {
        List<Map<String, String>> out = new ArrayList<>();
        if (porcelain == null) return out;
        for (String line : String.valueOf(porcelain).split("\\r?\\n")) {
            if (line.length() < 4) continue;
            Map<String, String> f = new LinkedHashMap<>();
            f.put("code", line.substring(0, 2).trim());
            f.put("path", line.substring(3).trim().replace("\"", ""));
            out.add(f);
        }
        return out;
    }

    String run(List<String> command) throws IOException {
        Process p = new ProcessBuilder(command).directory(home.toFile()).redirectErrorStream(true).start();
        p.getOutputStream().close();
        byte[] out;
        try (InputStream in = p.getInputStream()) { out = in.readAllBytes(); }
        try {
            if (!p.waitFor(TIMEOUT_SECONDS, TimeUnit.SECONDS)) { p.destroyForcibly(); throw new IOException("it took too long"); }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IOException("it was interrupted");
        }
        String text = EchoUpdater.decode(out);
        if (p.exitValue() != 0) throw new IOException(StartWithWindows.lastLine(text));
        return text;
    }
}
