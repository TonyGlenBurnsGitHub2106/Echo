package com.echo;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Leonardo Story 7114 (Echo, Story 5653): Daily Work's Meetings tab. Tony (2026-12-17): "These will show just as tasks
 * did. All reports that show work done, work to do, etc. will include meetings the same way that a note or an action
 * item is considered work done. A meeting will be considered done on the day the meeting is due, unless I say it was
 * cancelled, which will have to be provided." A meeting (M-12) has a day and an optional start time, a type, a team,
 * a value of 1 to 5 stars, notes and the story it is about. Nobody's attendance is kept, on purpose.
 */
public final class MeetingModels {

    private MeetingModels() { }

    /** A kind of meeting (stand-up, planning, one on one ...). */
    public record MeetingType(int id, String name) { }

    /**
     * One meeting. state: cancelled | held (its day has come, so it counts as work done) | upcoming. notesCut: the
     * notes were cut to 300 characters for a list (the meeting itself has them whole).
     */
    public record Meeting(int id, String title, LocalDate meetingDate, String startTime, Integer typeId, String typeName,
                          Integer teamId, String teamName, Integer rating, boolean cancelled, String cancelledReason,
                          String notes, boolean notesCut, Integer entryId, String storyTitle, Integer fromEntryId,
                          String state, boolean deleted, LocalDateTime deletedOn, String deletedBy, String createdBy,
                          LocalDateTime createdDate, String modifiedBy, LocalDateTime modifiedDate, int noteCount,
                          int fileCount, int minuteCount, int openActionCount, int attendeeCount, int linkCount,
                          String attendance) {
        /** Story 7118: the shape before attendance (attended | declined | null = open). */
        public Meeting(int id, String title, LocalDate meetingDate, String startTime, Integer typeId, String typeName,
                       Integer teamId, String teamName, Integer rating, boolean cancelled, String cancelledReason,
                       String notes, boolean notesCut, Integer entryId, String storyTitle, Integer fromEntryId,
                       String state, boolean deleted, LocalDateTime deletedOn, String deletedBy, String createdBy,
                       LocalDateTime createdDate, String modifiedBy, LocalDateTime modifiedDate, int noteCount,
                       int fileCount, int minuteCount, int openActionCount, int attendeeCount, int linkCount) {
            this(id, title, meetingDate, startTime, typeId, typeName, teamId, teamName, rating, cancelled, cancelledReason,
                notes, notesCut, entryId, storyTitle, fromEntryId, state, deleted, deletedOn, deletedBy, createdBy,
                createdDate, modifiedBy, modifiedDate, noteCount, fileCount, minuteCount, openActionCount, attendeeCount, linkCount, null);
        }
        /** Story 7115: the shape before the counts (older callers and specs). */
        public Meeting(int id, String title, LocalDate meetingDate, String startTime, Integer typeId, String typeName,
                       Integer teamId, String teamName, Integer rating, boolean cancelled, String cancelledReason,
                       String notes, boolean notesCut, Integer entryId, String storyTitle, Integer fromEntryId,
                       String state, boolean deleted, LocalDateTime deletedOn, String deletedBy, String createdBy,
                       LocalDateTime createdDate, String modifiedBy, LocalDateTime modifiedDate) {
            this(id, title, meetingDate, startTime, typeId, typeName, teamId, teamName, rating, cancelled, cancelledReason,
                notes, notesCut, entryId, storyTitle, fromEntryId, state, deleted, deletedOn, deletedBy, createdBy,
                createdDate, modifiedBy, modifiedDate, 0, 0, 0, 0, 0, 0, null);
        }
    }

    // ---- Leonardo Story 7115: a meeting's notes, who was there, minutes, links and files on notes ----------------------
    // Tony (2026-12-17): "Meetings need files attached ... They need notes. I need to be able to record what minutes of a
    // meeting with contacts if I choose to." and "Also, make a place to put web links".

    /** A dated note (formatted text); label blank = its first line shows. */
    public record Note(int id, int meetingId, LocalDate noteDate, String label, String text, String createdBy,
                       LocalDateTime createdDate, String modifiedBy, LocalDateTime modifiedDate) { }

    /** One person who was there (a person is a ContactID). */
    public record Attendee(int id, int contactId, String name) { }

    /** One line of the minutes. kind: note | decision | action; dueDate and done only mean something on an action. */
    public record Minute(int id, int meetingId, String kind, String text, Integer contactId, String contactName,
                         LocalDate dueDate, boolean done, int sortOrder, String createdBy, LocalDateTime createdDate) { }

    public record Link(int id, int meetingId, String url, String name, int sortOrder) { }

    /** A meeting file linked to one of its notes. */
    public record NoteFile(int noteId, int fileId, String title, String originalFileName, long sizeBytes) { }

    /** Everything a meeting's own page shows (the files come from the Files tab's own calls). */
    public record Detail(Meeting meeting, List<Note> notes, List<Attendee> attendees, List<Minute> minutes, List<Link> links,
                         List<NoteFile> noteFiles) { }

    /** A story file and where Bring in from stories puts it (stp_Meeting_FromStoryFiles). */
    public record StoryFile(int fileId, String title, String originalFileName, String storedFolder, String storedFileName,
                            String contentType, long sizeBytes, String notes, String uploadedBy, int meetingId,
                            List<Integer> meetingNoteIds) { }

    public record NoteDraft(String noteDate, String label, String text) { }

    public record AttendeesRequest(List<Integer> contactIds) { }

    public record MinuteDraft(String kind, String text, Integer contactId, String dueDate, Boolean done) { }

    public record DoneRequest(Boolean done) { }

    /** Story 7118: attended | declined | null (open again). */
    public record AttendanceRequest(String attendance) { }

    public record LinkDraft(String url, String name) { }

    public record NoteFileRequest(Integer fileId) { }

    /** A story "Bring in from stories" offers, with how many notes it has and on how many days. */
    public record StoryCandidate(int entryId, String title, LocalDateTime workDate, Integer kindId, String kindName,
                                 Integer teamId, String teamName, String status, int noteCount, int noteDays) { }

    // ---- what the page sends (boxed types: Jackson refuses a missing primitive) ----------------------------------------

    /** meetingDate as yyyy-mm-dd; startTime as HH:mm or blank; rating 1 to 5 or null; cancelled needs cancelledReason. */
    public record MeetingDraft(String title, String meetingDate, String startTime, Integer typeId, Integer teamId,
                               Integer rating, Boolean cancelled, String cancelledReason, String notes, Integer entryId) { }

    public record RatingRequest(Integer rating) { }

    /** typeId: the type for every meeting made (null = a type named like the story's kind). perDay: one meeting per
     *  day with notes (default) or one in all. */
    public record FromStoriesRequest(List<Integer> entryIds, Integer typeId, Boolean perDay) { }

    /** What Bring in from stories did: the meetings made, and the stories refused with why. */
    public record FromStoriesResult(List<Integer> meetingIds, int storiesMoved, List<String> refused) { }

    public record Search(String text, LocalDate from, LocalDate to, String when, Integer typeId, Integer teamId,
                         Integer entryId, boolean includeCancelled, boolean deleted, boolean withNotes, int top) { }
}
