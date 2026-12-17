package com.echo;

import com.echo.MeetingModels.Attendee;
import com.echo.MeetingModels.Link;
import com.echo.MeetingModels.Meeting;
import com.echo.MeetingModels.Minute;
import com.echo.MeetingModels.Note;
import com.echo.MeetingModels.NoteFile;
import com.echo.MeetingModels.StoryFile;
import com.echo.MeetingModels.MeetingType;
import com.echo.MeetingModels.Search;
import com.echo.MeetingModels.StoryCandidate;

import java.time.LocalDate;
import java.util.List;

/** Leonardo Story 7114 (Echo, Story 5653): Daily Work's meetings. Stored procedures only. */
public interface MeetingRepository {

    List<MeetingType> types();

    MeetingType addType(String name, String user);

    List<Meeting> search(Search s);

    /** One meeting, deleted or not, with its whole notes; null when there is none. */
    Meeting get(int id);

    int save(int id, String title, LocalDate day, String startTime, Integer typeId, Integer teamId, Integer rating,
             boolean cancelled, String cancelledReason, String notes, Integer entryId, String user);

    boolean setRating(int id, Integer rating, String user);

    /** Story 7118: attended | declined | null (open). */
    boolean setAttendance(int id, String code, String user);

    boolean delete(int id, String user);

    boolean restore(int id, String user);

    List<StoryCandidate> storyCandidates(String text, int top);

    /** Makes one story into meetings and soft-deletes it; answers the new meetings' ids. */
    List<Integer> fromStory(int entryId, Integer typeId, boolean perDay, String user);

    // ---- Leonardo Story 7115: notes, who was there, minutes, links, files on notes, files from a story ----------------

    List<Note> notes(int meetingId);
    int saveNote(int noteId, int meetingId, LocalDate day, String label, String text, String user);
    boolean deleteNote(int noteId);

    List<Attendee> attendees(int meetingId);
    int setAttendees(int meetingId, String contactIdsCsv, String user);

    List<Minute> minutes(int meetingId);
    int saveMinute(int minuteId, int meetingId, String kind, String text, Integer contactId, LocalDate due, boolean done, String user);
    boolean setMinuteDone(int minuteId, boolean done, String user);
    boolean deleteMinute(int minuteId);

    List<Link> links(int meetingId);
    int saveLink(int linkId, int meetingId, String url, String name, String user);
    boolean deleteLink(int linkId);

    List<NoteFile> noteFiles(int meetingId);
    void linkNoteFile(int noteId, int fileId, String user);
    boolean unlinkNoteFile(int noteId, int fileId);

    List<StoryFile> storyFiles(int entryId);
}