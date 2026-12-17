package com.echo;

import com.echo.MeetingModels.Meeting;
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

    boolean delete(int id, String user);

    boolean restore(int id, String user);

    List<StoryCandidate> storyCandidates(String text, int top);

    /** Makes one story into meetings and soft-deletes it; answers the new meetings' ids. */
    List<Integer> fromStory(int entryId, Integer typeId, boolean perDay, String user);
}
