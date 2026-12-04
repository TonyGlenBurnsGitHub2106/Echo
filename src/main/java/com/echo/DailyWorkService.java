package com.echo;

import com.echo.DailyWorkModels.Contact;
import com.echo.DailyWorkModels.Entry;
import com.echo.DailyWorkModels.EntryDraft;
import com.echo.DailyWorkModels.Filter;
import com.echo.DailyWorkModels.Kind;
import com.echo.DailyWorkModels.Lookups;
import com.echo.DailyWorkModels.Note;
import com.echo.DailyWorkModels.NoteDraft;
import com.echo.DailyWorkModels.Team;
import com.echo.DailyWorkModels.WebLink;

import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;

/**
 * Story 6852 (Daily Work): the rules in front of the procs. The procs check everything again
 * (they are the last word); this layer turns obviously bad input into a plain 400 before a
 * round trip, trims what was typed, and drops blank links and repeated contacts.
 */
@Service
public class DailyWorkService {

    static final int MAX_WORK_DONE = 1000;
    static final int MAX_TITLE = 200;          // Story 6933
    static final int MAX_STORY_REF = 400;
    static final int MAX_NAME      = 100;
    static final int MAX_CONTACT   = 150;
    static final int MAX_LINKS     = 50;
    static final int MAX_CONTACTS  = 50;
    static final int MAX_LINK_NAME = 200;     // Story 6934
    static final int MAX_NOTES     = 500;     // Story 6934

    private final DailyWorkRepository repo;

    public DailyWorkService(DailyWorkRepository repo) { this.repo = repo; }

    public Lookups lookups() {
        return new Lookups(repo.listTeams(), repo.listContacts(), repo.listKinds());
    }

    public Team addTeam(String name) {
        return repo.saveTeam(name(name, MAX_NAME, "A team"));
    }

    public Contact addContact(String name, Integer teamId) {
        return repo.saveContact(name(name, MAX_CONTACT, "A contact"), positiveOrNull(teamId));
    }

    public Kind addKind(String name) {
        return repo.saveKind(name(name, MAX_NAME, "A kind of work"));
    }

    public List<Entry> search(Filter f) {
        if (f.fromDate() != null && f.toDate() != null && f.toDate().isBefore(f.fromDate()))
            throw new IllegalArgumentException("The To date is before the From date.");
        String text = f.text() == null ? null : f.text().trim();
        if (text != null && text.length() > 200) text = text.substring(0, 200);
        int top = f.top() <= 0 ? 500 : Math.min(f.top(), 2000);
        return repo.search(new Filter(f.fromDate(), f.toDate(), text == null || text.isEmpty() ? null : text,
            positiveOrNull(f.contactId()), positiveOrNull(f.teamId()), f.followUpOnly(), top, f.activity()));
    }

    /**
     * Story 6934: the dated notes in a span of days, or every note of the given stories (for the
     * Days view and Print). At least one of the three must be given.
     */
    public List<Note> searchNotes(LocalDate from, LocalDate to, List<Integer> entryIds, int top) {
        if (from != null && to != null && to.isBefore(from))
            throw new IllegalArgumentException("The To date is before the From date.");
        List<Integer> ids = entryIds == null ? List.of()
            : new ArrayList<>(new LinkedHashSet<>(entryIds.stream().filter(x -> x != null && x > 0).toList()));
        if (ids.size() > 2000) throw new IllegalArgumentException("Ask for the notes of up to 2000 stories at a time.");
        if (from == null && to == null && ids.isEmpty())
            throw new IllegalArgumentException("Give a day, a span of days or the stories.");
        int cap = top <= 0 ? 2000 : Math.min(top, 5000);
        return repo.searchNotes(from, to, ids, cap);
    }

    public Optional<Entry> get(int id) {
        return id <= 0 ? Optional.empty() : repo.get(id);
    }

    /** id 0 adds. Returns the entry's id. */
    public int save(int id, EntryDraft d, String user) {
        // Story 6933: a title or what I did is enough (either one).
        if (d == null) throw new IllegalArgumentException("Give it a title or say what you did.");
        String workDone = d.workDone() == null ? "" : d.workDone().trim();
        String title = blankToNull(d.title());
        if (workDone.isEmpty() && title == null) throw new IllegalArgumentException("Give it a title or say what you did.");
        if (title != null && title.length() > MAX_TITLE)
            throw new IllegalArgumentException("The title is longer than " + MAX_TITLE + " characters. Put the rest in What did you do.");
        if (workDone.length() > MAX_WORK_DONE)
            throw new IllegalArgumentException("What you did is longer than " + MAX_WORK_DONE + " characters. Put the rest in Notes.");
        String story = blankToNull(d.storyRef());
        if (story != null && story.length() > MAX_STORY_REF)
            throw new IllegalArgumentException("The story is longer than " + MAX_STORY_REF + " characters.");
        if (d.minutesSpent() != null && (d.minutesSpent() < 0 || d.minutesSpent() > 1440))
            throw new IllegalArgumentException("Minutes spent should be between 0 and 1440.");

        List<Integer> contacts = new ArrayList<>(new LinkedHashSet<>(
            d.contactIds() == null ? List.of() : d.contactIds().stream().filter(x -> x != null && x > 0).toList()));
        if (contacts.size() > MAX_CONTACTS) throw new IllegalArgumentException("An entry can name up to " + MAX_CONTACTS + " contacts.");

        // Story 6934: webLinks (a URL and an optional name each) win over the plain links list.
        List<WebLink> webLinks = null;
        if (d.webLinks() != null) {
            webLinks = new ArrayList<>();
            for (WebLink w : d.webLinks()) {
                if (w == null) continue;
                String u = w.url() == null ? "" : w.url().trim();
                if (u.isEmpty()) continue;
                if (!u.regionMatches(true, 0, "http://", 0, 7) && !u.regionMatches(true, 0, "https://", 0, 8))
                    throw new IllegalArgumentException("A link should start with http:// or https://");
                if (u.contains("\t") || u.contains("\n") || u.contains("\r"))
                    throw new IllegalArgumentException("A link cannot hold a tab or a line break.");
                String n = w.name() == null ? null : w.name().replaceAll("[\\t\\r\\n]+", " ").trim();
                if (n != null && n.isEmpty()) n = null;
                if (n != null && n.length() > MAX_LINK_NAME)
                    throw new IllegalArgumentException("A link name is longer than " + MAX_LINK_NAME + " characters.");
                webLinks.add(new WebLink(u, n));
            }
            if (webLinks.size() > MAX_LINKS) throw new IllegalArgumentException("An entry can hold up to " + MAX_LINKS + " links.");
        }

        // Story 6934: the dated notes, the whole set (null = leave them alone). Blank ones are dropped.
        List<NoteDraft> notes = null;
        if (d.noteItems() != null) {
            notes = new ArrayList<>();
            for (NoteDraft n : d.noteItems()) {
                if (n == null || n.text() == null || n.text().isBlank()) continue;
                notes.add(new NoteDraft(positiveOrNull(n.id()), n.noteDate() == null ? LocalDate.now() : n.noteDate(),
                    n.text().trim()));
            }
            if (notes.size() > MAX_NOTES) throw new IllegalArgumentException("A story can hold up to " + MAX_NOTES + " notes.");
        }

        List<String> links = new ArrayList<>();
        if (webLinks == null && d.links() != null) {
            for (String l : d.links()) {
                if (l == null) continue;
                for (String one : l.split("\\r?\\n")) {
                    String t = one.trim();
                    if (t.isEmpty()) continue;
                    if (!t.regionMatches(true, 0, "http://", 0, 7) && !t.regionMatches(true, 0, "https://", 0, 8))
                        throw new IllegalArgumentException("A link should start with http:// or https://");
                    links.add(t);
                }
            }
        }
        if (links.size() > MAX_LINKS) throw new IllegalArgumentException("An entry can hold up to " + MAX_LINKS + " links.");

        EntryDraft clean = new EntryDraft(d.workDate(), workDone, story, positiveOrNull(d.teamId()),
            positiveOrNull(d.kindId()), d.minutesSpent(), d.isFollowUp(), blankToNull(d.notes()), contacts,
            webLinks == null ? links : webLinks.stream().map(WebLink::url).toList(), title, webLinks, notes);
        return repo.save(Math.max(id, 0), clean, user);
    }

    public boolean setFollowUp(int id, boolean followUp, String user) {
        return id > 0 && repo.setFollowUp(id, followUp, user);
    }

    /** Story 6935: one note from the Note modal. A missing day means today; the text is required. */
    public int addNote(int entryId, NoteDraft draft, String user) {
        if (entryId <= 0) throw new IllegalArgumentException("invalid id");
        if (draft == null || draft.text() == null || draft.text().isBlank())
            throw new IllegalArgumentException("Write the note first.");
        LocalDate day = draft.noteDate() == null ? LocalDate.now() : draft.noteDate();
        return repo.addNote(entryId, day, draft.text().trim(), user);
    }

    public boolean delete(int id) {
        return id > 0 && repo.delete(id);
    }

    // ---- helpers ---------------------------------------------------------------------------

    private static String name(String raw, int max, String what) {
        String t = raw == null ? "" : raw.trim();
        if (t.isEmpty()) throw new IllegalArgumentException(what + " needs a name.");
        if (t.length() > max) throw new IllegalArgumentException(what + "'s name is longer than " + max + " characters.");
        return t;
    }

    private static Integer positiveOrNull(Integer v) { return v == null || v <= 0 ? null : v; }

    private static String blankToNull(String s) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }
}
