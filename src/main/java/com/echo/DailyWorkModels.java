package com.echo;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Story 6852 (Daily Work): the shapes behind /api/daily-work. A quick log of what I did at work:
 * a title or {@code workDone} is required (either one), everything else is optional.
 * Story 6933 added {@code title}, last in each record; the older constructors stay so callers
 * that know nothing of it (and the specs) still build an entry with no title.
 */
public final class DailyWorkModels {

    private DailyWorkModels() { }

    /** A team at work (the Team dropdown). */
    public record Team(int id, String name) { }

    /** A person at work, with the team they belong to (null when not known yet). */
    public record Contact(int id, String name, Integer teamId, String teamName) { }

    /** A kind of work (Jira, support call, meeting ...). */
    public record Kind(int id, String name) { }

    /** A contact as it hangs on an entry, in the order it was picked. */
    public record EntryContact(int id, String name) { }

    /**
     * One entry. {@code notes} is the full text on a single read and null in a list, where
     * {@code notesPreview} (the first 300 characters) and {@code notesCut} stand in for it.
     */
    public record Entry(int id, LocalDateTime workDate, String workDone, String storyRef,
                        Integer teamId, String teamName, Integer kindId, String kindName,
                        Integer minutesSpent, boolean followUp, String notes, String notesPreview,
                        boolean notesCut, List<EntryContact> contacts, List<String> links,
                        String createdBy, LocalDateTime createdDate, String modifiedBy,
                        LocalDateTime modifiedDate, String title, List<WebLink> webLinks,
                        List<Note> noteItems, int noteCount, LocalDateTime lastActivity,
                        LocalDateTime resolvedDate, String resolution, int itemCount, int itemOpenCount,
                        List<Item> items, Integer todoRank, Integer assigneeId, String assigneeName,
                        String status, LocalDateTime deletedOn) {

        /** Leonardo Story 7101: the statuses a story steps through, in the toggle's order. */
        public static final List<String> STATUSES = List.of("open", "inprogress", "done", "closed");

        /** Leonardo Story 7101: an entry with an assignee but no status (as before 7101); closed when resolved. */
        public Entry(int id, LocalDateTime workDate, String workDone, String storyRef,
                     Integer teamId, String teamName, Integer kindId, String kindName,
                     Integer minutesSpent, boolean followUp, String notes, String notesPreview,
                     boolean notesCut, List<EntryContact> contacts, List<String> links,
                     String createdBy, LocalDateTime createdDate, String modifiedBy,
                     LocalDateTime modifiedDate, String title, List<WebLink> webLinks,
                     List<Note> noteItems, int noteCount, LocalDateTime lastActivity,
                     LocalDateTime resolvedDate, String resolution, int itemCount, int itemOpenCount,
                     List<Item> items, Integer todoRank, Integer assigneeId, String assigneeName) {
            this(id, workDate, workDone, storyRef, teamId, teamName, kindId, kindName, minutesSpent, followUp,
                notes, notesPreview, notesCut, contacts, links, createdBy, createdDate, modifiedBy, modifiedDate, title,
                webLinks, noteItems, noteCount, lastActivity, resolvedDate, resolution, itemCount, itemOpenCount, items,
                todoRank, assigneeId, assigneeName, resolvedDate != null ? "closed" : "open", null);
        }

        /** Story 7094: an entry with a To Do rank but no assignee (as before 7094). */
        public Entry(int id, LocalDateTime workDate, String workDone, String storyRef,
                     Integer teamId, String teamName, Integer kindId, String kindName,
                     Integer minutesSpent, boolean followUp, String notes, String notesPreview,
                     boolean notesCut, List<EntryContact> contacts, List<String> links,
                     String createdBy, LocalDateTime createdDate, String modifiedBy,
                     LocalDateTime modifiedDate, String title, List<WebLink> webLinks,
                     List<Note> noteItems, int noteCount, LocalDateTime lastActivity,
                     LocalDateTime resolvedDate, String resolution, int itemCount, int itemOpenCount,
                     List<Item> items, Integer todoRank) {
            this(id, workDate, workDone, storyRef, teamId, teamName, kindId, kindName, minutesSpent, followUp,
                notes, notesPreview, notesCut, contacts, links, createdBy, createdDate, modifiedBy, modifiedDate, title,
                webLinks, noteItems, noteCount, lastActivity, resolvedDate, resolution, itemCount, itemOpenCount, items,
                todoRank, null, null);
        }

        /** Story 6936: an entry with resolve state and checklist but no To Do rank (as before 6947). */
        public Entry(int id, LocalDateTime workDate, String workDone, String storyRef,
                     Integer teamId, String teamName, Integer kindId, String kindName,
                     Integer minutesSpent, boolean followUp, String notes, String notesPreview,
                     boolean notesCut, List<EntryContact> contacts, List<String> links,
                     String createdBy, LocalDateTime createdDate, String modifiedBy,
                     LocalDateTime modifiedDate, String title, List<WebLink> webLinks,
                     List<Note> noteItems, int noteCount, LocalDateTime lastActivity,
                     LocalDateTime resolvedDate, String resolution, int itemCount, int itemOpenCount,
                     List<Item> items) {
            this(id, workDate, workDone, storyRef, teamId, teamName, kindId, kindName, minutesSpent, followUp,
                notes, notesPreview, notesCut, contacts, links, createdBy, createdDate, modifiedBy, modifiedDate, title,
                webLinks, noteItems, noteCount, lastActivity, resolvedDate, resolution, itemCount, itemOpenCount, items, null);
        }

        /** Story 6936: the story number Tony sees and searches by (W-142). */
        public String number() { return "W-" + id; }

        /** Story 6936: resolved = a resolved date is set. */
        public boolean resolved() { return resolvedDate != null; }

        /** Story 6934: an entry with named links and dated notes but no resolve state or checklist (as before 6936). */
        public Entry(int id, LocalDateTime workDate, String workDone, String storyRef,
                     Integer teamId, String teamName, Integer kindId, String kindName,
                     Integer minutesSpent, boolean followUp, String notes, String notesPreview,
                     boolean notesCut, List<EntryContact> contacts, List<String> links,
                     String createdBy, LocalDateTime createdDate, String modifiedBy,
                     LocalDateTime modifiedDate, String title, List<WebLink> webLinks,
                     List<Note> noteItems, int noteCount, LocalDateTime lastActivity) {
            this(id, workDate, workDone, storyRef, teamId, teamName, kindId, kindName, minutesSpent, followUp,
                notes, notesPreview, notesCut, contacts, links, createdBy, createdDate, modifiedBy, modifiedDate, title,
                webLinks, noteItems, noteCount, lastActivity, null, null, 0, 0, null);
        }

        /** Story 6934: an entry with a title but no named links or dated notes (as before 6934). */
        public Entry(int id, LocalDateTime workDate, String workDone, String storyRef,
                     Integer teamId, String teamName, Integer kindId, String kindName,
                     Integer minutesSpent, boolean followUp, String notes, String notesPreview,
                     boolean notesCut, List<EntryContact> contacts, List<String> links,
                     String createdBy, LocalDateTime createdDate, String modifiedBy,
                     LocalDateTime modifiedDate, String title) {
            this(id, workDate, workDone, storyRef, teamId, teamName, kindId, kindName, minutesSpent, followUp,
                notes, notesPreview, notesCut, contacts, links, createdBy, createdDate, modifiedBy, modifiedDate, title,
                null, null, 0, workDate);
        }

        /** Story 6933: an entry with no title. */
        public Entry(int id, LocalDateTime workDate, String workDone, String storyRef,
                     Integer teamId, String teamName, Integer kindId, String kindName,
                     Integer minutesSpent, boolean followUp, String notes, String notesPreview,
                     boolean notesCut, List<EntryContact> contacts, List<String> links,
                     String createdBy, LocalDateTime createdDate, String modifiedBy,
                     LocalDateTime modifiedDate) {
            this(id, workDate, workDone, storyRef, teamId, teamName, kindId, kindName, minutesSpent, followUp,
                notes, notesPreview, notesCut, contacts, links, createdBy, createdDate, modifiedBy, modifiedDate,
                (String) null);
        }
    }

    /** Story 6934: a web link on a story, with an optional name shown in its place. */
    public record WebLink(String url, String name) { }

    /**
     * Story 6934: one dated note on a story. {@code text} is the full note on a single read; in a
     * list read it is cut to 2000 characters and {@code cut} says so.
     */
    public record Note(int id, int entryId, LocalDate noteDate, String text, boolean cut,
                       String createdBy, LocalDateTime createdDate, String modifiedBy, LocalDateTime modifiedDate,
                       Integer itemId, String itemTitle, String label) {

        /** Story 6936: a note written on the story itself (no checklist item), as before 6936. */
        public Note(int id, int entryId, LocalDate noteDate, String text, boolean cut,
                    String createdBy, LocalDateTime createdDate, String modifiedBy, LocalDateTime modifiedDate) {
            this(id, entryId, noteDate, text, cut, createdBy, createdDate, modifiedBy, modifiedDate, null, null, null);
        }

        /** Story 6949: a note with no label of its own (the page shows its first line), as before 6949. */
        public Note(int id, int entryId, LocalDate noteDate, String text, boolean cut,
                    String createdBy, LocalDateTime createdDate, String modifiedBy, LocalDateTime modifiedDate,
                    Integer itemId, String itemTitle) {
            this(id, entryId, noteDate, text, cut, createdBy, createdDate, modifiedBy, modifiedDate, itemId, itemTitle, null);
        }
    }

    /**
     * Story 6934: a note as the page sends it. id null = a new note; noteDate null = today.
     * Story 6936: itemId = the checklist item it is written on (only for a single added note).
     */
    public record NoteDraft(Integer id, LocalDate noteDate, String text, Integer itemId, String label) {

        public NoteDraft(Integer id, LocalDate noteDate, String text) { this(id, noteDate, text, null, null); }

        public NoteDraft(Integer id, LocalDate noteDate, String text, Integer itemId) { this(id, noteDate, text, itemId, null); }
    }

    /**
     * Story 6936: one checklist item on a story. parentId null = the top of the checklist.
     * status is open, done or skipped; noteCount = the notes written on it (not its own Done note).
     */
    public record Item(int id, int entryId, Integer parentId, String title, String status, LocalDate dueDate,
                       LocalDateTime completedDate, int sortOrder, int noteCount, String createdBy,
                       LocalDateTime createdDate, String modifiedBy, LocalDateTime modifiedDate,
                       String detail, boolean detailCut, int priority, Integer assigneeId, String assigneeName,
                       String reviewedCode, String qaCode, String automatedCode) {

        /** Story 6949: an item with no detail, normal priority, nobody assigned and no checks (as before 6949). */
        public Item(int id, int entryId, Integer parentId, String title, String status, LocalDate dueDate,
                    LocalDateTime completedDate, int sortOrder, int noteCount, String createdBy,
                    LocalDateTime createdDate, String modifiedBy, LocalDateTime modifiedDate) {
            this(id, entryId, parentId, title, status, dueDate, completedDate, sortOrder, noteCount, createdBy,
                createdDate, modifiedBy, modifiedDate, null, false, 3, null, null, null, null, null);
        }

        /** Story 6949: done or skipped. */
        public boolean closed() { return "done".equals(status) || "skipped".equals(status); }
    }

    /** Story 6936: an item as the page sends it. parentId is read only for a new item; day = the page's today. */
    public record ItemDraft(Integer parentId, String title, LocalDate dueDate, LocalDate day,
                            String detail, Integer priority, Integer assigneeId, Boolean atTop) {

        /** Story 6949: atTop true = a new item goes first among its siblings; the draft before that choice. */
        public ItemDraft(Integer parentId, String title, LocalDate dueDate, LocalDate day,
                         String detail, Integer priority, Integer assigneeId) {
            this(parentId, title, dueDate, day, detail, priority, assigneeId, null);
        }

        /**
         * Story 6949: detail / priority / assigneeId null = leave them as they are (a new item: none, 3, nobody);
         * detail "" clears it, assigneeId 0 = nobody. This constructor is the draft before 6949.
         */
        public ItemDraft(Integer parentId, String title, LocalDate dueDate, LocalDate day) {
            this(parentId, title, dueDate, day, null, null, null, null);
        }
    }

    /** Story 6936: tick, untick or skip. day = the page's today (the Done note's day); null = today here. */
    /** Story 6954: body of PUT /items/{itemId}/closed-date. */
    public record ItemClosedDate(LocalDate day) {}

    public record ItemStatus(String status, LocalDate day, Boolean withSubItems) {

        /** Story 6949: withSubItems null or true = the item and everything under it (a tick); false = the item alone. */
        public ItemStatus(String status, LocalDate day) { this(status, day, null); }
    }

    /** Story 6949: one of an item's checks -- reviewed / qa (pass | fail | null), automated (done | wontdo | null). */
    public record ItemCheck(String check, String result) { }

    /** Story 6936: one level of a checklist in its new order. */
    public record ItemOrder(Integer parentId, List<Integer> itemIds) { }

    /** Story 6936: resolve (with an optional line) or reopen. resolved is a Boolean so a missing one reads as a 400. */
    public record Resolve(Boolean resolved, String resolution) { }

    /** Leonardo Story 7101: body of PUT /entries/{id}/status -- open, inprogress, done or closed. */
    public record StatusChange(String status) { }

    /** Story 6947: the To Do tab's stories in their new standing order. */
    public record TodoOrder(List<Integer> entryIds) { }

    /**
     * Leonardo Story 7099: one story linked to the story being read (the link goes both ways). relationId is what
     * Unlink sends; id is the OTHER story. workDonePreview is the start of its Description, for a story with no title.
     */
    public record RelatedStory(int relationId, int id, String title, String workDonePreview, LocalDateTime workDate,
                               LocalDateTime resolvedDate, int itemCount, int itemOpenCount, String linkedBy,
                               LocalDateTime linkedDate) { }

    /** Leonardo Story 7099: the body of POST /entries/{id}/related -- one or more stories to link. */
    public record RelatedAdd(List<Integer> storyIds) { }

    /**
     * What the page sends to add or change an entry. A null workDate means "now". followUp is a
     * Boolean so a body that leaves it out still reads (Jackson 3 refuses a missing primitive);
     * null means false.
     */
    public record EntryDraft(LocalDateTime workDate, String workDone, String storyRef, Integer teamId,
                             Integer kindId, Integer minutesSpent, Boolean followUp, String notes,
                             List<Integer> contactIds, List<String> links, String title,
                             List<WebLink> webLinks, List<NoteDraft> noteItems, Integer assigneeId) {

        /**
         * Story 7094: a draft that says nothing about the assignee (as before 7094). assigneeId null = leave the
         * assignee as it is; 0 = no one; any other = that contact.
         */
        public EntryDraft(LocalDateTime workDate, String workDone, String storyRef, Integer teamId,
                          Integer kindId, Integer minutesSpent, Boolean followUp, String notes,
                          List<Integer> contactIds, List<String> links, String title,
                          List<WebLink> webLinks, List<NoteDraft> noteItems) {
            this(workDate, workDone, storyRef, teamId, kindId, minutesSpent, followUp, notes, contactIds, links, title,
                webLinks, noteItems, null);
        }

        /**
         * Story 6934: a draft with no named links and no dated notes. webLinks null = use links;
         * noteItems null = leave the notes as they are (the old single notes field is used).
         */
        public EntryDraft(LocalDateTime workDate, String workDone, String storyRef, Integer teamId,
                          Integer kindId, Integer minutesSpent, Boolean followUp, String notes,
                          List<Integer> contactIds, List<String> links, String title) {
            this(workDate, workDone, storyRef, teamId, kindId, minutesSpent, followUp, notes, contactIds, links, title,
                null, null);
        }

        /** Story 6933: a draft with no title. */
        public EntryDraft(LocalDateTime workDate, String workDone, String storyRef, Integer teamId,
                          Integer kindId, Integer minutesSpent, Boolean followUp, String notes,
                          List<Integer> contactIds, List<String> links) {
            this(workDate, workDone, storyRef, teamId, kindId, minutesSpent, followUp, notes, contactIds, links,
                (String) null);
        }

        public boolean isFollowUp() { return Boolean.TRUE.equals(followUp); }
    }

    /** The list's filters. Every field may be null (no filter); top is clamped by the proc. */
    public record Filter(LocalDate fromDate, LocalDate toDate, String text, Integer contactId,
                         Integer teamId, boolean followUpOnly, int top, boolean activity, String status, String sort) {

        /** Story 6947: sort null = newest first; "todo" = the To Do order. */
        public Filter(LocalDate fromDate, LocalDate toDate, String text, Integer contactId,
                      Integer teamId, boolean followUpOnly, int top, boolean activity, String status) {
            this(fromDate, toDate, text, contactId, teamId, followUpOnly, top, activity, status, null);
        }

        /** Story 6936: status null or "all" = open and resolved alike (as before 6936). */
        public Filter(LocalDate fromDate, LocalDate toDate, String text, Integer contactId,
                      Integer teamId, boolean followUpOnly, int top, boolean activity) {
            this(fromDate, toDate, text, contactId, teamId, followUpOnly, top, activity, null);
        }

        /**
         * Story 6934: activity = the dates match a story's own day OR the day of one of its notes,
         * newest activity first. This constructor keeps the old meaning (the story's own day only).
         */
        public Filter(LocalDate fromDate, LocalDate toDate, String text, Integer contactId,
                      Integer teamId, boolean followUpOnly, int top) {
            this(fromDate, toDate, text, contactId, teamId, followUpOnly, top, false);
        }
    }

    /** Everything the page's dropdowns need, in one call. */
    public record Lookups(List<Team> teams, List<Contact> contacts, List<Kind> kinds) { }
}
