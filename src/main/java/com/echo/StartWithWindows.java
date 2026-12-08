package com.echo;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * Settings -> Start with Windows (Story 7012: "Everytime my machine restarts at work, Rex has to get echo back
 * online"). A program that is not running cannot start itself, so Windows does the starting -- the Startup
 * shortcut Echo.lnk, which runs scripts/start-echo-at-logon.cmd -- and Echo only switches it on or off.
 *
 * The choice lives in config/echo-install.json ("autoStart", on when absent). Switching runs
 * scripts/Set-EchoAutoStart.ps1, the same code every start and update use to keep the shortcut in step, so an
 * update never undoes the choice. Echo runs as the person signed in to Windows, so no administrator is needed.
 *
 * It also reads back how the last start went (logs/start-state.json and logs/start.log, written by Start-Echo.ps1).
 */
@Component
public class StartWithWindows {

    static final String SCRIPT = "Set-EchoAutoStart.ps1";
    static final int LOG_TAIL_LINES = 20;
    static final long SCRIPT_TIMEOUT_SECONDS = 60;

    private static final ObjectMapper JSON = new ObjectMapper();

    private final Path home;

    public StartWithWindows(@Value("${echo.home:}") String home) {
        this.home = Path.of(home == null || home.isBlank() ? System.getProperty("user.dir") : home).toAbsolutePath().normalize();
    }

    /** Thrown when the switch cannot be changed; the message is for the person. */
    public static class ChangeRefusedException extends RuntimeException {
        public ChangeRefusedException(String message) { super(message); }
    }

    Path script() { return home.resolve("scripts").resolve(SCRIPT); }
    Path logs() { return home.resolve("logs"); }

    /** The signed-in person's Startup folder (Echo runs as that person). */
    Path startupFolder() {
        String appData = System.getenv("APPDATA");
        if (appData == null || appData.isBlank()) return null;
        return Path.of(appData, "Microsoft", "Windows", "Start Menu", "Programs", "Startup");
    }

    /** {on, shortcut, shortcutPath, canChange, lastStart, startLog} */
    public Map<String, Object> status() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("on", isOn());
        Path folder = startupFolder();
        Path lnk = folder == null ? null : folder.resolve("Echo.lnk");
        out.put("shortcut", lnk != null && Files.isRegularFile(lnk));
        out.put("shortcutPath", lnk == null ? "" : lnk.toString());
        out.put("canChange", Files.isRegularFile(script()));
        out.put("lastStart", readJson(logs().resolve("start-state.json")));
        out.put("startLog", tail(logs().resolve("start.log")));
        return out;
    }

    /** The recorded choice; on when nothing was ever chosen. */
    public boolean isOn() {
        Object v = readJson(home.resolve("config").resolve("echo-install.json")).get("autoStart");
        return !(v instanceof Boolean b) || b;
    }

    /** Switches it on or off; returns the new status with "message", what the script did. */
    public synchronized Map<String, Object> set(boolean on) {
        if (!Files.isRegularFile(script())) {
            throw new ChangeRefusedException("This Echo cannot change it: " + script() + " is not there. Update Echo first.");
        }
        String said;
        try {
            said = run(command(on)).trim();
        } catch (IOException ex) {
            throw new ChangeRefusedException("Start with Windows could not be " + (on ? "switched on" : "switched off") + ": " + ex.getMessage());
        }
        Map<String, Object> out = status();
        out.put("message", said);
        return out;
    }

    List<String> command(boolean on) {
        return new ArrayList<>(Arrays.asList("powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass",
            "-File", script().toString(), on ? "-On" : "-Off"));
    }

    /** Runs the script and returns what it printed; IOException when it fails or hangs. */
    String run(List<String> command) throws IOException {
        Process p = new ProcessBuilder(command).directory(home.toFile()).redirectErrorStream(true).start();
        p.getOutputStream().close();
        byte[] out;
        try (InputStream in = p.getInputStream()) {
            out = in.readAllBytes();
        }
        try {
            if (!p.waitFor(SCRIPT_TIMEOUT_SECONDS, TimeUnit.SECONDS)) { p.destroyForcibly(); throw new IOException("it took too long"); }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IOException("it was interrupted");
        }
        String text = EchoUpdater.decode(out);
        if (p.exitValue() != 0) throw new IOException(lastLine(text));
        return lastLine(text);
    }

    static String lastLine(String text) {
        String[] lines = String.valueOf(text).trim().split("\\r?\\n");
        return lines.length == 0 ? "" : lines[lines.length - 1].trim();
    }

    List<String> tail(Path p) {
        try {
            if (!Files.isRegularFile(p)) return List.of();
            List<String> lines = Arrays.asList(EchoUpdater.decode(Files.readAllBytes(p)).split("\\r?\\n"));
            return new ArrayList<>(lines.subList(Math.max(0, lines.size() - LOG_TAIL_LINES), lines.size()));
        } catch (IOException ex) {
            return List.of();
        }
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> readJson(Path p) {
        try {
            if (!Files.isRegularFile(p)) return new LinkedHashMap<>();
            String text = EchoUpdater.decode(Files.readAllBytes(p)).trim();
            if (text.isEmpty()) return new LinkedHashMap<>();
            return JSON.readValue(text, LinkedHashMap.class);
        } catch (IOException | RuntimeException ex) {
            return new LinkedHashMap<>();
        }
    }
}
