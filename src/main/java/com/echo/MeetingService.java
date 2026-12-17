package com.echo;

import com.echo.MeetingModels.AttendeesRequest;
import com.echo.MeetingModels.Detail;
import com.echo.MeetingModels.FromStoriesRequest;
import com.echo.MeetingModels.LinkDraft;
import com.echo.MeetingModels.MinuteDraft;
import com.echo.MeetingModels.NoteDraft;
import com.echo.MeetingModels.StoryFile;
import com.echo.MeetingModels.FromStoriesResult;
import com.echo.MeetingModels.Meeting;
import com.echo.MeetingModels.MeetingDraft;
import com.echo.MeetingModels.MeetingType;
import com.echo.MeetingModels.Search;
import com.echo.MeetingModels.StoryCandidate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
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

    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(MeetingService.class);

    static final int TITLE_MAX = 200;
    static final int TYPE_MAX = 100;
    static final int REASON_MAX = 500;
    static final int NOTES_MAX = 100_000;
    static final int SEARCH_MAX = 200;
    static final int FROM_STORIES_MAX = 200;
    static final Set<String> WHENS = Set.of("all", "upcoming", "past", "held");

    static final int LABEL_MAX = 200;
    static final int MINUTE_MAX = 2000;
    static final int URL_MAX = 1000;
    static final int LINK_NAME_MAX = 200;
    static final int ATTENDEES_MAX = 200;
    static final Set<String> MINUTE_KINDS = Set.of("note", "decision", "action");
    static final Set<String> ATTENDANCE = Set.of("attended", "declined");   // Story 7118

    private final MeetingRepository repo;
    private final MeetingFileService files;   // Story 7115: Bring in from stories copies a story's files onto its meetings

    public MeetingService(MeetingRepository repo) { this(repo, null); }

    @Autowired
    public MeetingService(MeetingRepository repo, MeetingFileService files) { this.repo = repo; this.files = files; }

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

    /** Story 7118: attended | declined | blank (open again). Answers the meeting, or null when it is gone or deleted. */
    public Meeting setAttendance(int id, String attendance, String user) {
        String code = trim(attendance).toLowerCase(java.util.Locale.ROOT);
        if (code.isEmpty() || "open".equals(code)) code = null;
        if (code != null && !ATTENDANCE.contains(code)) throw new IllegalArgumentException("Attendance is attended, declined, or open.");
        return repo.setAttendance(id, code, user) ? repo.get(id) : null;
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
                try { copyStoryFiles(id, user, refused); }   // Story 7115: the story's files follow it
                catch (RuntimeException ex) { refused.add("W-" + id + ": its meetings were made, but not every file was copied."); }
            } catch (SaveRefusedException ex) {
                refused.add("W-" + id + ": " + ex.getMessage());
            } catch (RuntimeException ex) {   // any other failure: this story stays as it was, the rest go on
                refused.add("W-" + id + ": Echo could not bring it in. Nothing was changed on it.");
            }
        }
        return new FromStoriesResult(made, moved, refused);
    }

    /**
     * Story 7115: each of the story's files is copied onto the meeting stp_Meeting_FromStoryFiles names (the meeting of a
     * note it was linked to, else the meeting of the day it was added, else the last one), and linked again to those
     * notes. The story's own copy is untouched (the story is only soft-deleted). A file that cannot be copied is named in
     * refused; the meetings stay.
     */
    void copyStoryFiles(int entryId, String user, List<String> refused) {
        if (files == null) return;
        List<StoryFile> list;
        try { list = repo.storyFiles(entryId); }
        catch (RuntimeException ex) { list = null; }
        if (list == null) { refused.add("W-" + entryId + ": its meetings were made, but its files could not be read, so none were copied."); return; }
        for (StoryFile f : list) {
            String name = f.title() == null || f.title().isBlank() ? f.originalFileName() : f.title();
            int fileId;
            try {
                Path src = Path.of(f.storedFolder()).resolve(f.storedFileName());
                if (!Files.isRegularFile(src)) { refused.add("W-" + entryId + ": the file \"" + name + "\" was not copied: its bytes were not found."); continue; }
                long size = Files.size(src);
                try (InputStream in = Files.newInputStream(src)) {
                    fileId = files.upload(f.meetingId(), f.title(), f.notes(), f.originalFileName(), f.contentType(), size, in,
                        f.uploadedBy() == null ? user : f.uploadedBy()).id();
                }
            } catch (Exception ex) {
                // never the exception's own words: a file system message names a server path
                log.warn("Meetings: could not copy file {} of story {}: {}", f.fileId(), entryId, ex.toString());
                refused.add("W-" + entryId + ": the file \"" + name + "\" was not copied.");
                continue;
            }
            for (Integer noteId : f.meetingNoteIds() == null ? List.<Integer>of() : f.meetingNoteIds()) {
                try { repo.linkNoteFile(noteId, fileId, user); }
                catch (RuntimeException ex) { refused.add("W-" + entryId + ": \"" + name + "\" was copied but not linked to its note."); }
            }
        }
    }
    // ---- Leonardo Story 7115: notes, who was there, minutes, links, files on notes ----------------------------------

    /** Everything the meeting's own page shows; null when there is no such meeting. */
    public Detail detail(int id) {
        Meeting m = repo.get(id);
        if (m == null) return null;
        return new Detail(m, repo.notes(id), repo.attendees(id), repo.minutes(id), repo.links(id), repo.noteFiles(id));
    }

    /** Adds (noteId 0) or changes a note; a label alone is the note. Answers its id. */
    public int saveNote(int meetingId, int noteId, NoteDraft d, String user) {
        if (d == null) throw new IllegalArgumentException("Nothing to save.");
        LocalDate day = day(d.noteDate(), "day");
        if (day == null) throw new IllegalArgumentException("A note needs its day.");
        String label = trim(d.label()), text = d.text() == null ? "" : d.text().strip();
        if (label.length() > LABEL_MAX) throw new IllegalArgumentException("A label holds " + LABEL_MAX + " characters at most.");
        if (text.isEmpty() && label.isEmpty()) throw new IllegalArgumentException("Write the note, or give it a label.");
        if (text.length() > NOTES_MAX) throw new IllegalArgumentException("That note is too long.");
        return repo.saveNote(noteId, meetingId, day, label.isEmpty() ? null : label, text.isEmpty() ? label : text, user);
    }

    public boolean deleteNote(int noteId) { return repo.deleteNote(noteId); }

    /** Sets who was there (the whole list; empty = nobody). Answers how many. */
    public int setAttendees(int meetingId, AttendeesRequest req, String user) {
        Set<Integer> ids = new LinkedHashSet<>();
        if (req != null && req.contactIds() != null) for (Integer i : req.contactIds()) if (i != null && i > 0) ids.add(i);
        if (ids.size() > ATTENDEES_MAX) throw new IllegalArgumentException("A meeting holds " + ATTENDEES_MAX + " people at most.");
        StringBuilder csv = new StringBuilder();
        for (Integer i : ids) { if (csv.length() > 0) csv.append(','); csv.append(i); }
        return repo.setAttendees(meetingId, csv.toString(), user);
    }

    /** Adds (minuteId 0) or changes a line of the minutes. Answers its id. */
    public int saveMinute(int meetingId, int minuteId, MinuteDraft d, String user) {
        if (d == null) throw new IllegalArgumentException("Nothing to save.");
        String kind = trim(d.kind()).toLowerCase(java.util.Locale.ROOT);
        if (kind.isEmpty()) kind = "note";
        if (!MINUTE_KINDS.contains(kind)) throw new IllegalArgumentException("A minute is a note, a decision or an action item.");
        String text = trim(d.text());
        if (text.isEmpty()) throw new IllegalArgumentException("Write what was said, decided or to be done.");
        if (text.length() > MINUTE_MAX) throw new IllegalArgumentException("A line of the minutes holds " + MINUTE_MAX + " characters at most.");
        boolean action = "action".equals(kind);
        LocalDate due = action ? day(d.dueDate(), "due day") : null;
        boolean done = action && d.done() != null && d.done();
        return repo.saveMinute(minuteId, meetingId, kind, text, positive(d.contactId()), due, done, user);
    }

    public boolean setMinuteDone(int minuteId, Boolean done, String user) { return repo.setMinuteDone(minuteId, done != null && done, user); }

    public boolean deleteMinute(int minuteId) { return repo.deleteMinute(minuteId); }

    /** Adds (linkId 0) or changes a web link. Any address but javascript:, vbscript: and data:. Answers its id. */
    public int saveLink(int meetingId, int linkId, LinkDraft d, String user) {
        if (d == null) throw new IllegalArgumentException("Nothing to save.");
        String url = trim(d.url()), name = trim(d.name());
        if (url.isEmpty()) throw new IllegalArgumentException("A link needs its address.");
        if (url.length() > URL_MAX) throw new IllegalArgumentException("An address holds " + URL_MAX + " characters at most.");
        if (name.length() > LINK_NAME_MAX) throw new IllegalArgumentException("A link's name holds " + LINK_NAME_MAX + " characters at most.");
        if (url.indexOf('\t') >= 0 || url.indexOf('\n') >= 0 || url.indexOf('\r') >= 0) throw new IllegalArgumentException("A link cannot hold a tab or a line break.");
        DailyWorkService.refuseScript(url);
        return repo.saveLink(linkId, meetingId, url, name.isEmpty() ? null : name, user);
    }

    public boolean deleteLink(int linkId) { return repo.deleteLink(linkId); }

    public void linkNoteFile(int noteId, Integer fileId, String user) {
        if (fileId == null || fileId <= 0) throw new IllegalArgumentException("Pick the file.");
        repo.linkNoteFile(noteId, fileId, user);
    }

    public boolean unlinkNoteFile(int noteId, int fileId) { return repo.unlinkNoteFile(noteId, fileId); }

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
