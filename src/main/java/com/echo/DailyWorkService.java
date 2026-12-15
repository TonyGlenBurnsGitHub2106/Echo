package com.echo;

import com.echo.DailyWorkModels.Contact;
import com.echo.DailyWorkModels.Entry;
import com.echo.DailyWorkModels.EntryDraft;
import com.echo.DailyWorkModels.Filter;
import com.echo.DailyWorkModels.TodoOrder;
import com.echo.DailyWorkModels.ItemOrder;
import com.echo.DailyWorkModels.ItemStatus;
import com.echo.DailyWorkModels.ItemDraft;
import com.echo.DailyWorkModels.Item;
import com.echo.DailyWorkModels.ItemCheck;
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

    static final int MAX_TITLE = 200;          // Story 6933
    static final int MAX_STORY_REF = 400;
    static final int MAX_NAME      = 100;
    static final int MAX_CONTACT   = 150;
    static final int MAX_LINKS     = 50;
    static final int MAX_CONTACTS  = 50;
    static final int MAX_LINK_NAME = 200;     // Story 6934
    static final int MAX_LINK_URL  = 1000;    // Story 6954: the column's size
    static final int MAX_NOTES     = 500;     // Story 6934
    static final int MAX_ITEM_TITLE = 300;    // Story 6936
    static final int MAX_RESOLUTION = 400;    // Story 6936
    static final java.util.Set<String> ITEM_STATUSES = java.util.Set.of("open", "inprogress", "blocked", "done", "skipped");   // Story 6936 / 6949
    static final int MAX_ITEM_DETAIL = 20000;   // Story 6949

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
        // Story 6936: open / resolved; null or "all" = both.
        String status = f.status() == null || f.status().isBlank() ? null : f.status().trim().toLowerCase(java.util.Locale.ROOT);
        if ("all".equals(status)) status = null;
        if (status != null && !status.equals("open") && !status.equals("resolved") && !status.equals("deleted"))   // 7101: deleted
            throw new IllegalArgumentException("status is open, resolved, deleted or all");
        return repo.search(new Filter(f.fromDate(), f.toDate(), text == null || text.isEmpty() ? null : text,
            positiveOrNull(f.contactId()), positiveOrNull(f.teamId()), f.followUpOnly(), top, f.activity(), status,
            "todo".equalsIgnoreCase(f.sort() == null ? "" : f.sort().trim()) ? "todo" : null));   // Story 6947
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
        // Story 7093: the Description (workDone) has no length cap.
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
                // Story 6954: any address is taken (Tony: "It should not validate what the link starts with").
                if (u.length() > MAX_LINK_URL) throw new IllegalArgumentException("A link is longer than " + MAX_LINK_URL + " characters.");
                refuseScript(u);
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
                // Story 6999: keep the label. It was dropped here, so a note added on the story form (or a new story from
                // + Log work) lost its label. null = leave a saved note's label alone; "" = no label.
                String label = n.label() == null ? null : n.label().strip();
                if (label != null && label.length() > MAX_NOTE_LABEL)
                    throw new IllegalArgumentException("A note label is up to " + MAX_NOTE_LABEL + " characters.");
                notes.add(new NoteDraft(positiveOrNull(n.id()), n.noteDate() == null ? LocalDate.now() : n.noteDate(),
                    n.text().trim(), null, label));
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
                    if (t.length() > MAX_LINK_URL) throw new IllegalArgumentException("A link is longer than " + MAX_LINK_URL + " characters.");
                    refuseScript(t);
                    links.add(t);   // Story 6954: no http:// rule
                }
            }
        }
        if (links.size() > MAX_LINKS) throw new IllegalArgumentException("An entry can hold up to " + MAX_LINKS + " links.");

        EntryDraft clean = new EntryDraft(d.workDate(), workDone, story, positiveOrNull(d.teamId()),
            positiveOrNull(d.kindId()), d.minutesSpent(), d.isFollowUp(), blankToNull(d.notes()), contacts,
            webLinks == null ? links : webLinks.stream().map(WebLink::url).toList(), title, webLinks, notes,
            d.assigneeId() == null ? null : Math.max(d.assigneeId(), 0));   // Story 7094: null = leave it, 0 = no one
        return repo.save(Math.max(id, 0), clean, user);
    }

    public boolean setFollowUp(int id, boolean followUp, String user) {
        return id > 0 && repo.setFollowUp(id, followUp, user);
    }

    /** Story 6935: one note from the Note modal. A missing day means today; the text is required. */
    /** Story 6954: any address is taken except the three kinds that run code when tapped. */
    static void refuseScript(String url) {
        String l = url.trim().toLowerCase(java.util.Locale.ROOT);
        if (l.startsWith("javascript:") || l.startsWith("vbscript:") || l.startsWith("data:"))
            throw new IllegalArgumentException("A link cannot be a javascript:, vbscript: or data: address.");
    }

    /** Story 6954: add one link (the Links tab's + Add link). Any address; a name is optional. Returns its id. */
    public int addLink(int entryId, WebLink link, String user) {
        if (entryId <= 0) throw new IllegalArgumentException("invalid id");
        String u = cleanLinkUrl(link == null ? null : link.url());
        return repo.addLink(entryId, u, cleanLinkName(link.name()), user);
    }

    /**
     * Story 7090 (Tony: "Each link should have editing and deleting options"): change one link on a story. The link
     * is known by its old address (unique on a story). False when it is no longer there.
     */
    public boolean updateLink(int entryId, String oldUrl, WebLink link, String user) {
        if (entryId <= 0) throw new IllegalArgumentException("invalid id");
        String old = oldUrl == null ? "" : oldUrl.trim();
        if (old.isEmpty()) throw new IllegalArgumentException("Say which link to change.");
        String u = cleanLinkUrl(link == null ? null : link.url());
        return repo.updateLink(entryId, old, u, cleanLinkName(link.name()), user);
    }

    /** Story 7090: take one link off a story (the page asks first). False when it was already gone. */
    public boolean deleteLink(int entryId, String url, String user) {
        if (entryId <= 0) throw new IllegalArgumentException("invalid id");
        String u = url == null ? "" : url.trim();
        if (u.isEmpty()) throw new IllegalArgumentException("Say which link to take off.");
        return repo.deleteLink(entryId, u, user);
    }

    // ---- Leonardo Story 7099: stories linked to stories ---------------------------------------
    // Tony (2026-12-15): "Daily Work in Echo needs a way to link one or more stories to other daily work stories."

    /** The stories linked to this one (open first, then newest). */
    public List<DailyWorkModels.RelatedStory> listRelated(int entryId) {
        if (entryId <= 0) throw new IllegalArgumentException("invalid id");
        return repo.listRelated(entryId);
    }

    /** Link this story to one or more others; answers how many links are new. Up to 100 in one go. */
    public int addRelated(int entryId, DailyWorkModels.RelatedAdd req, String user) {
        if (entryId <= 0) throw new IllegalArgumentException("invalid id");
        List<Integer> ids = req == null || req.storyIds() == null ? List.of()
            : req.storyIds().stream().filter(x -> x != null && x > 0).distinct().toList();
        if (ids.isEmpty()) throw new IllegalArgumentException("Pick at least one story to link.");
        if (ids.size() > 100) throw new IllegalArgumentException("Link up to 100 stories at a time.");
        if (ids.contains(entryId)) throw new IllegalArgumentException("A story cannot be linked to itself.");
        return repo.addRelated(entryId, ids, user);
    }

    /** Unlink two stories. Both stories stay. */
    public boolean deleteRelated(int entryId, int relationId) {
        if (entryId <= 0 || relationId <= 0) throw new IllegalArgumentException("invalid id");
        return repo.deleteRelated(entryId, relationId);
    }

    /** Story 6954 / 7090: a link's address, checked the same way for an add and an edit. */
    static String cleanLinkUrl(String url) {
        String u = url == null ? "" : url.trim();
        if (u.isEmpty()) throw new IllegalArgumentException("The link needs its address.");
        if (u.length() > MAX_LINK_URL) throw new IllegalArgumentException("A link is longer than " + MAX_LINK_URL + " characters.");
        refuseScript(u);
        if (u.contains("\t") || u.contains("\n") || u.contains("\r"))
            throw new IllegalArgumentException("A link cannot hold a tab or a line break.");
        return u;
    }

    /** Story 6954 / 7090: a link's optional name (null when blank). */
    static String cleanLinkName(String name) {
        String n = name == null ? null : name.replaceAll("[\\t\\r\\n]+", " ").trim();
        if (n != null && n.isEmpty()) n = null;
        if (n != null && n.length() > MAX_LINK_NAME)
            throw new IllegalArgumentException("A link name is longer than " + MAX_LINK_NAME + " characters.");
        return n;
    }

    public int addNote(int entryId, NoteDraft draft, String user) {
        if (entryId <= 0) throw new IllegalArgumentException("invalid id");
        String text = textOrLabel(draft);
        LocalDate day = draft.noteDate() == null ? LocalDate.now() : draft.noteDate();
        return repo.addNote(entryId, day, text, user, positiveOrNull(draft.itemId()), label(draft.label()));
    }

    /**
     * Story 7066 (Tony, 2026-12-10: "if I put a label, but no note, then don't reject. Just save note as the label
     * also."): the note's text, or its label when the text is blank. Refused only when both are blank.
     */
    static String textOrLabel(NoteDraft draft) {
        String text = draft == null || draft.text() == null ? "" : draft.text().trim();
        if (!text.isEmpty()) return text;
        String lab = draft == null ? null : label(draft.label());
        if (lab != null) return lab;
        throw new IllegalArgumentException("Write the note, or give it a label.");
    }

    /** Story 6949: change one note (its day and text); false when it is not in Echo. */
    public boolean updateNote(int noteId, NoteDraft draft, String user) {
        if (noteId <= 0) throw new IllegalArgumentException("invalid id");
        String text = textOrLabel(draft);   // Story 7066
        if (draft.noteDate() == null) throw new IllegalArgumentException("A note needs its day.");
        return repo.updateNote(noteId, draft.noteDate(), text, user, label(draft.label()));
    }

    /** Story 6949: a note's label, trimmed; blank = none (the page shows the note's first line). */
    static String label(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String t = raw.strip();
        if (t.length() > MAX_NOTE_LABEL) throw new IllegalArgumentException("A note label is up to " + MAX_NOTE_LABEL + " characters.");
        return t;
    }

    /** Story 6949: the longest label a note takes (DailyWorkNote.NoteLabel). */
    static final int MAX_NOTE_LABEL = 200;

    /** Story 6949: delete one note; false when it is not in Echo. */
    public boolean deleteNote(int noteId, String user) {
        if (noteId <= 0) throw new IllegalArgumentException("invalid id");
        return repo.deleteNote(noteId, user);
    }

    // ---- Story 6936: resolve, and the story's checklist ----------------------------------------

    /** Resolve with an optional line, or reopen. False when the story is gone. */
    public boolean setResolved(int id, boolean resolved, String resolution, String user) {
        if (id <= 0) return false;
        String line = resolved ? blankToNull(resolution) : null;   // reopening keeps the old line; a new one is not read
        if (line != null && line.length() > MAX_RESOLUTION)
            throw new IllegalArgumentException("Keep the line to " + MAX_RESOLUTION + " characters.");
        return repo.setResolved(id, resolved, line, user);
    }

    /** The checklist items of the given stories (up to 2000 stories at a time). */
    public List<Item> listItems(List<Integer> entryIds) {
        List<Integer> ids = entryIds == null ? List.of()
            : new ArrayList<>(new LinkedHashSet<>(entryIds.stream().filter(x -> x != null && x > 0).toList()));
        if (ids.size() > 2000) throw new IllegalArgumentException("Ask for the action items of up to 2000 stories at a time.");   // Story 6981
        return ids.isEmpty() ? List.of() : repo.listItems(ids);
    }

    /** Add (itemId 0) or change a checklist item. Returns its id. */
    public int saveItem(int entryId, int itemId, ItemDraft d, String user) {
        if (entryId <= 0 || itemId < 0) throw new IllegalArgumentException("invalid id");
        if (d == null || d.title() == null || d.title().isBlank()) throw new IllegalArgumentException("Give the item a title.");
        String title = d.title().replace('\r', ' ').replace('\n', ' ').trim();
        if (title.length() > MAX_ITEM_TITLE)
            throw new IllegalArgumentException("Keep an item to " + MAX_ITEM_TITLE + " characters. Put the rest in a note on it.");
        // Story 6949: detail, priority and assignee; null = leave alone.
        if (d.detail() != null && d.detail().length() > MAX_ITEM_DETAIL)
            throw new IllegalArgumentException("Keep an item's detail to " + MAX_ITEM_DETAIL + " characters. Put the rest in a note on it.");
        if (d.priority() != null && (d.priority() < 1 || d.priority() > 5))
            throw new IllegalArgumentException("Priority is 1 (highest) to 5 (lowest).");
        if (d.assigneeId() != null && d.assigneeId() < 0) throw new IllegalArgumentException("invalid assignee");
        if (itemId == 0 && Boolean.TRUE.equals(d.atTop()))   // Story 6949: the arrow says "add at the top"
            return repo.addItemAtTop(entryId, positiveOrNull(d.parentId()), title, d.dueDate(), d.day(), user,
                d.detail(), d.priority(), d.assigneeId());
        if (d.detail() == null && d.priority() == null && d.assigneeId() == null)
            return repo.saveItem(itemId, entryId, itemId == 0 ? positiveOrNull(d.parentId()) : null, title, d.dueDate(), d.day(), user);
        return repo.saveItem(itemId, entryId, itemId == 0 ? positiveOrNull(d.parentId()) : null, title, d.dueDate(), d.day(), user,
            d.detail(), d.priority(), d.assigneeId());
    }

    /** Tick (done), untick (open) or skip an item. Returns the story's id. */
    public int setItemStatus(int itemId, ItemStatus s, String user) {
        if (itemId <= 0) throw new IllegalArgumentException("invalid id");
        String status = s == null || s.status() == null ? null : s.status().trim().toLowerCase(java.util.Locale.ROOT);
        if (status == null || !ITEM_STATUSES.contains(status))
            throw new IllegalArgumentException("status is open, inprogress, blocked, done or skipped");
        if (s.withSubItems() != null && !s.withSubItems()) return repo.setItemStatus(itemId, status, s.day(), user, false);   // Story 6949
        return repo.setItemStatus(itemId, status, s.day(), user);
    }

    /** Story 6954: the day a done or skipped item was closed (paperwork done late). Returns the story's id. */
    public int setItemCompletedDate(int itemId, LocalDate day, String user) {
        if (itemId <= 0) throw new IllegalArgumentException("invalid id");
        if (day == null) throw new IllegalArgumentException("Give the day it was closed.");
        return repo.setItemCompletedDate(itemId, day, user);
    }

    /**
     * Story 6958: the whole story as one markdown document for the Reader (title, details, checklist, notes,
     * links). An item detail the list cut short is read whole. Empty when the story is not in Echo.
     */
    public Optional<String> readerMarkdown(int id) {
        return get(id).map(e -> DailyWorkReaderDoc.markdown(e, itemId -> getItem(itemId).map(Item::detail).orElse(null)));
    }

    /** Story 6959: one note of the story, whole, for the Reader. Empty when the story or the note is not there. */
    public Optional<String> readerNoteMarkdown(int id, int noteId) {
        return get(id).flatMap(e -> (e.noteItems() == null ? List.<Note>of() : e.noteItems()).stream()
            .filter(n -> n.id() == noteId).findFirst().map(n -> DailyWorkReaderDoc.noteMarkdown(e, n)));
    }

    /** Story 6949: one item, whole. */
    public Optional<Item> getItem(int itemId) {
        return itemId <= 0 ? Optional.empty() : repo.getItem(itemId);
    }

    /** Story 6949: set Reviewed / QA (pass | fail | none) or Automated (done | wontdo | none). False when the item is gone. */
    public boolean setItemCheck(int itemId, ItemCheck c, String user) {
        if (itemId <= 0) throw new IllegalArgumentException("invalid id");
        String check = c == null || c.check() == null ? "" : c.check().trim().toLowerCase(java.util.Locale.ROOT);
        String result = c == null || c.result() == null || c.result().isBlank() ? null : c.result().trim().toLowerCase(java.util.Locale.ROOT);
        if (!java.util.Set.of("reviewed", "qa", "automated").contains(check))
            throw new IllegalArgumentException("check is reviewed, qa or automated");
        java.util.Set<String> allowed = "automated".equals(check) ? java.util.Set.of("done", "wontdo") : java.util.Set.of("pass", "fail");
        if (result != null && !allowed.contains(result))
            throw new IllegalArgumentException("automated is done or wontdo; reviewed and qa are pass or fail");
        return repo.setItemCheck(itemId, check, result, user);
    }

    /** Delete an item and its sub-items. False when it was already gone. */
    public boolean deleteItem(int itemId, LocalDate day, String user) {
        return itemId > 0 && repo.deleteItem(itemId, day, user) > 0;
    }

    /** Story 6947: the To Do tab's standing order (up to 2000 stories). */
    public int arrangeTodo(TodoOrder o, String user) {
        List<Integer> ids = o == null || o.entryIds() == null ? List.of()
            : new ArrayList<>(new LinkedHashSet<>(o.entryIds().stream().filter(x -> x != null && x > 0).toList()));
        if (ids.isEmpty()) throw new IllegalArgumentException("entryIds is required");
        if (ids.size() > 2000) throw new IllegalArgumentException("Arrange up to 2000 stories at a time.");
        return repo.arrangeTodo(ids, user);
    }

    /** Put one level of a story's checklist in order. */
    public int arrangeItems(int entryId, ItemOrder o, String user) {
        if (entryId <= 0) throw new IllegalArgumentException("invalid id");
        List<Integer> ids = o == null || o.itemIds() == null ? List.of()
            : new ArrayList<>(new LinkedHashSet<>(o.itemIds().stream().filter(x -> x != null && x > 0).toList()));
        if (ids.isEmpty()) throw new IllegalArgumentException("itemIds is required");
        if (ids.size() > 500) throw new IllegalArgumentException("Arrange up to 500 items at a time.");
        return repo.arrangeItems(entryId, positiveOrNull(o.parentId()), ids, user);
    }

    public boolean delete(int id) {
        return delete(id, null);
    }

    /** Leonardo Story 7101: a soft delete; Restore brings the story back with everything under it. */
    public boolean delete(int id, String user) {
        return id > 0 && repo.delete(id, user);
    }

    /** Leonardo Story 7101: bring a deleted story back. False when it is not deleted. */
    public boolean restore(int id, String user) {
        return id > 0 && repo.restore(id, user);
    }

    /**
     * Leonardo Story 7101 (Tony: "these states ... Open, In Progress, Done, Closed"): set a story's status. Closed
     * stamps the resolved date (the To Do tab and the Open filter read it); any other status clears it.
     */
    public boolean setStatus(int id, String status, String user) {
        if (id <= 0) return false;
        String s = status == null ? "" : status.trim().toLowerCase(java.util.Locale.ROOT);
        if (!Entry.STATUSES.contains(s)) throw new IllegalArgumentException("status is open, inprogress, done or closed");
        return repo.setStatus(id, s, user);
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
