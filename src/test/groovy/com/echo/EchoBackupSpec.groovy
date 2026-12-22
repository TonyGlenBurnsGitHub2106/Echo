package com.echo

import java.nio.file.Files
import java.nio.file.Path
import java.time.LocalDateTime
import java.util.zip.ZipInputStream

/** Story 7050: Echo backs itself up -- what goes in, the check, keeping four, the settings, the notifications. */
class EchoBackupSpec extends EchoSpockBaseSpec {

    static final String PASS = 'correct horse battery'

    Path home = Files.createTempDirectory('echo-backup-spec')
    Path folder = home.resolve('OneDrive').resolve('Echo Backups')
    Path staging = home.resolve('staging')
    List<Path> recycled = []
    boolean dbFails = false
    boolean dbWritesThenFails = false
    ReadingNookService nook = Mock()
    LoginVault vault = new LoginVault(Base64.encoder.encodeToString((1..32).collect { it as byte } as byte[]))

    EchoBackup.Database db = new EchoBackup.Database() {
        String name() { 'EchoSpec' }
        void backupTo(Path file) {
            if (dbFails) throw new IllegalStateException('SQL Server said no')
            Files.write(file, 'pretend database'.bytes)
            if (dbWritesThenFails) throw new IllegalStateException('SQL Server stopped half way')
        }
        String serviceAccount() { 'NT SERVICE\\MSSQL$SPEC' }
    }

    EchoBackup backup = new EchoBackup(home, 'EchoFiles', staging.toString(), db, { List<Path> files -> recycled.addAll(files) } as EchoBackup.Recycler,
        vault, nook, null)

    def setup() {
        Files.createDirectories(home.resolve('EchoFiles/solutions/1'))
        Files.writeString(home.resolve('EchoFiles/solutions/1/a.txt'), 'a file')
        Files.createDirectories(home.resolve('config'))
        Files.writeString(home.resolve('config/application-local.properties'), 'echo.login.vault.key=xyz')
    }

    private Map<String, Object> ready(boolean encrypt = true) {
        backup.saveSettings(folder.toString(), encrypt, null, encrypt ? PASS : null)
    }

    private List<String> partsOf(Path f, boolean enc) {
        List<String> names = []
        InputStream raw = enc ? BackupCipher.decrypting(f, PASS) : Files.newInputStream(f)
        new ZipInputStream(raw).withCloseable { z ->
            def e
            while ((e = z.nextEntry) != null) names << e.name
        }
        return names
    }

    def "a backup should be refused until a passphrase is chosen"() {

        when:
        backup.runNow('spec')

        then:
        EchoBackup.BackupRefusedException ex = thrown()
        ex.message.contains('passphrase')
        !Files.exists(folder)
    }

    def "a backup should hold the database, Echo's files, the config and a manifest, encrypted"() {

        given:
        ready()

        when:
        Map<String, Object> s = backup.runNow('spec')
        Path f = Path.of(s.file as String)

        then:
        s.state == 'done'
        f.fileName.toString() ==~ /Echo-backup-\d{4}-\d{2}-\d{2}-\d{6}\.echobak/
        partsOf(f, true).containsAll(['manifest.json', 'database/EchoSpec-staging.bak', 'EchoFiles/solutions/1/a.txt',
                                      'config/application-local.properties', 'config/backup.json'])
        !Files.exists(folder.resolve(f.fileName.toString() + '.partial'))
        Files.exists(folder.resolve(EchoBackup.READ_ME))
        1 * nook.write('notifications', 'Echo backup done', { it.contains('Checked') && it.contains('encrypted') }, 'Echo')
    }

    def "with encryption switched off the backup should be a plain zip"() {

        given:
        ready(false)

        when:
        Map<String, Object> s = backup.runNow('spec')

        then:
        s.state == 'done'
        (s.file as String).endsWith('.zip')
        partsOf(Path.of(s.file as String), false).contains('database/EchoSpec-staging.bak')
    }

    def "the passphrase should never be kept in plain text"() {

        when:
        ready()

        then:
        !Files.readString(home.resolve('config/backup.json')).contains(PASS)
        backup.status().passphraseSet == true
    }

    def "keeping four should send only Echo's own older backups to the Recycle Bin, after the new one is checked"() {

        given:
        ready()
        Files.createDirectories(folder)
        ['2026-01-01-010000', '2026-01-08-010000', '2026-01-15-010000', '2026-01-22-010000'].each {
            Files.writeString(folder.resolve("Echo-backup-${it}.echobak"), 'old')
        }
        Files.writeString(folder.resolve('Tony notes.txt'), 'not Echo\'s')
        Files.writeString(folder.resolve('Echo-backup-2026-01-01-010000.echobak.copy'), 'not Echo\'s name')

        when:
        Map<String, Object> s = backup.runNow('spec')

        then:
        s.state == 'done'
        recycled*.fileName*.toString() == ['Echo-backup-2026-01-01-010000.echobak']
        s.removed == ['Echo-backup-2026-01-01-010000.echobak']
    }

    def "a failed backup should remove nothing, say so loudly and leave no half file"() {

        given:
        ready()
        Files.createDirectories(folder)
        (1..5).each { Files.writeString(folder.resolve("Echo-backup-2026-01-0${it}-010000.echobak"), 'old') }
        dbFails = true

        when:
        Map<String, Object> s = backup.runNow('spec')

        then:
        s.state == 'failed'
        s.message == 'SQL Server said no'
        recycled.isEmpty()
        1 * nook.write('notifications', 'ECHO BACKUP FAILED', { it.contains('SQL Server said no') }, 'Echo')
        backup.status().last.state == 'failed'
    }

    // ---- Story 7147: the unencrypted staging copy --------------------------------------------------------

    def "a good backup should leave the unencrypted staging copy empty, and say so"() {

        given:
        ready()

        when:
        Map<String, Object> s = backup.runNow('spec')
        Path bak = staging.resolve('EchoSpec-staging.bak')

        then:
        s.state == 'done'
        s.databaseBytes == 'pretend database'.bytes.length
        Files.exists(bak)
        Files.size(bak) == 0
        s.stagingWarning == null
        1 * nook.write('notifications', 'Echo backup done', { it.contains('Unencrypted staging copy:** emptied') }, 'Echo')
    }

    def "a backup that fails after SQL Server wrote the copy should still empty it"() {

        given:
        ready()
        dbWritesThenFails = true

        when:
        Map<String, Object> s = backup.runNow('spec')

        then:
        s.state == 'failed'
        Files.size(staging.resolve('EchoSpec-staging.bak')) == 0
        1 * nook.write('notifications', 'ECHO BACKUP FAILED', { it.contains('none left behind') }, 'Echo')
    }

    def "Echo's own staging folder should sit beside config and be locked for the SQL Server service"() {

        given:
        List<List<Object>> locks = []
        EchoBackup own = new EchoBackup(home, 'EchoFiles', '', db, { List<Path> files -> recycled.addAll(files) } as EchoBackup.Recycler,
            vault, nook, null, { Path dir, String acct -> locks << [dir, acct]; null } as EchoBackup.FolderLock)
        own.saveSettings(folder.toString(), true, null, PASS)

        when:
        Map<String, Object> s = own.runNow('spec')

        then:
        s.state == 'done'
        locks == [[home.resolve('backup-staging'), 'NT SERVICE\\MSSQL$SPEC']]
        Files.size(home.resolve('backup-staging').resolve('EchoSpec-staging.bak')) == 0
    }

    def "a staging folder that cannot be locked should not stop the backup, but the notification should say so"() {

        given:
        EchoBackup own = new EchoBackup(home, 'EchoFiles', '', db, { List<Path> files -> recycled.addAll(files) } as EchoBackup.Recycler,
            vault, nook, null, { Path dir, String acct -> 'Access is denied.' } as EchoBackup.FolderLock)
        own.saveSettings(folder.toString(), true, null, PASS)

        when:
        Map<String, Object> s = own.runNow('spec')

        then:
        s.state == 'done'
        (s.stagingWarning as String).contains('Access is denied.')
        1 * nook.write('notifications', 'Echo backup done', { it.contains('Look at this') && it.contains('Access is denied.') }, 'Echo')
    }

    def "a staging folder named in the settings should never be locked"() {

        given:
        int locked = 0
        EchoBackup named = new EchoBackup(home, 'EchoFiles', staging.toString(), db, { List<Path> files -> } as EchoBackup.Recycler,
            vault, nook, null, { Path dir, String acct -> locked++; null } as EchoBackup.FolderLock)
        named.saveSettings(folder.toString(), true, null, PASS)

        when:
        named.runNow('spec')

        then:
        locked == 0
    }

    def "tidying should empty a staging copy left behind and touch nothing else in the folder"() {

        given:
        Files.createDirectories(staging)
        Files.write(staging.resolve('EchoSpec-staging.bak'), new byte[2048])
        Files.writeString(staging.resolve('notes.txt'), 'not Echo\'s')

        when:
        List<String> warnings = backup.tidyStaging()

        then:
        warnings.isEmpty()
        Files.size(staging.resolve('EchoSpec-staging.bak')) == 0
        Files.readString(staging.resolve('notes.txt')) == 'not Echo\'s'
        0 * nook.write(*_)
    }

    def "emptying should leave an empty or missing copy alone and cut a full one to nothing"() {

        given:
        Path full = home.resolve('full.bak')
        Files.write(full, new byte[4096])
        Path empty = home.resolve('empty.bak')
        Files.write(empty, new byte[0])

        expect:
        EchoBackup.emptyCopy(full) == null
        Files.size(full) == 0
        EchoBackup.emptyCopy(empty) == null
        EchoBackup.emptyCopy(home.resolve('missing.bak')) == null
        EchoBackup.emptyCopy(null) == null
    }

    def "due should be true with no backup, or none from the last seven days"() {

        given:
        ready()
        Files.createDirectories(folder)
        LocalDateTime now = LocalDateTime.of(2026, 12, 9, 12, 0)

        expect:
        backup.due(now)

        when:
        Files.writeString(folder.resolve('Echo-backup-2026-12-01-120000.echobak'), 'x')

        then:
        backup.due(now)

        when:
        Files.writeString(folder.resolve('Echo-backup-2026-12-03-120000.echobak'), 'x')

        then:
        !backup.due(now)
    }

    def "settings should refuse a short passphrase, a relative folder, and keep what was not sent"() {

        when:
        backup.saveSettings(null, null, null, 'short')

        then:
        EchoBackup.BackupRefusedException a = thrown()
        a.message.contains('12 characters')

        when:
        backup.saveSettings('relative\\folder', null, null, null)

        then:
        EchoBackup.BackupRefusedException b = thrown()
        b.message.contains('whole path')

        when:
        ready()
        Map<String, Object> s = backup.saveSettings(null, null, false, null)

        then:
        s.folder == folder.toString()
        s.encrypt == true
        s.enabled == false
        s.passphraseSet == true
    }

    def "a blank folder should go back to the default"() {

        given:
        ready()

        when:
        Map<String, Object> s = backup.saveSettings('', null, null, null)

        then:
        s.customFolder == false
        s.folder == EchoBackup.defaultFolder().toString()
    }

    def "status should list Echo's backups newest first and call a week-old one fine, nine days overdue"() {

        given:
        ready()
        Files.createDirectories(folder)
        String recent = LocalDateTime.now().minusDays(2).format(EchoBackup.STAMP)
        Files.writeString(folder.resolve("Echo-backup-${recent}.echobak"), 'x')
        Files.writeString(folder.resolve('Echo-backup-2020-01-01-000000.zip'), 'x')

        when:
        Map<String, Object> s = backup.status()

        then:
        s.backups*.name == ["Echo-backup-${recent}.echobak".toString(), 'Echo-backup-2020-01-01-000000.zip']
        s.ageDays == 2
        s.overdue == false
        s.backups[1].encrypted == false
    }

    def "size should read in KB below a megabyte and MB above"() {

        expect:
        EchoBackup.size(bytes) == text

        where:
        bytes           || text
        10              || '1 KB'
        5 * 1024        || '5 KB'
        3 * 1024 * 1024 || '3.0 MB'
    }
}
