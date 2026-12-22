package com.echo;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * The clock behind Echo's backups (Story 7050). Tony's rule: once a day Echo checks whether a backup from the last
 * seven days exists, and makes one if not. Also a few minutes after Echo starts, so a machine that was off for a
 * week catches up the same morning. Nothing here touches Claude or any agent: it is Echo talking to its own
 * database and folders. Switched off in the specs ({@code echo.backup.clock=false}).
 */
@Component
public class EchoBackupClock {

    static final long FIRST_CHECK_MINUTES = 5;
    static final long CHECK_EVERY_HOURS = 24;

    private final EchoBackup backup;
    private final ReadingNookService nook;
    private final boolean on;
    private ScheduledExecutorService timer;

    public EchoBackupClock(EchoBackup backup, ReadingNookService nook, @Value("${echo.backup.clock:true}") boolean on) {
        this.backup = backup;
        this.nook = nook;
        this.on = on;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void start() {
        if (!on || timer != null) return;
        timer = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "echo-backup-clock");
            t.setDaemon(true);
            return t;
        });
        timer.scheduleWithFixedDelay(this::check, FIRST_CHECK_MINUTES * 60, CHECK_EVERY_HOURS * 3600, TimeUnit.SECONDS);
    }

    /** One check: does nothing unless backups are on and no backup from the last seven days exists. */
    String check() {
        // Story 7147: empty any unencrypted staging copy left behind (the old one in C:\Users\Public included) at
        // every check, so an update fixes it within minutes of Echo starting, not at the next weekly backup.
        try { backup.tidyStaging(); } catch (RuntimeException ex) { /* never stops the check */ }
        try {
            if (!backup.enabled()) return "off";
            if (!backup.due(LocalDateTime.now())) return "not due";
            if (backup.refusal() != null) {
                // Once only: say backups wait for a passphrase, then stay quiet until one is chosen.
                if (!Boolean.TRUE.equals(backup.lastState().get("toldNeedsPassphrase"))) {
                    nook.write("notifications", "Echo backups are waiting for a passphrase",
                        "Echo now backs itself up once a week, encrypted, to a folder in your OneDrive. "
                        + "It needs a passphrase first.\n\n"
                        + "**Go to:** Echo main menu, Settings, Backups, then Choose a passphrase. "
                        + "Keep a copy in your password manager: a backup cannot be opened without it.\n", "Echo");
                    backup.mark("toldNeedsPassphrase", true);
                }
                return "waiting for a passphrase";
            }
            backup.runNow("the daily check found no backup from the last 7 days");
            return "backed up";
        } catch (RuntimeException ex) {
            return "error: " + ex.getMessage();
        }
    }
}
