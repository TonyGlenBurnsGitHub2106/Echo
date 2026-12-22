package com.echo;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

import javax.sql.DataSource;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.channels.FileChannel;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.BasicFileAttributes;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/**
 * Echo backs itself up (Story 7050, from SPIKE 7046). One file holds the database, Echo's files and its config
 * folder (the keys), zipped and encrypted as it is written (see {@link BackupCipher}), in a folder in the work
 * OneDrive. The rules, agreed by Tony and Rex on 2026-12-09:
 * <ul>
 *   <li>A daily check (and one a few minutes after Echo starts) makes a backup when none from the last seven days
 *       is in the folder. {@link EchoBackupClock} runs the check.</li>
 *   <li>Keep four. The oldest goes to the Recycle Bin only after the new one is written AND read back, and only
 *       files whose names Echo itself gives ({@link #NAME}). Counting backups, not days, so a machine that was off
 *       for two months still has four.</li>
 *   <li>Encrypted unless switched off (Tony: "We can encrypt. If the company says that is bad, we can just
 *       unencrypt."). The passphrase is kept with the login vault key, never in plain text.</li>
 *   <li>A Reading Nook notification after every backup, and a louder one when it fails.</li>
 * </ul>
 * The database part is a SQL Server COPY_ONLY backup (it never disturbs any other backup plan) into a staging folder
 * the SQL Server service may write and this account may read. Story 7147 (a check at work, 2026-12-14): the first
 * staging folder was C:\Users\Public, which every local sign-in may read, and the unencrypted copy stayed there after
 * the backup. Now the staging folder is Echo's own (backup-staging beside config), locked to this person, SYSTEM,
 * Administrators and the SQL Server service, and the staging copy is EMPTIED (cut to 0 bytes, the file kept: the
 * house rule never deletes) as soon as the encrypted backup is read back, and on any failure. The old Public copy is
 * emptied too.
 */
@Component
public class EchoBackup {

    /** Every name Echo gives a backup. Rotation touches nothing else in the folder. */
    static final Pattern NAME = Pattern.compile("^Echo-backup-(\\d{4}-\\d{2}-\\d{2}-\\d{6})\\.(echobak|zip)$");
    static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern("yyyy-MM-dd-HHmmss");
    static final int DEFAULT_KEEP = 4;
    static final int DUE_DAYS = 7;
    static final int OVERDUE_DAYS = 8;
    static final int MIN_PASSPHRASE = 12;
    static final String STATE_FILE = "backup-state.json";
    static final String SETTINGS_FILE = "backup.json";

    private static final ObjectMapper JSON = new ObjectMapper();

    /** The database side, apart so the specs need no SQL Server. */
    public interface Database {
        String name();
        /** SQL Server writes a full COPY_ONLY backup of the database to this file, replacing it. */
        void backupTo(Path file);
        /** Story 7147: the Windows account of the SQL Server service ("NT SERVICE\MSSQL$X"), or null when unknown. */
        default String serviceAccount() { return null; }
    }

    /** Story 7147: locks a folder to this person, SYSTEM, Administrators and the SQL Server service. Apart for the specs. */
    public interface FolderLock {
        /** Answers null when locked, else what went wrong, for the person. */
        String lock(Path dir, String sqlAccount);
    }

    /** Sends files to the Windows Recycle Bin. Apart so the specs can watch it. */
    public interface Recycler {
        void recycle(List<Path> files);
    }

    private final Path home;
    private final Path filesRoot;
    private final Path staging;
    private final Database database;
    private final Recycler recycler;
    private final LoginVault vault;
    private final ReadingNookService nook;
    private final DailyWorkFileService dailyWorkFiles;
    private final FolderLock folderLock;
    private final boolean ownStaging;   // Story 7147: only Echo's own staging folder is locked and its old Public copy emptied
    private final AtomicBoolean running = new AtomicBoolean(false);

    @Autowired
    public EchoBackup(DataSource ds, LoginVault vault, ReadingNookService nook, DailyWorkFileService dailyWorkFiles,
                      @Value("${echo.home:}") String home,
                      @Value("${echo.files.path:EchoFiles}") String filesPath,
                      @Value("${echo.backup.staging:}") String staging) {
        this(homeOf(home), filesPath, staging, sqlServer(new JdbcTemplate(ds)), EchoBackup::recycleToBin, vault, nook, dailyWorkFiles);
    }

    EchoBackup(Path home, String filesPath, String staging, Database database, Recycler recycler,
               LoginVault vault, ReadingNookService nook, DailyWorkFileService dailyWorkFiles) {
        this(home, filesPath, staging, database, recycler, vault, nook, dailyWorkFiles, EchoBackup::lockWithIcacls);
    }

    EchoBackup(Path home, String filesPath, String staging, Database database, Recycler recycler,
               LoginVault vault, ReadingNookService nook, DailyWorkFileService dailyWorkFiles, FolderLock folderLock) {
        this.home = home;
        Path f = Path.of(filesPath == null || filesPath.isBlank() ? "EchoFiles" : filesPath.strip());
        this.filesRoot = (f.isAbsolute() ? f : home.resolve(f)).normalize();
        this.ownStaging = staging == null || staging.isBlank();
        this.staging = ownStaging ? defaultStaging(home) : Path.of(staging.strip());
        this.folderLock = folderLock;
        this.database = database;
        this.recycler = recycler;
        this.vault = vault;
        this.nook = nook;
        this.dailyWorkFiles = dailyWorkFiles;
    }

    static Path homeOf(String home) {
        return Path.of(home == null || home.isBlank() ? System.getProperty("user.dir") : home).toAbsolutePath().normalize();
    }

    /** Story 7147: Echo's own folder, beside config. Restore-Echo.ps1 uses the same one. */
    static Path defaultStaging(Path home) {
        return home.resolve("backup-staging");
    }

    /** The folder Echo staged in before Story 7147. Its leftover copy is emptied on the next backup. */
    static Path publicStaging() {
        String pub = System.getenv("PUBLIC");
        return pub == null || pub.isBlank() ? null : Path.of(pub).resolve("Echo Backup Staging");
    }

    /** The work OneDrive first (OneDriveCommercial), then any OneDrive, then Documents. */
    static Path defaultFolder() {
        for (String v : new String[] {"OneDriveCommercial", "OneDrive"}) {
            String p = System.getenv(v);
            if (p != null && !p.isBlank() && Files.isDirectory(Path.of(p))) return Path.of(p).resolve("Echo Backups");
        }
        return Path.of(System.getProperty("user.home"), "Documents", "Echo Backups");
    }

    // ---- settings ------------------------------------------------------------------------------------------

    Path configDir() { return home.resolve("config"); }
    Path logs() { return home.resolve("logs"); }

    Map<String, Object> settings() { return readJson(configDir().resolve(SETTINGS_FILE)); }

    public Path folder() {
        Object f = settings().get("folder");
        if (f != null && !f.toString().isBlank()) {
            try { return Path.of(f.toString().strip()); } catch (InvalidPathException ex) { /* fall back */ }
        }
        return defaultFolder();
    }

    public boolean encrypt() { return !Boolean.FALSE.equals(settings().get("encrypt")); }

    public boolean enabled() { return !Boolean.FALSE.equals(settings().get("enabled")); }

    public int keep() {
        Object k = settings().get("keep");
        try { int n = k == null ? DEFAULT_KEEP : Integer.parseInt(k.toString()); return Math.max(1, Math.min(52, n)); }
        catch (NumberFormatException ex) { return DEFAULT_KEEP; }
    }

    boolean hasPassphrase() { return passphrase() != null; }

    String passphrase() {
        Object c = settings().get("passphrase");
        if (c == null || c.toString().isBlank()) return null;
        try { return vault.decrypt(Base64.getDecoder().decode(c.toString())); }
        catch (RuntimeException ex) { return null; }
    }

    /** Thrown for a choice that cannot be saved; the message is for the person. */
    public static class BackupRefusedException extends RuntimeException {
        public BackupRefusedException(String message) { super(message); }
    }

    /**
     * Saves what the Settings sheet sends. A blank folder goes back to the default. A passphrase is saved only when
     * one is sent (12 characters at least), so the sheet never has to show the old one.
     */
    public synchronized Map<String, Object> saveSettings(String folder, Boolean encrypt, Boolean enabled, String passphrase) {
        Map<String, Object> s = settings();
        if (folder != null) {
            String f = folder.strip();
            if (f.isEmpty()) {
                s.remove("folder");
            } else {
                Path p;
                try { p = Path.of(f); } catch (InvalidPathException ex) { throw new BackupRefusedException("That is not a folder path: " + f); }
                if (!p.isAbsolute()) throw new BackupRefusedException("Give the whole path of the folder, starting with the drive.");
                try {
                    Files.createDirectories(p);
                    writeReadMe(p);   // also proves Echo can write here
                } catch (IOException ex) {
                    throw new BackupRefusedException("Echo cannot write in " + p + ". Nothing was changed.");
                }
                s.put("folder", p.toString());
            }
        }
        if (encrypt != null) s.put("encrypt", encrypt);
        if (enabled != null) s.put("enabled", enabled);
        if (passphrase != null && !passphrase.isEmpty()) {
            if (passphrase.length() < MIN_PASSPHRASE) throw new BackupRefusedException("Use at least " + MIN_PASSPHRASE + " characters for the passphrase.");
            String refusal = vault.encryptRefusal();
            if (refusal != null) throw new BackupRefusedException("The passphrase cannot be kept safely here: " + refusal);
            s.put("passphrase", Base64.getEncoder().encodeToString(vault.encrypt(passphrase)));
        }
        writeJson(configDir().resolve(SETTINGS_FILE), s);
        return status();
    }

    // ---- what is in the folder -----------------------------------------------------------------------------

    /** Echo's own backups in the folder, newest first. */
    List<Path> backups() {
        Path dir = folder();
        List<Path> out = new ArrayList<>();
        if (!Files.isDirectory(dir)) return out;
        try (var s = Files.list(dir)) {
            s.filter(Files::isRegularFile).filter(p -> NAME.matcher(p.getFileName().toString()).matches()).forEach(out::add);
        } catch (IOException ex) {
            return out;
        }
        out.sort(Comparator.comparing((Path p) -> p.getFileName().toString().substring(12, 29)).reversed());
        return out;
    }

    static LocalDateTime madeOn(Path p) {
        Matcher m = NAME.matcher(p.getFileName().toString());
        if (!m.matches()) return null;
        return LocalDateTime.parse(m.group(1), STAMP);
    }

    /** True when no backup from the last seven days is in the folder. */
    public boolean due(LocalDateTime now) {
        List<Path> b = backups();
        if (b.isEmpty()) return true;
        LocalDateTime newest = madeOn(b.get(0));
        return newest == null || newest.isBefore(now.minusDays(DUE_DAYS));
    }

    /** What Settings shows. */
    public Map<String, Object> status() {
        Map<String, Object> m = new LinkedHashMap<>();
        LocalDateTime now = LocalDateTime.now();
        m.put("folder", folder().toString());
        m.put("defaultFolder", defaultFolder().toString());
        m.put("customFolder", settings().get("folder") != null);
        m.put("encrypt", encrypt());
        m.put("enabled", enabled());
        m.put("keep", keep());
        m.put("passphraseSet", hasPassphrase());
        m.put("waitingForPassphrase", encrypt() && !hasPassphrase());
        m.put("running", running.get());
        List<Map<String, Object>> list = new ArrayList<>();
        for (Path p : backups()) {
            Map<String, Object> b = new LinkedHashMap<>();
            b.put("name", p.getFileName().toString());
            b.put("made", String.valueOf(madeOn(p)));
            try { b.put("sizeBytes", Files.size(p)); } catch (IOException ex) { b.put("sizeBytes", null); }
            b.put("encrypted", p.getFileName().toString().endsWith(".echobak"));
            list.add(b);
        }
        m.put("backups", list);
        LocalDateTime newest = list.isEmpty() ? null : LocalDateTime.parse(list.get(0).get("made").toString());
        m.put("newest", newest == null ? null : newest.toString());
        m.put("ageDays", newest == null ? null : Duration.between(newest, now).toDays());
        m.put("overdue", newest == null || newest.isBefore(now.minusDays(OVERDUE_DAYS)));
        m.put("last", readJson(logs().resolve(STATE_FILE)));
        return m;
    }

    // ---- making one ----------------------------------------------------------------------------------------

    /** Starts a backup on its own thread. Refused while one runs or when it cannot run. */
    public Map<String, Object> start(String why) {
        String refusal = refusal();
        if (refusal != null) throw new BackupRefusedException(refusal);
        if (!running.compareAndSet(false, true)) throw new BackupRefusedException("A backup is already running.");
        Thread t = new Thread(() -> {
            try { runHolding(why); } finally { running.set(false); }
        }, "echo-backup");
        t.setDaemon(true);
        t.start();
        return status();
    }

    /** Null when a backup may run now, else why not, for the person. */
    String refusal() {
        if (encrypt() && !hasPassphrase()) return "Choose a backup passphrase first (Settings, Backups). Echo encrypts every backup with it.";
        return null;
    }

    /** Runs one backup on this thread (the clock and the specs). Answers the finished state. */
    public Map<String, Object> runNow(String why) {
        String refusal = refusal();
        if (refusal != null) throw new BackupRefusedException(refusal);
        if (!running.compareAndSet(false, true)) throw new BackupRefusedException("A backup is already running.");
        try { return runHolding(why); } finally { running.set(false); }
    }

    private Map<String, Object> runHolding(String why) {
        LocalDateTime started = LocalDateTime.now();
        Map<String, Object> state = new LinkedHashMap<>();
        state.put("state", "running");
        state.put("why", why);
        state.put("started", started.toString());
        writeState(state);
        Path partial = null;
        Path bak = null;
        try {
            Path dir = folder();
            Files.createDirectories(dir);
            writeReadMe(dir);
            boolean enc = encrypt();
            String name = "Echo-backup-" + STAMP.format(started) + (enc ? ".echobak" : ".zip");
            Path target = dir.resolve(name);
            partial = dir.resolve(name + ".partial");

            // 1. the database, by SQL Server itself, into the staging folder (Story 7147: Echo's own, locked)
            Files.createDirectories(staging);
            if (ownStaging) {
                String lockTrouble = folderLock.lock(staging, database.serviceAccount());
                if (lockTrouble != null) state.put("stagingWarning", "The staging folder " + staging + " could not be locked: " + lockTrouble);
                Path old = publicStaging();
                if (old != null) {
                    String oldLeft = emptyCopy(old.resolve(safe(database.name()) + "-staging.bak"));
                    if (oldLeft != null) state.put("stagingWarning", oldLeft);
                }
            }
            bak = staging.resolve(safe(database.name()) + "-staging.bak");
            database.backupTo(bak);
            if (!Files.isRegularFile(bak) || Files.size(bak) == 0) throw new IOException("SQL Server wrote no database backup to " + bak + ".");

            // 2. one zip, encrypted as it is written
            List<Path[]> entries = plan(bak);
            Map<String, Object> manifest = manifest(started, why, entries, enc);
            try (OutputStream raw = Files.newOutputStream(partial);
                 OutputStream out = enc ? BackupCipher.encrypting(raw, passphrase()) : raw;
                 ZipOutputStream zip = new ZipOutputStream(out)) {
                zip.putNextEntry(new ZipEntry("manifest.json"));
                zip.write(JSON.writerWithDefaultPrettyPrinter().writeValueAsBytes(manifest));
                zip.closeEntry();
                for (Path[] e : entries) {
                    ZipEntry z = new ZipEntry(e[0].toString().replace('\\', '/'));
                    z.setTime(Files.getLastModifiedTime(e[1]).toMillis());
                    zip.putNextEntry(z);
                    Files.copy(e[1], zip);
                    zip.closeEntry();
                }
            }

            // 3. read it back before trusting it
            int read = verify(partial, enc);
            if (read != entries.size() + 1) throw new IOException("The backup read back " + read + " parts, not " + (entries.size() + 1) + ". It was not kept as a good backup.");
            Files.move(partial, target, StandardCopyOption.ATOMIC_MOVE);
            partial = null;
            long databaseBytes = Files.size(bak);
            // Story 7147: the unencrypted copy is no longer needed once the backup is read back.
            String left = emptyCopy(bak);
            bak = null;
            if (left != null) state.put("stagingWarning", left);

            // 4. keep four: only now, and only Echo's own names
            List<Path> all = backups();
            List<Path> old = all.size() > keep() ? new ArrayList<>(all.subList(keep(), all.size())) : List.of();
            if (!all.contains(target)) old = List.of();   // never rotate unless the new one is there
            if (!old.isEmpty()) recycler.recycle(old);

            state.put("state", "done");
            state.put("finished", LocalDateTime.now().toString());
            state.put("file", target.toString());
            state.put("sizeBytes", Files.size(target));
            state.put("parts", entries.size() + 1);
            state.put("databaseBytes", databaseBytes);
            state.put("filesCount", manifest.get("filesCount"));
            state.put("encrypted", enc);
            List<String> removed = new ArrayList<>();
            for (Path p : old) removed.add(p.getFileName().toString());
            state.put("removed", removed);
            state.put("message", "Backed up to " + target);
            writeState(state);
            tell(true, state);
        } catch (Exception ex) {
            state.put("state", "failed");
            state.put("finished", LocalDateTime.now().toString());
            state.put("message", ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage());
            if (partial != null) state.put("partial", partial.toString());
            if (bak != null) {
                String left = emptyCopy(bak);   // Story 7147: never leave the unencrypted copy behind a failure either
                bak = null;
                if (left != null) state.put("stagingWarning", left);
            }
            writeState(state);
            tell(false, state);
        } finally {
            if (bak != null) emptyCopy(bak);
        }
        return state;
    }

    static final String READ_ME = "Echo Backups - read me.txt";

    /** One small note in the folder saying what the files are and how to restore one. Rewritten each backup. */
    static void writeReadMe(Path dir) throws IOException {
        Files.writeString(dir.resolve(READ_ME),
            "These are Echo's own backups (Echo-backup-<date>.echobak), made once a week while Echo runs.\r\n"
            + "Each holds the Echo database, Echo's files and its config folder (the keys), encrypted with the\r\n"
            + "backup passphrase chosen in Echo, Settings, Backups. Echo keeps the newest four and sends older ones\r\n"
            + "to the Recycle Bin. It never touches any other file in this folder.\r\n\r\n"
            + "To restore one: restore-echo.cmd in the Echo folder (run as administrator). It asks for the file\r\n"
            + "and the passphrase.\r\n", StandardCharsets.UTF_8);
    }

    /** {name in the zip, file on disk}: the database, then Echo's files, then config. */
    List<Path[]> plan(Path bak) throws IOException {
        List<Path[]> out = new ArrayList<>();
        out.add(new Path[] {Path.of("database", bak.getFileName().toString()), bak});
        addTree(out, filesRoot, Path.of("EchoFiles"));
        if (dailyWorkFiles != null) {
            Path dw = dailyWorkFiles.folder();
            if (dw != null && !dw.normalize().startsWith(filesRoot)) addTree(out, dw, Path.of("DailyWorkFiles"));
        }
        addTree(out, configDir(), Path.of("config"));
        return out;
    }

    private static void addTree(List<Path[]> out, Path root, Path as) throws IOException {
        if (!Files.isDirectory(root)) return;
        Files.walkFileTree(root, new SimpleFileVisitor<>() {
            @Override public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) {
                if (attrs.isRegularFile()) out.add(new Path[] {as.resolve(root.relativize(file)), file});
                return FileVisitResult.CONTINUE;
            }
            @Override public FileVisitResult visitFileFailed(Path file, IOException exc) { return FileVisitResult.CONTINUE; }
        });
    }

    private Map<String, Object> manifest(LocalDateTime made, String why, List<Path[]> entries, boolean enc) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("kind", "Echo backup");
        m.put("made", made.toString());
        m.put("why", why);
        m.put("version", EchoBackup.class.getPackage() == null ? null : EchoBackup.class.getPackage().getImplementationVersion());
        m.put("database", database.name());
        m.put("machine", System.getenv("COMPUTERNAME"));
        m.put("encrypted", enc);
        m.put("filesCount", entries.stream().filter(e -> !e[0].startsWith("database") && !e[0].startsWith("config")).count());
        m.put("configCount", entries.stream().filter(e -> e[0].startsWith("config")).count());
        m.put("restore", "restore-echo.cmd in the Echo folder: it asks for this file and the passphrase.");
        return m;
    }

    /** Opens the backup again and reads every part. Answers how many parts it holds. */
    int verify(Path file, boolean enc) throws IOException {
        int n = 0;
        try (InputStream in = enc ? BackupCipher.decrypting(file, passphrase()) : Files.newInputStream(file);
             ZipInputStream zip = new ZipInputStream(in)) {
            byte[] buf = new byte[1 << 16];
            while (zip.getNextEntry() != null) {
                while (zip.read(buf) >= 0) { /* reading checks each part's CRC */ }
                n++;
            }
        }
        return n;
    }

    private void tell(boolean ok, Map<String, Object> s) {
        if (nook == null) return;
        try {
            StringBuilder b = new StringBuilder();
            if (ok) {
                b.append("**Echo backed itself up.** ").append(size(((Number) s.get("sizeBytes")).longValue()))
                 .append(Boolean.TRUE.equals(s.get("encrypted")) ? ", encrypted" : ", NOT encrypted (switched off in Settings)").append(".\n\n");
                b.append("- **Where:** ").append(s.get("file")).append("\n");
                b.append("- **What:** the database (").append(size(((Number) s.get("databaseBytes")).longValue())).append("), ")
                 .append(s.get("filesCount")).append(" Echo files, and the config folder (the keys)\n");
                b.append("- **Checked:** read back in full before it was kept\n");
                if (s.get("stagingWarning") == null) b.append("- **Unencrypted staging copy:** emptied once the backup was read back\n");
                @SuppressWarnings("unchecked") List<String> removed = (List<String>) s.get("removed");
                b.append("- **Kept:** the newest ").append(keep());
                if (removed != null && !removed.isEmpty()) b.append(". The oldest went to the Recycle Bin: ").append(String.join(", ", removed));
                b.append("\n- **Why now:** ").append(s.get("why")).append("\n");
                if (s.get("stagingWarning") != null) b.append("\n**Look at this:** ").append(s.get("stagingWarning")).append("\n");
                nook.write("notifications", "Echo backup done", b.toString(), "Echo");
            } else {
                b.append("**THE BACKUP FAILED.** Nothing older was removed.\n\n");
                if (s.get("stagingWarning") != null) b.append("**Look at this too:** ").append(s.get("stagingWarning")).append("\n\n");
                b.append("- **What went wrong:** ").append(s.get("message")).append("\n");
                b.append("- **Why it ran:** ").append(s.get("why")).append("\n");
                if (s.get("stagingWarning") == null) b.append("- **Unencrypted staging copy:** none left behind\n");
                b.append("\n");
                b.append("Try **Back up now** in Settings, Backups. Echo tries again at its next daily check.\n");
                nook.write("notifications", "ECHO BACKUP FAILED", b.toString(), "Echo");
            }
        } catch (RuntimeException ex) { /* a notification never breaks a backup */ }
    }

    static String size(long bytes) {
        if (bytes < 1024 * 1024) return String.format("%,d KB", Math.max(1, bytes / 1024));
        return String.format("%.1f MB", bytes / (1024.0 * 1024.0));
    }

    /**
     * Story 7147: empties every staging copy Echo may have left: its own folder's and, for Echo's own staging, the old
     * one in C:\Users\Public. Skipped while a backup runs (that copy is in use). Answers the warnings, if any, and
     * tells the person once per run in the Reading Nook when a copy could not be emptied.
     */
    public List<String> tidyStaging() {
        List<String> warnings = new ArrayList<>();
        if (running.get()) return warnings;
        List<Path> dirs = new ArrayList<>();
        dirs.add(staging);
        if (ownStaging && publicStaging() != null) dirs.add(publicStaging());
        for (Path dir : dirs) {
            if (!Files.isDirectory(dir)) continue;
            try (var s = Files.list(dir)) {
                for (Path p : (Iterable<Path>) s.filter(x -> x.getFileName().toString().endsWith("-staging.bak"))::iterator) {
                    String w = emptyCopy(p);
                    if (w != null) warnings.add(w);
                }
            } catch (IOException | RuntimeException ex) { /* a folder we cannot list holds nothing we can empty */ }
        }
        if (!warnings.isEmpty() && nook != null) {
            try { nook.write("notifications", "Echo found an unencrypted backup copy", String.join("\n\n", warnings) + "\n", "Echo"); }
            catch (RuntimeException ex) { /* a notification never breaks the check */ }
        }
        return warnings;
    }

    /**
     * Story 7147: cuts an unencrypted staging copy to 0 bytes. The file itself stays (house rule: Echo never deletes a
     * file), and SQL Server overwrites it at the next backup. Answers null when the copy is empty or gone, else a
     * warning naming the file, so the person can deal with it.
     */
    static String emptyCopy(Path bak) {
        if (bak == null || !Files.isRegularFile(bak)) return null;
        try {
            if (Files.size(bak) == 0) return null;
            try (FileChannel ch = FileChannel.open(bak, StandardOpenOption.WRITE)) { ch.truncate(0); }
            return null;
        } catch (IOException | RuntimeException ex) {
            return "The unencrypted staging copy " + bak + " could not be emptied (" + ex.getClass().getSimpleName()
                + "). It holds the whole database: move it to the Recycle Bin yourself.";
        }
    }

    /**
     * Story 7147: icacls, with inheritance cut off, so only this person, SYSTEM, Administrators and the SQL Server
     * service reach the folder (C:\Users\Public let every local sign-in read it). When Windows does not know the
     * service's own account, the built-in SERVICE group stands in for it: still no interactive sign-in.
     */
    static String lockWithIcacls(Path dir, String sqlAccount) {
        String user = System.getenv("USERNAME");
        String domain = System.getenv("USERDOMAIN");
        List<String> base = new ArrayList<>(List.of("icacls", dir.toString(), "/inheritance:r", "/grant:r",
            "*S-1-5-18:(OI)(CI)F", "*S-1-5-32-544:(OI)(CI)F"));
        if (user != null && !user.isBlank()) base.add((domain == null || domain.isBlank() ? "" : domain + "\\") + user + ":(OI)(CI)F");
        String first = null;
        for (String sql : new String[] {sqlAccount, "*S-1-5-6"}) {
            if (sql == null || sql.isBlank()) continue;
            List<String> cmd = new ArrayList<>(base);
            cmd.add(sql + ":(OI)(CI)M");
            String trouble = run(cmd);
            if (trouble == null) return null;
            if (first == null) first = trouble;
        }
        return first;
    }

    private static String run(List<String> cmd) {
        try {
            Process p = new ProcessBuilder(cmd).redirectErrorStream(true).start();
            p.getOutputStream().close();
            byte[] out;
            try (InputStream in = p.getInputStream()) { out = in.readAllBytes(); }
            if (!p.waitFor(60, TimeUnit.SECONDS)) { p.destroyForcibly(); return "icacls took too long"; }
            return p.exitValue() == 0 ? null : new String(out, StandardCharsets.UTF_8).strip();
        } catch (IOException ex) {
            return ex.getMessage();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return "interrupted";
        }
    }

    private static String safe(String s) { return s == null ? "Echo" : s.replaceAll("[^A-Za-z0-9_-]", "_"); }

    // ---- state files ---------------------------------------------------------------------------------------

    Map<String, Object> lastState() { return readJson(logs().resolve(STATE_FILE)); }

    private void writeState(Map<String, Object> s) { writeJson(logs().resolve(STATE_FILE), s); }

    /** Remembers small facts between runs in the state file (for example "told about the passphrase"). */
    void mark(String key, Object value) {
        Map<String, Object> s = lastState();
        s.put(key, value);
        writeState(s);
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> readJson(Path p) {
        try {
            if (!Files.isRegularFile(p)) return new LinkedHashMap<>();
            String text = new String(Files.readAllBytes(p), StandardCharsets.UTF_8).trim();
            if (text.isEmpty()) return new LinkedHashMap<>();
            return JSON.readValue(text, LinkedHashMap.class);
        } catch (IOException | RuntimeException ex) {
            return new LinkedHashMap<>();
        }
    }

    static void writeJson(Path p, Map<String, Object> m) {
        try {
            Files.createDirectories(p.getParent());
            Files.writeString(p, JSON.writerWithDefaultPrettyPrinter().writeValueAsString(m), StandardCharsets.UTF_8);
        } catch (IOException ex) {
            throw new IllegalStateException("Could not save " + p.getFileName() + ": " + ex.getMessage());
        }
    }

    // ---- the real database and Recycle Bin -----------------------------------------------------------------

    static Database sqlServer(JdbcTemplate jdbc) {
        return new Database() {
            @Override public String name() { return jdbc.queryForObject("SELECT DB_NAME()", String.class); }
            @Override public String serviceAccount() {
                try {
                    String svc = jdbc.queryForObject("SELECT @@SERVICENAME", String.class);
                    if (svc == null || svc.isBlank()) return null;
                    return "MSSQLSERVER".equalsIgnoreCase(svc) ? "NT SERVICE\\MSSQLSERVER" : "NT SERVICE\\MSSQL$" + svc;
                } catch (RuntimeException ex) {
                    return null;
                }
            }
            @Override public void backupTo(Path file) {
                String db = name().replace("]", "]]");
                String to = file.toString().replace("'", "''");
                jdbc.execute("BACKUP DATABASE [" + db + "] TO DISK = N'" + to + "' WITH COPY_ONLY, INIT, NAME = N'Echo backup (Story 7050)'");
            }
        };
    }

    /** Tony's house rule: a file Echo removes goes to the Recycle Bin, never straight off the disk. */
    static void recycleToBin(List<Path> files) {
        if (files.isEmpty()) return;
        StringBuilder script = new StringBuilder("Add-Type -AssemblyName Microsoft.VisualBasic; ");
        for (Path p : files) {
            script.append("[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile('")
                  .append(p.toString().replace("'", "''")).append("', 'OnlyErrorDialogs', 'SendToRecycleBin'); ");
        }
        try {
            Process proc = new ProcessBuilder("powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script.toString())
                .redirectErrorStream(true).start();
            proc.getOutputStream().close();
            byte[] out;
            try (InputStream in = proc.getInputStream()) { out = in.readAllBytes(); }
            if (!proc.waitFor(120, TimeUnit.SECONDS)) { proc.destroyForcibly(); throw new IllegalStateException("Moving old backups to the Recycle Bin took too long."); }
            if (proc.exitValue() != 0) throw new IllegalStateException("Old backups could not go to the Recycle Bin: " + new String(out, StandardCharsets.UTF_8).strip());
        } catch (IOException ex) {
            throw new IllegalStateException("Old backups could not go to the Recycle Bin: " + ex.getMessage());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Moving old backups to the Recycle Bin was interrupted.");
        }
    }
}
