package com.echo;

import java.util.LinkedHashMap;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.dao.TransientDataAccessResourceException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.CannotGetJdbcConnectionException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * Story 6957 (Story 5653): when the database cannot answer (no connection from the pool, the
 * connection dropped, a query timed out), every API call answers 503 with a plain sentence and
 * {@code databaseDown: true} instead of a bare 500. The sign-in pages read that and say "Echo cannot
 * reach its database right now" with what to do, instead of asking for a password as if it were
 * wrong (2026-12-04: SQL Server at work starved for memory and every page showed a sign-in box).
 */
@RestControllerAdvice
public class DatabaseUnavailableErrors {

    private static final Logger log = LoggerFactory.getLogger(DatabaseUnavailableErrors.class);

    static final String MESSAGE = "Echo cannot reach its database right now. You are still signed in. "
        + "Close a heavy program or two, wait a minute and try again. If it lasts, restart SQL Server, then Echo.";

    @ExceptionHandler({ CannotGetJdbcConnectionException.class, DataAccessResourceFailureException.class,
                        TransientDataAccessResourceException.class, QueryTimeoutException.class })
    public ResponseEntity<Map<String, Object>> databaseDown(Exception ex) {
        log.warn("The database is not answering: {}", ex.getMessage());
        return body();
    }

    static ResponseEntity<Map<String, Object>> body() {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("ok", false);
        b.put("databaseDown", true);
        b.put("error", MESSAGE);     // the sign-in pages read "error"
        b.put("message", MESSAGE);   // agents read "message" (api-spec.md, error bodies)
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(b);
    }
}
