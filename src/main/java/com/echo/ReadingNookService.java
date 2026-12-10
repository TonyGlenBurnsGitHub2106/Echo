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
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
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

    /**
     * The built-in nooks, in menu order. Story 7047: Trash is shown too (Tony: "create a trash nook ... I will
     * manually clear it periodically"; "I guess we have one. expose it."). Nooks you add yourself (Leonardo's
     * ReadingNookShelf rows, such as the Rex Inbox) come after Archive and before Trash.
     */
    public static final List<String> VIEWS = List.of("inbox", "notifications", "archive", "trash");
    public static final String TRASH = "trash";
    private static final Pattern SHELF_KEY = Pattern.compile("^[a-z0-9-]{1,40}$");

    /** One nook as the page and the menu list it. */
    public record Nook(String key, String label, String description, boolean builtIn, Integer id, int count) {}

    private static final Map<String, String> LABELS = Map.of("inbox", "Inbox", "notifications", "Notifications",
        "archive", "Archive", "trash", "Trash");
    private static final Pattern SAFE_NAME = Pattern.compile("^[A-Za-z0-9 ._()\\-]{1,180}$");
    private static final long MAX_TEXT_BYTES = 4L * 1024 * 1024;
    private static final long MAX_UPLOAD_BYTES = 50L * 1024 * 1024;
    private static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern("yyyy-MM-dd-HHmmss");
    private static final DateTimeFormatter SHOWN = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final Path root;
    private final JdbcReadingNookShelfRepository shelves;     // null in specs that need only the built-ins

    @org.springframework.beans.factory.annotation.Autowired
    public ReadingNookService(@Value("${echo.files.path:EchoFiles}") String filesPath, JdbcReadingNookShelfRepository shelves) {
        this.root = Path.of(filesPath).toAbsolutePath().normalize().resolve("reading-nook");
        this.shelves = shelves;
    }

    public ReadingNookService(String filesPath) { this(filesPath, null); }

    // ---- the nooks themselves (Story 7047) ---------------------------------------------------

    private List<JdbcReadingNookShelfRepository.Shelf> added() {
        if (shelves == null) return List.of();
        try { return shelves.listActive(); } catch (RuntimeException ex) { return List.of(); }
    }

    /** Every nook in menu order: Inbox, Notifications, Archive, the ones you added, Trash. With their counts. */
    public List<Nook> nooks() {
        List<Nook> out = new ArrayList<>();
        for (String v : List.of("inbox", "notifications", "archive")) out.add(new Nook(v, LABELS.get(v), null, true, null, count(v)));
        for (JdbcReadingNookShelfRepository.Shelf s : added())
            if (SHELF_KEY.matcher(s.key()).matches() && !VIEWS.contains(s.key()))
                out.add(new Nook(s.key(), s.label(), s.description(), false, s.id(), count(s.key())));
        out.add(new Nook(TRASH, LABELS.get(TRASH), null, true, null, count(TRASH)));
        return out;
    }

    /** A new nook: its key (the folder name) comes from the name. Answers it. */
    public Nook addNook(String label, String description, String by) {
        if (shelves == null) throw new IllegalStateException("Nooks cannot be added here.");
        String l = label == null ? "" : label.strip();
        if (l.isEmpty()) throw new IllegalArgumentException("A nook needs a name.");
        String key = slug(l);
        if (key.length() > 40) key = key.substring(0, 40).replaceAll("-+$", "");
        int next = 10;
        for (JdbcReadingNookShelfRepository.Shelf s : added()) next = Math.max(next, s.sortOrder() + 10);
        int id = shelves.save(0, key, l, blankToNull(description), next, by);
        try { Files.createDirectories(root.resolve(key)); } catch (IOException ignored) { /* made on the first file */ }
        return new Nook(key, l, blankToNull(description), false, id, count(key));
    }

    /** A new name or description for a nook you added. Its folder (key) never changes. */
    public Nook renameNook(int id, String label, String description, String by) {
        JdbcReadingNookShelfRepository.Shelf s = shelf(id);
        String l = label == null || label.isBlank() ? s.label() : label.strip();
        shelves.save(s.id(), s.key(), l, description == null ? s.description() : blankToNull(description), s.sortOrder(), by);
        return new Nook(s.key(), l, description == null ? s.description() : blankToNull(description), false, s.id(), count(s.key()));
    }

    /** Takes away a nook you added, only when it is empty: its files are never lost with it. */
    public void removeNook(int id) {
        JdbcReadingNookShelfRepository.Shelf s = shelf(id);
        int n = count(s.key());
        if (n > 0) throw new IllegalArgumentException("\"" + s.label() + "\" still holds " + n + (n == 1 ? " file" : " files")
            + ". Move them to another nook first.");
        shelves.delete(s.id());
    }

    private JdbcReadingNookShelfRepository.Shelf shelf(int id) {
        JdbcReadingNookShelfRepository.Shelf s = shelves == null ? null : shelves.find(id);
        if (s == null) throw new SolutionNotFoundException("Nook");
        return s;
    }

    private static String blankToNull(String s) { return s == null || s.isBlank() ? null : s.strip(); }

    /**
     * Empty Trash (Story 7047). Tony empties it himself, now and then. Every file goes to the Windows Recycle Bin,
     * never straight off the disk, so a mistake can still be undone from there. Answers how many went.
     */
    public int emptyTrash() {
        Path dir = root.resolve(TRASH);
        int before = count(TRASH);
        if (before == 0) return 0;
        String lit = dir.toString().replace("'", "''");
        String script = "Add-Type -AssemblyName Microsoft.VisualBasic; "
            + "Get-ChildItem -LiteralPath '" + lit + "' -File | ForEach-Object { "
            + "[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($_.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin') }";
        try {
            Process p = new ProcessBuilder("powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script)
                .redirectErrorStream(true).start();
            p.getOutputStream().close();
            byte[] out;
            try (InputStream in = p.getInputStream()) { out = in.readAllBytes(); }
            if (!p.waitFor(120, java.util.concurrent.TimeUnit.SECONDS)) { p.destroyForcibly(); throw new IllegalStateException("Emptying the trash took too long."); }
            if (p.exitValue() != 0) throw new IllegalStateException("The trash could not be emptied: " + new String(out, StandardCharsets.UTF_8).strip());
        } catch (IOException ex) {
            throw new IllegalStateException("The trash could not be emptied: " + ex.getMessage());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Emptying the trash was interrupted.");
        }
        return before - count(TRASH);
    }

    /** One file of a nook, as the page lists it. */
    public record NookFile(String view, String name, String title, long sizeBytes, LocalDateTime modified, boolean text,
                           boolean resolved) {}

    /**
     * Story 7052 (Echo, Story 5653): Resolve. Tony (2026-12-10): "In echo, messages once read and handled, need to
     * be resolved." A resolved file stays in its nook; the page shows open ones only until you ask for All. Which
     * files are resolved is kept beside them, in a ".resolved" list (one name a line) in the nook's own folder, so
     * the state travels with the files the way the nook does (the database backup never held them). A name that
     * starts with a dot is never listed, counted, opened or moved, so the list itself stays out of sight.
     */
    static final String RESOLVED_LIST = ".resolved";

    public Path root() { return root; }

    // ---- reading -----------------------------------------------------------------------------

    /** The files of one nook, newest first. A nook that has no folder yet is empty. */
    public List<NookFile> list(String view) {
        Path dir = folder(view);
        List<NookFile> out = new ArrayList<>();
        if (!Files.isDirectory(dir)) return out;
        Set<String> done = resolvedIn(dir);
        try (DirectoryStream<Path> ds = Files.newDirectoryStream(dir)) {
            for (Path p : ds) {
                if (!listed(p)) continue;
                out.add(describe(view, p, done));
            }
        } catch (IOException ex) {
            throw new IllegalStateException("The " + view + " nook could not be read: " + ex.getMessage());
        }
        out.sort(Comparator.comparing(NookFile::modified).reversed().thenComparing(NookFile::name));
        return out;
    }

    /** How many OPEN files each nook holds (Story 7052: a resolved file is not counted). */
    public Map<String, Integer> counts() {
        Map<String, Integer> m = new LinkedHashMap<>();
        for (Nook n : nooks()) m.put(n.key(), n.count());
        return m;
    }

    public int count(String view) {
        Path dir = folder(view);
        if (!Files.isDirectory(dir)) return 0;
        int n = 0;
        Set<String> done = resolvedIn(dir);
        try (DirectoryStream<Path> ds = Files.newDirectoryStream(dir)) {
            for (Path p : ds) if (listed(p) && !done.contains(p.getFileName().toString())) n++;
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
        boolean wasResolved = isResolved(from);
        try {
            Files.createDirectories(to.getParent());
            Files.move(from, to, StandardCopyOption.ATOMIC_MOVE);
        } catch (IOException ex) {
            try { Files.move(from, to); } catch (IOException ex2) {
                throw new IllegalStateException("That file could not be moved: " + ex2.getMessage());
            }
        }
        // Story 7052: a resolved file stays resolved where it goes, except the Trash (Restore brings it back open).
        markResolved(from, false);
        if (wasResolved && !TRASH.equals(normalView(toView))) markResolved(to, true);
        return describe(normalView(toView), to);
    }

    /** Delete = into the trash, never off the disk. */
    public void delete(String view, String name) {
        if (TRASH.equals(normalView(view))) throw new IllegalArgumentException("It is already in the Trash. Empty Trash clears it.");
        Path from = existing(view, name);
        Path to = free(root.resolve(TRASH), name);
        try {
            Files.createDirectories(to.getParent());
            Files.move(from, to);
        } catch (IOException ex) {
            throw new IllegalStateException("That file could not be moved to the trash: " + ex.getMessage());
        }
        markResolved(from, false);
    }

    /** Story 7052: marks a file resolved (handled) or open again. Never in the Trash. Answers it. */
    public NookFile resolve(String view, String name, boolean resolved) {
        if (TRASH.equals(normalView(view))) throw new IllegalArgumentException("A file in the Trash cannot be resolved. Restore it first.");
        Path p = existing(view, name);
        markResolved(p, resolved);
        return describe(normalView(view), p);
    }

    // ---- Story 7047: the rest of Leonardo's nook, where it makes sense ----------------------------

    /** A file's new name (its extension kept). Answers it where it now is. */
    public NookFile rename(String view, String name, String newName) {
        Path from = existing(view, name);
        String n = safeName(newName);
        int dot = name.lastIndexOf('.');
        String ext = dot > 0 ? name.substring(dot) : "";
        if (!ext.isEmpty() && !n.toLowerCase(Locale.ROOT).endsWith(ext.toLowerCase(Locale.ROOT))) n = n + ext;
        if (n.equals(name)) return describe(normalView(view), from);
        Path to = from.getParent().resolve(n);
        if (Files.exists(to)) throw new IllegalArgumentException("Another file in this nook already has that name.");
        boolean wasResolved = isResolved(from);
        try { Files.move(from, to); } catch (IOException ex) { throw new IllegalStateException("That file could not be renamed: " + ex.getMessage()); }
        if (wasResolved) { markResolved(from, false); markResolved(to, true); }
        return describe(normalView(view), to);
    }

    /** A copy in another nook (or the same one, numbered). Answers the copy. */
    public NookFile copy(String view, String name, String toView) {
        Path from = existing(view, name);
        Path to = free(folder(toView), name);
        try {
            Files.createDirectories(to.getParent());
            Files.copy(from, to);
        } catch (IOException ex) {
            throw new IllegalStateException("That file could not be copied: " + ex.getMessage());
        }
        return describe(normalView(toView), to);
    }

    /** Saves new words into a text or Markdown file (Edit). Answers it. */
    public NookFile saveText(String view, String name, String text) {
        Path p = existing(view, name);
        if (!isText(name)) throw new IllegalArgumentException("Only a text or Markdown file can be edited here.");
        String t = text == null ? "" : text.replace("\r\n", "\n");
        if (t.getBytes(StandardCharsets.UTF_8).length > MAX_TEXT_BYTES) throw new IllegalArgumentException("That is too long to save here.");
        try { Files.writeString(p, t, StandardCharsets.UTF_8); } catch (IOException ex) {
            throw new IllegalStateException("The file could not be saved: " + ex.getMessage());
        }
        return describe(normalView(view), p);
    }

    /** One hit of a search across every nook: the file, and a line of text around the first match. */
    public record Hit(NookFile file, String snippet) {}

    /**
     * Search every nook (the Trash too) for words in a file's name, its title, or, for text and Markdown files,
     * its words. Every word must match somewhere. Newest first, at most 200.
     */
    public List<Hit> search(String query) {
        String q = query == null ? "" : query.strip().toLowerCase(Locale.ROOT);
        if (q.isEmpty()) return List.of();
        String[] words = q.split("\\s+");
        List<Hit> out = new ArrayList<>();
        for (Nook n : nooks()) {
            for (NookFile f : list(n.key())) {
                String text = "";
                if (f.text() && f.sizeBytes() < 1024 * 1024) {
                    try { text = Files.readString(folder(n.key()).resolve(f.name()), StandardCharsets.UTF_8); } catch (IOException ignored) { /* name only */ }
                }
                String hay = (f.name() + "\n" + f.title() + "\n" + text).toLowerCase(Locale.ROOT);
                boolean all = true;
                for (String w : words) if (!hay.contains(w)) { all = false; break; }
                if (!all) continue;
                out.add(new Hit(f, snippet(text, words[0])));
            }
        }
        out.sort(Comparator.comparing((Hit h) -> h.file().modified()).reversed());
        return out.size() > 200 ? out.subList(0, 200) : out;
    }

    private static String snippet(String text, String word) {
        if (text == null || text.isEmpty()) return "";
        int i = text.toLowerCase(Locale.ROOT).indexOf(word);
        if (i < 0) return "";
        int a = Math.max(0, i - 60), b = Math.min(text.length(), i + word.length() + 80);
        return (a > 0 ? "..." : "") + text.substring(a, b).replaceAll("\\s+", " ").strip() + (b < text.length() ? "..." : "");
    }

    /** Several files of one nook as one zip, for Download. */
    public void zip(String view, List<String> names, java.io.OutputStream out) throws IOException {
        try (java.util.zip.ZipOutputStream z = new java.util.zip.ZipOutputStream(out)) {
            java.util.Set<String> used = new java.util.HashSet<>();
            for (String name : names) {
                Path p = existing(view, name);
                String entry = name;
                for (int i = 2; !used.add(entry.toLowerCase(Locale.ROOT)); i++) entry = i + "-" + name;
                z.putNextEntry(new java.util.zip.ZipEntry(entry));
                Files.copy(p, z);
                z.closeEntry();
            }
        }
    }

    /** Where a nook lives on disk (for Open folder). Made if it is not there yet. */
    public Path folderOf(String view) {
        Path p = folder(view);
        try { Files.createDirectories(p); } catch (IOException ignored) { /* Explorer will say */ }
        return p;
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

    /** A built-in nook, or one you added that is still there. Anything else is refused. */
    String normalView(String view) {
        String v = view == null ? "" : view.strip().toLowerCase(Locale.ROOT);
        if (VIEWS.contains(v)) return v;
        if (SHELF_KEY.matcher(v).matches())
            for (JdbcReadingNookShelfRepository.Shelf s : added()) if (s.key().equals(v)) return v;
        throw new IllegalArgumentException("There is no nook named \"" + view + "\". The nooks are Inbox, Notifications, Archive, Trash and the ones you added.");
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

    private NookFile describe(String view, Path p) { return describe(view, p, resolvedIn(p.getParent())); }

    private NookFile describe(String view, Path p, Set<String> resolved) {
        String name = p.getFileName().toString();
        long size = 0;
        LocalDateTime when = LocalDateTime.now();
        try {
            size = Files.size(p);
            when = LocalDateTime.ofInstant(Files.getLastModifiedTime(p).toInstant(), ZoneId.systemDefault());
        } catch (IOException ignored) { /* listed with what is known */ }
        return new NookFile(view, name, titleOf(p, name), size, when, isText(name), resolved.contains(name));
    }

    // ---- Story 7052: the resolved list beside the files ------------------------------------------

    /** A file the nook shows: a plain file with a safe name that does not start with a dot. */
    private static boolean listed(Path p) {
        String n = p.getFileName().toString();
        return Files.isRegularFile(p) && !n.startsWith(".") && SAFE_NAME.matcher(n).matches();
    }

    private boolean isResolved(Path file) { return resolvedIn(file.getParent()).contains(file.getFileName().toString()); }

    /** The names resolved in one nook folder. A missing or unreadable list = nothing resolved. */
    synchronized Set<String> resolvedIn(Path dir) {
        Path list = dir == null ? null : dir.resolve(RESOLVED_LIST);
        if (list == null || !Files.isRegularFile(list)) return new HashSet<>();
        try {
            Set<String> out = new HashSet<>();
            for (String l : Files.readAllLines(list, StandardCharsets.UTF_8)) if (!l.isBlank()) out.add(l.strip());
            return out;
        } catch (IOException ex) {
            return new HashSet<>();
        }
    }

    /** Adds or takes one name off its folder's list, dropping names whose files are gone. */
    private synchronized void markResolved(Path file, boolean resolved) {
        Path dir = file.getParent();
        String name = file.getFileName().toString();
        Set<String> names = resolvedIn(dir);
        boolean changed = resolved ? names.add(name) : names.remove(name);
        int before = names.size();
        names.removeIf(n -> !Files.isRegularFile(dir.resolve(n)));
        if (!changed && names.size() == before) return;
        try {
            Files.createDirectories(dir);
            Files.writeString(dir.resolve(RESOLVED_LIST), String.join("\n", new TreeSet<>(names)) + (names.isEmpty() ? "" : "\n"),
                StandardCharsets.UTF_8);
        } catch (IOException ex) {
            throw new IllegalStateException("That could not be saved as resolved: " + ex.getMessage());
        }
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
