package com.echo;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * Settings, Backups (Story 7050). Under /api/system/, which ApiClientPathFence keeps from every agent key: an agent
 * can neither start a backup nor read or set the passphrase.
 */
@RestController
public class BackupController {

    private final EchoBackup backup;

    public BackupController(EchoBackup backup) { this.backup = backup; }

    /** The folder, the switches, whether a passphrase is set (never the passphrase), the backups there, the last run. */
    @GetMapping("/api/system/backup")
    public Map<String, Object> status() { return backup.status(); }

    /** {folder?, encrypt?, enabled?, passphrase?}: only what is sent changes. A blank folder means the default. */
    @PutMapping("/api/system/backup")
    public ResponseEntity<?> save(@RequestBody(required = false) SettingsRequest b) {
        if (b == null) return ResponseEntity.badRequest().body(Map.of("error", "Nothing was sent to save."));
        try {
            return ResponseEntity.ok(backup.saveSettings(b.folder(), b.encrypt(), b.enabled(), b.passphrase()));
        } catch (EchoBackup.BackupRefusedException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        }
    }

    /** Back up now. Runs on its own; poll GET for the result. 409 while one runs or before a passphrase is set. */
    @PostMapping("/api/system/backup/run")
    public ResponseEntity<?> run() {
        try {
            return ResponseEntity.ok(backup.start("Back up now, in Settings"));
        } catch (EchoBackup.BackupRefusedException ex) {
            return ResponseEntity.status(409).body(Map.of("error", ex.getMessage()));
        }
    }

    public record SettingsRequest(String folder, Boolean encrypt, Boolean enabled, String passphrase) { }
}
