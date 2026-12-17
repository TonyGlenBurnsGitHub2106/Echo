package com.echo;

import com.echo.MeetingModels.FromStoriesRequest;
import com.echo.MeetingModels.FromStoriesResult;
import com.echo.MeetingModels.Meeting;
import com.echo.MeetingModels.MeetingDraft;
import com.echo.MeetingModels.MeetingType;
import com.echo.MeetingModels.Search;
import com.echo.MeetingModels.StoryCandidate;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Leonardo Story 7114 (Echo, Story 5653): Daily Work's meetings. This checks what is sent (sizes, the day, the time,
 * the rating, the reason a cancelled meeting needs); the procs check that what it names is there and refuse a double
 * post.
 */
@Service
public class MeetingService {

    static final int TITLE_MAX = 200;
    static final int TYPE_MAX = 100;
    static final int REASON_MAX = 500;
    static final int NOTES_MAX = 100_000;
    static final int SEARCH_MAX = 200;
    static final int FROM_STORIES_MAX = 200;
    static final Set<String> WHENS = Set.of("all", "upcoming", "past", "held");

    private final MeetingRepository repo;

    public MeetingService(MeetingRepository repo) { this.repo = repo; }

    // ---- types -------------------------------------------------------------------------------------------------------

    public List<MeetingType> types() { return repo.types(); }

    public MeetingType addType(String name, String user) {
        String n = trim(name);
        if (n.isEmpty()) throw new IllegalArgumentException("Give the kind of meeting a name.");
        if (n.length() > TYPE_MAX) throw new IllegalArgumentException("A kind of meeting's name holds " + TYPE_MAX + " characters at most.");
        return repo.addType(n, user);
    }

    // ---- meetings ----------------------------------------------------------------------------------------------------

    public List<Meeting> search(String q, String from, String to, String when, Integer typeId, Integer teamId,
                                Integer entryId, Boolean includeCancelled, Boolean deleted, Boolean withNotes, Integer top) {
        String text = trim(q);
        if (text.length() > SEARCH_MAX) text = text.substring(0, SEARCH_MAX);
        String w = trim(when).toLowerCase(java.util.Locale.ROOT);
        if (w.isEmpty()) w = "all";
        if (!WHENS.contains(w)) throw new IllegalArgumentException("When is all, upcoming, past or held.");
        LocalDate f = day(from, "from"), t = day(to, "to");
        if (f != null && t != null && t.isBefore(f)) { LocalDate x = f; f = t; t = x; }
        int n = top == null || top < 1 ? 500 : Math.min(top, 5000);
        return repo.search(new Search(text.isEmpty() ? null : text, f, t, w, positive(typeId), positive(teamId), positive(entryId),
            includeCancelled == null || includeCancelled, deleted != null && deleted, withNotes != null && withNotes, n));
    }

    public Meeting get(int id) { return repo.get(id); }

    /** Adds (id 0) or changes a meeting; answers it. */
    public Meeting save(int id, MeetingDraft d, String user) {
        if (d == null) throw new IllegalArgumentException("Nothing to save.");
        String title = trim(d.title());
        if (title.isEmpty()) throw new IllegalArgumentException("Give the meeting a title.");
        if (title.length() > TITLE_MAX) throw new IllegalArgumentException("A title holds " + TITLE_MAX + " characters at most.");
        LocalDate day = day(d.meetingDate(), "day");
        if (day == null) throw new IllegalArgumentException("Give the meeting its day.");
        String time = time(d.startTime());
        Integer rating = rating(d.rating());
        boolean cancelled = d.cancelled() != null && d.cancelled();
        String reason = trim(d.cancelledReason());
        if (cancelled && reason.isEmpty()) throw new IllegalArgumentException("Say why the meeting was cancelled.");
        if (cancelled && reason.length() > REASON_MAX) throw new IllegalArgumentException("The reason holds " + REASON_MAX + " characters at most.");
        String notes = d.notes() == null ? "" : d.notes().strip();
        if (notes.length() > NOTES_MAX) throw new IllegalArgumentException("Those notes are too long.");
        int saved = repo.save(id, title, day, time, positive(d.typeId()), positive(d.teamId()), rating, cancelled,
            cancelled ? reason : null, notes.isEmpty() ? null : notes, positive(d.entryId()), user);
        Meeting m = repo.get(saved);
        if (m == null) throw new SaveRefusedException("The meeting was saved, but Echo could not read it back. Look for it in the list.");
        return m;
    }

    /** Answers the meeting, or null when it is gone or deleted. */
    public Meeting setRating(int id, Integer rating, String user) {
        return repo.setRating(id, rating(rating), user) ? repo.get(id) : null;
    }

    public boolean delete(int id, String user) { return repo.delete(id, user); }

    public boolean restore(int id, String user) { return repo.restore(id, user); }

    // ---- bring in from stories ---------------------------------------------------------------------------------------

    public List<StoryCandidate> storyCandidates(String q) {
        String text = trim(q);
        if (text.length() > SEARCH_MAX) text = text.substring(0, SEARCH_MAX);
        return repo.storyCandidates(text.isEmpty() ? null : text, 300);
    }

    /**
     * Each story is made into meetings in its own transaction (the proc), so one refused story does not stop the rest;
     * the answer names what was refused and why.
     */
    public FromStoriesResult fromStories(FromStoriesRequest req, String user) {
        if (req == null || req.entryIds() == null || req.entryIds().isEmpty()) throw new IllegalArgumentException("Pick the stories to bring in.");
        Set<Integer> ids = new LinkedHashSet<>();
        for (Integer i : req.entryIds()) if (i != null && i > 0) ids.add(i);
        if (ids.isEmpty()) throw new IllegalArgumentException("Pick the stories to bring in.");
        if (ids.size() > FROM_STORIES_MAX) throw new IllegalArgumentException("Bring in " + FROM_STORIES_MAX + " stories at most at a time.");
        boolean perDay = req.perDay() == null || req.perDay();
        List<Integer> made = new ArrayList<>();
        List<String> refused = new ArrayList<>();
        int moved = 0;
        for (Integer id : ids) {
            try {
                made.addAll(repo.fromStory(id, positive(req.typeId()), perDay, user));
                moved++;
            } catch (SaveRefusedException ex) {
                refused.add("W-" + id + ": " + ex.getMessage());
            } catch (RuntimeException ex) {   // any other failure: this story stays as it was, the rest go on
                refused.add("W-" + id + ": Echo could not bring it in. Nothing was changed on it.");
            }
        }
        return new FromStoriesResult(made, moved, refused);
    }

    // ---- helpers -----------------------------------------------------------------------------------------------------

    static String trim(String s) { return s == null ? "" : s.strip(); }

    static Integer positive(Integer v) { return v == null || v <= 0 ? null : v; }

    static Integer rating(Integer r) {
        if (r == null || r == 0) return null;
        if (r < 1 || r > 5) throw new IllegalArgumentException("A rating is 1 to 5 stars.");
        return r;
    }

    /** HH:mm (a single-digit hour is padded), or null when blank. */
    static String time(String s) {
        String t = trim(s);
        if (t.isEmpty()) return null;
        if (t.matches("\\d:\\d\\d")) t = "0" + t;
        if (!t.matches("([01]\\d|2[0-3]):[0-5]\\d")) throw new IllegalArgumentException("The start time must look like 09:30.");
        return t;
    }

    static LocalDate day(String s, String what) {
        String t = trim(s);
        if (t.isEmpty()) return null;
        try {
            return LocalDate.parse(t.length() > 10 ? t.substring(0, 10) : t);
        } catch (DateTimeParseException ex) {
            throw new IllegalArgumentException("The " + what + " must be a date like 2026-12-17.");
        }
    }
}
