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
                        List<Note> noteItems, int noteCount, LocalDateTime lastActivity) {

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
                       String createdBy, LocalDateTime createdDate, String modifiedBy, LocalDateTime modifiedDate) { }

    /** Story 6934: a note as the page sends it. id null = a new note; noteDate null = today. */
    public record NoteDraft(Integer id, LocalDate noteDate, String text) { }

    /**
     * What the page sends to add or change an entry. A null workDate means "now". followUp is a
     * Boolean so a body that leaves it out still reads (Jackson 3 refuses a missing primitive);
     * null means false.
     */
    public record EntryDraft(LocalDateTime workDate, String workDone, String storyRef, Integer teamId,
                             Integer kindId, Integer minutesSpent, Boolean followUp, String notes,
                             List<Integer> contactIds, List<String> links, String title,
                             List<WebLink> webLinks, List<NoteDraft> noteItems) {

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
                         Integer teamId, boolean followUpOnly, int top, boolean activity) {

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
