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
                          LocalDateTime createdDate, String modifiedBy, LocalDateTime modifiedDate) { }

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
