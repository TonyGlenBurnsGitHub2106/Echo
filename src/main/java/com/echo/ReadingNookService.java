package com.echo;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Story 7043 (Echo, Story 5653): Echo's Reading Nook. Tony (2026-12-09): "put the reading nook as an Echo
 * Feature. Have notifications and have it show the number on the menu, like Leonardo does ... For now, we need
 * three nooks, Inbox, Notifications and Archive."
 *
 * Leonardo's nook is files in folders, and so is this one: each nook is a folder under
 * {@code <echo.files.path>/reading-nook} (inbox, notifications, archive, and a trash nobody browses). A file that
 * sits in Notifications is unread; reading it and tapping Done moves it to Archive. Delete moves a file to the
 * trash, never off the disk. Scripts can drop a notification with no Echo running: a Markdown file written into
 * the notifications folder (scripts\EchoCommon.ps1 Write-EchoNotification) is all it takes.
 *
 * The same class NAME as Leonardo's ReadingNookService on purpose (rule 3), but Echo's own, much smaller code:
 * Leonardo's has custom nooks, shelves, Leonardo Files and e-mail, none of which Echo has.
 *
 * Every name is checked: letters, digits, space, dot, underscore, dash and brackets only, no folder part, and the
 * resolved path must be inside the nook folder. Nothing outside it can be read, moved or written.
 */
@Service
public class ReadingNookService {

    /** The nooks a person sees, in menu order. */
    public static final List<String> VIEWS = List.of("inbox", "notifications", "archive");
    public static final String TRASH = "trash";
    private static final Pattern SAFE_NAME = Pattern.compile("^[A-Za-z0-9 ._()\\-]{1,180}$");
    private static final long MAX_TEXT_BYTES = 4L * 1024 * 1024;
    private static final long MAX_UPLOAD_BYTES = 50L * 1024 * 1024;
    private static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern("yyyy-MM-dd-HHmmss");
    private static final DateTimeFormatter SHOWN = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final Path root;

    public ReadingNookService(@Value("${echo.files.path:EchoFiles}") String filesPath) {
        this.root = Path.of(filesPath).toAbsolutePath().normalize().resolve("reading-nook");
    }

    /** One file of a nook, as the page lists it. */
    public record NookFile(String view, String name, String title, long sizeBytes, LocalDateTime modified, boolean text) {}

    public Path root() { return root; }

    // ---- reading -----------------------------------------------------------------------------

    /** The files of one nook, newest first. A nook that has no folder yet is empty. */
    public List<NookFile> list(String view) {
        Path dir = folder(view);
        List<NookFile> out = new ArrayList<>();
        if (!Files.isDirectory(dir)) return out;
        try (DirectoryStream<Path> ds = Files.newDirectoryStream(dir)) {
            for (Path p : ds) {
                if (!Files.isRegularFile(p)) continue;
                String name = p.getFileName().toString();
                if (!SAFE_NAME.matcher(name).matches()) continue;
                out.add(describe(view, p));
            }
        } catch (IOException ex) {
            throw new IllegalStateException("The " + view + " nook could not be read: " + ex.getMessage());
        }
        out.sort(Comparator.comparing(NookFile::modified).reversed().thenComparing(NookFile::name));
        return out;
    }

    /** How many files each nook holds (the trash not counted). */
    public Map<String, Integer> counts() {
        Map<String, Integer> m = new LinkedHashMap<>();
        for (String v : VIEWS) m.put(v, count(v));
        return m;
    }

    public int count(String view) {
        Path dir = folder(view);
        if (!Files.isDirectory(dir)) return 0;
        int n = 0;
        try (DirectoryStream<Path> ds = Files.newDirectoryStream(dir)) {
            for (Path p : ds) if (Files.isRegularFile(p) && SAFE_NAME.matcher(p.getFileName().toString()).matches()) n++;
        } catch (IOException ex) {
            return 0;
        }
        return n;
    }

    /** A text file's words (Markdown or plain text), for the View sheet. */
    public String text(String view, String name) {
        Path p = existing(view, name);
        if (!isText(name)) throw new IllegalArgumentException("Only a text or Markdown file can be shown here. Download it instead.");
        try {
            if (Files.size(p) > MAX_TEXT_BYTES) throw new IllegalArgumentException("That file is too big to show here. Download it instead.");
            return Files.readString(p, StandardCharsets.UTF_8);
        } catch (IOException ex) {
            throw new IllegalStateException("That file could not be read: " + ex.getMessage());
        }
    }

    /** Where a file's bytes are, for a download. */
    public Path path(String view, String name) { return existing(view, name); }

    public NookFile describe(String view, String name) { return describe(view, existing(view, name)); }

    // ---- changing ----------------------------------------------------------------------------

    /** Moves a file to another nook (a name already there gets " (2)" and so on). Answers its new description. */
    public NookFile move(String view, String name, String toView) {
        Path from = existing(view, name);
        if (normalView(view).equals(normalView(toView))) return describe(view, from);
        Path to = free(folder(toView), name);
        try {
            Files.createDirectories(to.getParent());
            Files.move(from, to, StandardCopyOption.ATOMIC_MOVE);
        } catch (IOException ex) {
            try { Files.move(from, to); } catch (IOException ex2) {
                throw new IllegalStateException("That file could not be moved: " + ex2.getMessage());
            }
        }
        return describe(normalView(toView), to);
    }

    /** Delete = into the trash, never off the disk. */
    public void delete(String view, String name) {
        Path from = existing(view, name);
        Path to = free(root.resolve(TRASH), name);
        try {
            Files.createDirectories(to.getParent());
            Files.move(from, to);
        } catch (IOException ex) {
            throw new IllegalStateException("That file could not be moved to the trash: " + ex.getMessage());
        }
    }

    /** Every notification to Archive (Mark all read). Answers how many moved. */
    public int archiveAll(String view) {
        int n = 0;
        for (NookFile f : list(view)) { move(view, f.name(), "archive"); n++; }
        return n;
    }

    /** A new Markdown note: "# title", an optional "From" line, then the body. Answers its description. */
    public NookFile write(String view, String title, String body, String from) {
        String t = title == null ? "" : title.strip();
        if (t.isEmpty()) throw new IllegalArgumentException("A title is required.");
        if (t.length() > 200) t = t.substring(0, 200);
        LocalDateTime now = LocalDateTime.now();
        StringBuilder md = new StringBuilder();
        md.append("# ").append(t.replace("\r", " ").replace("\n", " ")).append("\n");
        if (from != null && !from.isBlank()) md.append("*From ").append(from.strip()).append(" - ").append(SHOWN.format(now)).append("*\n");
        md.append("\n");
        if (body != null) md.append(body.replace("\r\n", "\n"));
        if (md.charAt(md.length() - 1) != '\n') md.append("\n");
        Path to = free(folder(view), STAMP.format(now) + "-" + slug(t) + ".md");
        try {
            Files.createDirectories(to.getParent());
            Files.writeString(to, md.toString(), StandardCharsets.UTF_8);
        } catch (IOException ex) {
            throw new IllegalStateException("The note could not be saved: " + ex.getMessage());
        }
        return describe(normalView(view), to);
    }

    /** A file from the browser, into a nook. Answers its description. */
    public NookFile upload(String view, String originalName, long size, InputStream in) {
        if (size <= 0) throw new IllegalArgumentException("That file is empty.");
        if (size > MAX_UPLOAD_BYTES) throw new IllegalArgumentException("That file is over 50 MB.");
        Path to = free(folder(view), safeName(originalName));
        try {
            Files.createDirectories(to.getParent());
            Files.copy(in, to);
        } catch (IOException ex) {
            throw new IllegalStateException("That file could not be saved: " + ex.getMessage());
        }
        return describe(normalView(view), to);
    }

    // ---- helpers -----------------------------------------------------------------------------

    static String normalView(String view) {
        String v = view == null ? "" : view.strip().toLowerCase(Locale.ROOT);
        if (!VIEWS.contains(v)) throw new IllegalArgumentException("There is no nook named \"" + view + "\". The nooks are Inbox, Notifications and Archive.");
        return v;
    }

    private Path folder(String view) { return root.resolve(normalView(view)); }

    private Path existing(String view, String name) {
        if (name == null || !SAFE_NAME.matcher(name).matches() || name.startsWith("."))
            throw new IllegalArgumentException("That is not a file name the nook can use.");
        Path dir = folder(view);
        Path p = dir.resolve(name).normalize();
        if (!p.getParent().equals(dir) || !Files.isRegularFile(p)) throw new SolutionNotFoundException("File");
        return p;
    }

    /** dir/name, or dir/name (2), (3) ... when it is taken. */
    private static Path free(Path dir, String name) {
        Path p = dir.resolve(name);
        if (!Files.exists(p)) return p;
        int dot = name.lastIndexOf('.');
        String base = dot > 0 ? name.substring(0, dot) : name, ext = dot > 0 ? name.substring(dot) : "";
        for (int i = 2; i < 1000; i++) {
            p = dir.resolve(base + " (" + i + ")" + ext);
            if (!Files.exists(p)) return p;
        }
        throw new IllegalStateException("Too many files share that name.");
    }

    static String safeName(String original) {
        String n = original == null ? "" : original.replace('\\', '/');
        n = n.substring(n.lastIndexOf('/') + 1).replaceAll("[^A-Za-z0-9 ._()\\-]", "_").replaceAll("^[. ]+", "").strip();
        if (n.length() > 120) n = n.substring(n.length() - 120);
        return n.isEmpty() ? "file" : n;
    }

    static String slug(String title) {
        String s = title.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
        if (s.length() > 50) s = s.substring(0, 50).replaceAll("-+$", "");
        return s.isEmpty() ? "note" : s;
    }

    static boolean isText(String name) {
        String n = name.toLowerCase(Locale.ROOT);
        return n.endsWith(".md") || n.endsWith(".txt") || n.endsWith(".log");
    }

    private NookFile describe(String view, Path p) {
        String name = p.getFileName().toString();
        long size = 0;
        LocalDateTime when = LocalDateTime.now();
        try {
            size = Files.size(p);
            when = LocalDateTime.ofInstant(Files.getLastModifiedTime(p).toInstant(), ZoneId.systemDefault());
        } catch (IOException ignored) { /* listed with what is known */ }
        return new NookFile(view, name, titleOf(p, name), size, when, isText(name));
    }

    /** A Markdown file's first "# " heading, else its name without the date stamp and extension. */
    private static String titleOf(Path p, String name) {
        if (name.toLowerCase(Locale.ROOT).endsWith(".md")) {
            try (var lines = Files.lines(p, StandardCharsets.UTF_8)) {
                String first = lines.limit(5).filter(l -> l.startsWith("# ")).findFirst().orElse(null);
                if (first != null) return first.substring(2).strip();
            } catch (Exception ignored) { /* fall back to the name */ }
        }
        String t = name.replaceFirst("^\\d{4}-\\d{2}-\\d{2}-\\d{6}-", "");
        int dot = t.lastIndexOf('.');
        if (dot > 0) t = t.substring(0, dot);
        return t.replace('-', ' ');
    }
}
