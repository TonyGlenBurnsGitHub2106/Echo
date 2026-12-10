package com.echo;

import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Story 7063 (Echo, Story 5653), from the public-repo security review (7062, finding M3): the password re-typed before
 * API Clients is now remembered on the SERVER too, not only in the browser. A successful
 * POST /api/auth/verify-password marks that person for {@link #WINDOW_MS}; every change under /api/api-clients needs a
 * fresh mark. So a stolen 15-minute sign-in token, or a script injected into a page, cannot mint an agent key without
 * the password. Held in memory only: a restart forgets it, and the page simply asks for the password again.
 */
@Component
public class StepUpRegistry {

    /** The same 15 minutes the page remembers (stepup-gate.js REMEMBER_MS). */
    static final long WINDOW_MS = 15L * 60 * 1000;

    private final Map<String, Long> confirmedAt = new ConcurrentHashMap<>();

    /** The person just re-typed the right password. */
    public void confirm(String username) {
        if (username != null && !username.isBlank()) confirmedAt.put(username.toLowerCase(), System.currentTimeMillis());
    }

    /** True when the person re-typed the password in the last 15 minutes. */
    public boolean isFresh(String username) {
        if (username == null) return false;
        Long at = confirmedAt.get(username.toLowerCase());
        return at != null && System.currentTimeMillis() - at < WINDOW_MS;
    }
}
