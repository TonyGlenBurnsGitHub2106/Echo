package com.echo;

import com.echo.DailyWorkModels.Contact;
import com.echo.DailyWorkModels.Entry;
import com.echo.DailyWorkModels.EntryDraft;
import com.echo.DailyWorkModels.Filter;
import com.echo.DailyWorkModels.Item;
import com.echo.DailyWorkModels.Kind;
import com.echo.DailyWorkModels.Note;
import com.echo.DailyWorkModels.Team;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

/**
 * Story 6852 (Daily Work): data access, stored procedures only (stp_Team_*, stp_Contact_*,
 * stp_DailyWorkKind_*, stp_DailyWorkEntry_*). A proc refusal ("... Nothing was saved.")
 * arrives as a {@link SaveRefusedException}.
 */
public interface DailyWorkRepository {

    List<Team> listTeams();

    /** Find or create by name. */
    Team saveTeam(String name);

    List<Contact> listContacts();

    /** Find or create by name; a new contact (or one with no team yet) joins teamId when given. */
    Contact saveContact(String name, Integer teamId);

    List<Kind> listKinds();

    /** Find or create by name. */
    Kind saveKind(String name);

    List<Entry> search(Filter filter);

    Optional<Entry> get(int id);

    /** Story 6934: notes in a span of days and / or of the given entries (text cut to 2000 characters). */
    List<Note> searchNotes(LocalDate from, LocalDate to, List<Integer> entryIds, int top);

    /** id 0 adds. Returns the entry's id. */
    int save(int id, EntryDraft draft, String user);

    /** Returns false when the entry was already gone. */
    boolean setFollowUp(int id, boolean followUp, String user);

    /** Story 6935: add one dated note to a story; returns the new note's id. Story 6936: itemId = on a checklist item. */
    int addNote(int entryId, LocalDate noteDate, String text, String user, Integer itemId, String label);

    /** Story 6954: one link, last on the story. Returns its id. */
    int addLink(int entryId, String url, String name, String user);

    /** Story 7090: change one link, known by its old address; false when it is no longer on the story. */
    boolean updateLink(int entryId, String oldUrl, String url, String name, String user);

    /** Story 7090: take one link off a story, known by its address; false when it was already gone. */
    boolean deleteLink(int entryId, String url, String user);

    /** Leonardo Story 7099: the stories linked to this one, from either side of the link. */
    List<DailyWorkModels.RelatedStory> listRelated(int entryId);

    /** Leonardo Story 7099: link this story to the listed ones; answers how many links are new (409 when none). */
    int addRelated(int entryId, List<Integer> storyIds, String user);

    /** Leonardo Story 7099: unlink two stories; false when the link is gone or is not on this story. */
    boolean deleteRelated(int entryId, int relationId);

    /** Story 6949: change one note's day and text; false when it is not in Echo. */
    boolean updateNote(int noteId, LocalDate noteDate, String text, String user, String label);

    /** Story 6949: delete one note; false when it is not in Echo. */
    boolean deleteNote(int noteId, String user);

    // ---- Story 6936: resolve, and the story's checklist ----------------------------------------

    /** Resolve (with an optional line) or reopen. False when the story is gone. */
    boolean setResolved(int id, boolean resolved, String resolution, String user);

    /** The checklist items of these stories, in order (story, SortOrder); the page builds the tree. */
    List<Item> listItems(List<Integer> entryIds);

    /** Add (id 0) or change an item; returns its id. parentId is read only for a new item. */
    int saveItem(int id, int entryId, Integer parentId, String title, LocalDate dueDate, LocalDate day, String user);

    /** Tick, untick or skip an item and everything under it; parents follow. Returns the story's id. */
    int setItemStatus(int id, String status, LocalDate day, String user);

    /** Story 6949: a status for this item alone (withSubItems false) or with everything under it. */
    int setItemStatus(int id, String status, LocalDate day, String user, boolean withSubItems);

    /** Story 6954: move a closed item's closed date (and its Done note) to that day. Returns the story's id. */
    int setItemCompletedDate(int id, LocalDate day, String user);

    /** Story 6949: one item, whole. */
    java.util.Optional<Item> getItem(int id);

    /** Story 6949: add or change an item with all its fields (null = leave alone). */
    int saveItem(int id, int entryId, Integer parentId, String title, LocalDate dueDate, LocalDate day, String user,
                 String detail, Integer priority, Integer assigneeId);

    /** Story 6949: a NEW item that goes first among its siblings (the page's remembered arrow). */
    int addItemAtTop(int entryId, Integer parentId, String title, LocalDate dueDate, LocalDate day, String user,
                     String detail, Integer priority, Integer assigneeId);

    /** Story 6949: set one check; false when the item is gone. */
    boolean setItemCheck(int id, String check, String result, String user);

    /** Delete an item and its sub-items; returns how many went (0 = already gone). */
    int deleteItem(int id, LocalDate day, String user);

    /** Story 6947: the To Do tab's standing order of stories; returns how many moved. */
    int arrangeTodo(List<Integer> entryIds, String user);

    /** Put one level of a story's checklist in order; returns how many moved. */
    int arrangeItems(int entryId, Integer parentId, List<Integer> itemIds, String user);

    /** Returns false when the entry was already gone or deleted. Leonardo Story 7101: a soft delete. */
    default boolean delete(int id) { return delete(id, null); }

    /** Leonardo Story 7101: soft delete, recording who. False when already deleted or gone. */
    boolean delete(int id, String user);

    /** Leonardo Story 7101: bring a deleted story back. False when it is not deleted. */
    boolean restore(int id, String user);

    /** Leonardo Story 7101: set open, inprogress, done or closed. False when the story is gone or deleted. */
    boolean setStatus(int id, String status, String user);
}
