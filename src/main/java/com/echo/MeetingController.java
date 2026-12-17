package com.echo;

import com.echo.MeetingModels.AttendeesRequest;
import com.echo.MeetingModels.Detail;
import com.echo.MeetingModels.DoneRequest;
import com.echo.MeetingModels.FromStoriesRequest;
import com.echo.MeetingModels.LinkDraft;
import com.echo.MeetingModels.MinuteDraft;
import com.echo.MeetingModels.NoteDraft;
import com.echo.MeetingModels.NoteFileRequest;
import com.echo.MeetingModels.Meeting;
import com.echo.MeetingModels.MeetingDraft;
import com.echo.MeetingModels.RatingRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.function.Supplier;

/**
 * Leonardo Story 7114 (Echo, Story 5653): Daily Work's Meetings tab.
 *
 *   GET    /api/daily-work/meetings?q=&from=&to=&when=&typeId=&teamId=&entryId=&cancelled=&deleted=&notes=&top=
 *              find meetings. when: all (default) | upcoming (today on) | past | held (not cancelled, today or before:
 *              what counts as work done). cancelled=false leaves cancelled ones out. deleted=true lists only deleted
 *              ones. notes=true sends the whole notes (else the first 300 characters, notesCut true). "M-12" alone
 *              finds meeting 12.
 *   GET    /api/daily-work/meetings/{id}                one meeting with its whole notes (a deleted one too)
 *   POST   /api/daily-work/meetings                     a new meeting (MeetingDraft); answers it
 *   PUT    /api/daily-work/meetings/{id}                the same body; changes one; answers it
 *   PUT    /api/daily-work/meetings/{id}/rating         {rating}: 1 to 5, or null for none; answers it
 *   PUT    /api/daily-work/meetings/{id}/attendance     Story 7118: {attendance: attended | declined | null}. Declined counts
 *              as nothing (like cancelled); open is taken as attended once its day comes
 *   DELETE /api/daily-work/meetings/{id}                soft delete
 *   POST   /api/daily-work/meetings/{id}/restore        bring a deleted one back
 *   GET    /api/daily-work/meetings/types               the kinds of meeting
 *   POST   /api/daily-work/meetings/types               {name}: find or make one; answers {id, name}
 *   GET    /api/daily-work/meetings/story-candidates?q= stories to bring in (with no q: kind or title says meet)
 *   POST   /api/daily-work/meetings/from-stories        {entryIds, typeId?, perDay?}: make each story into meetings
 *              and soft-delete it; answers {meetingIds, storiesMoved, refused}. Since Story 7115 the story's notes, links
 *              and files come too (a file that cannot be copied is named in refused).
 *
 * Leonardo Story 7115 (Tony: "Meetings need files attached ... They need notes ... minutes of a meeting with contacts if I
 * choose to" and "make a place to put web links"):
 *   GET    /api/daily-work/meetings/{id}/detail             {meeting, notes, attendees, minutes, links, noteFiles}
 *   POST   /api/daily-work/meetings/{id}/notes              {noteDate, label, text}: answers {id}
 *   PUT    /api/daily-work/meetings/{id}/notes/{noteId}     the same body
 *   DELETE /api/daily-work/meetings/notes/{noteId}
 *   PUT    /api/daily-work/meetings/{id}/attendees          {contactIds}: who was there, the whole list; answers {count}
 *   POST   /api/daily-work/meetings/{id}/minutes            {kind: note|decision|action, text, contactId?, dueDate?, done?}
 *   PUT    /api/daily-work/meetings/{id}/minutes/{minuteId} the same body
 *   PUT    /api/daily-work/meetings/minutes/{minuteId}/done {done}: an action item only
 *   DELETE /api/daily-work/meetings/minutes/{minuteId}
 *   POST   /api/daily-work/meetings/{id}/links              {url, name?}
 *   PUT    /api/daily-work/meetings/{id}/links/{linkId}     the same body
 *   DELETE /api/daily-work/meetings/links/{linkId}
 *   POST   /api/daily-work/meetings/notes/{noteId}/files    {fileId}: a file of the same meeting onto the note
 *   DELETE /api/daily-work/meetings/notes/{noteId}/files/{fileId}
 *   (the meeting's files themselves: MeetingFileController)
 *
 * Under /api/daily-work/, so an agent key that allows Daily Work reaches it too (Story 7060: Echo's users have full
 * rights to every vertical). Its reference for agents is the echo-daily-work skill.
 */
@RestController
@RequestMapping("/api/daily-work/meetings")
public class MeetingController {

    private final MeetingService service;

    public MeetingController(MeetingService service) { this.service = service; }

    private static String user() { return DailyWorkController.user(); }

    @GetMapping
    public ResponseEntity<?> search(@RequestParam(name = "q", required = false) String q,
                                    @RequestParam(name = "from", required = false) String from,
                                    @RequestParam(name = "to", required = false) String to,
                                    @RequestParam(name = "when", required = false) String when,
                                    @RequestParam(name = "typeId", required = false) Integer typeId,
                                    @RequestParam(name = "teamId", required = false) Integer teamId,
                                    @RequestParam(name = "entryId", required = false) Integer entryId,
                                    @RequestParam(name = "cancelled", required = false) Boolean cancelled,
                                    @RequestParam(name = "deleted", required = false) Boolean deleted,
                                    @RequestParam(name = "notes", required = false) Boolean notes,
                                    @RequestParam(name = "top", required = false) Integer top) {
        return answer(() -> service.search(q, from, to, when, typeId, teamId, entryId, cancelled, deleted, notes, top));
    }

    @GetMapping("/{id:\\d+}")
    public ResponseEntity<?> get(@PathVariable int id) {
        Meeting m = service.get(id);
        return m == null ? gone() : ResponseEntity.ok(m);
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody(required = false) MeetingDraft draft) {
        return answer(() -> service.save(0, draft, user()));
    }

    @PutMapping("/{id:\\d+}")
    public ResponseEntity<?> update(@PathVariable int id, @RequestBody(required = false) MeetingDraft draft) {
        return answer(() -> service.save(id, draft, user()));
    }

    @PutMapping("/{id:\\d+}/rating")
    public ResponseEntity<?> rating(@PathVariable int id, @RequestBody(required = false) RatingRequest req) {
        return answerOrGone(() -> service.setRating(id, req == null ? null : req.rating(), user()));
    }

    /** Story 7118: {attendance: attended | declined | null}; answers the meeting. */
    @PutMapping("/{id:\\d+}/attendance")
    public ResponseEntity<?> attendance(@PathVariable int id, @RequestBody(required = false) com.echo.MeetingModels.AttendanceRequest req) {
        return answerOrGone(() -> service.setAttendance(id, req == null ? null : req.attendance(), user()));
    }

    @DeleteMapping("/{id:\\d+}")
    public ResponseEntity<?> delete(@PathVariable int id) {
        return answerOrGone(() -> service.delete(id, user()) ? Map.of("ok", true) : null);
    }

    @PostMapping("/{id:\\d+}/restore")
    public ResponseEntity<?> restore(@PathVariable int id) {
        return answerOrGone(() -> service.restore(id, user()) ? Map.of("ok", true) : null);
    }

    @GetMapping("/types")
    public ResponseEntity<?> types() { return ResponseEntity.ok(service.types()); }

    @PostMapping("/types")
    public ResponseEntity<?> addType(@RequestBody(required = false) DailyWorkController.NameRequest req) {
        return answer(() -> service.addType(req == null ? null : req.name, user()));
    }

    @GetMapping("/story-candidates")
    public ResponseEntity<?> storyCandidates(@RequestParam(name = "q", required = false) String q) {
        return answer(() -> service.storyCandidates(q));
    }

    @PostMapping("/from-stories")
    public ResponseEntity<?> fromStories(@RequestBody(required = false) FromStoriesRequest req) {
        return answer(() -> service.fromStories(req, user()));
    }

    // ---- Leonardo Story 7115 ----------------------------------------------------------------------------------------

    @GetMapping("/{id:\\d+}/detail")
    public ResponseEntity<?> detail(@PathVariable int id) {
        Detail d = service.detail(id);
        return d == null ? gone() : ResponseEntity.ok(d);
    }

    @PostMapping("/{id:\\d+}/notes")
    public ResponseEntity<?> addNote(@PathVariable int id, @RequestBody(required = false) NoteDraft draft) {
        return answer(() -> Map.of("id", service.saveNote(id, 0, draft, user())));
    }

    @PutMapping("/{id:\\d+}/notes/{noteId:\\d+}")
    public ResponseEntity<?> saveNote(@PathVariable int id, @PathVariable int noteId, @RequestBody(required = false) NoteDraft draft) {
        return answer(() -> Map.of("id", service.saveNote(id, noteId, draft, user())));
    }

    @DeleteMapping("/notes/{noteId:\\d+}")
    public ResponseEntity<?> deleteNote(@PathVariable int noteId) {
        return answerOrGone(() -> service.deleteNote(noteId) ? Map.of("ok", true) : null);
    }

    @PutMapping("/{id:\\d+}/attendees")
    public ResponseEntity<?> attendees(@PathVariable int id, @RequestBody(required = false) AttendeesRequest req) {
        return answer(() -> Map.of("count", service.setAttendees(id, req, user())));
    }

    @PostMapping("/{id:\\d+}/minutes")
    public ResponseEntity<?> addMinute(@PathVariable int id, @RequestBody(required = false) MinuteDraft draft) {
        return answer(() -> Map.of("id", service.saveMinute(id, 0, draft, user())));
    }

    @PutMapping("/{id:\\d+}/minutes/{minuteId:\\d+}")
    public ResponseEntity<?> saveMinute(@PathVariable int id, @PathVariable int minuteId, @RequestBody(required = false) MinuteDraft draft) {
        return answer(() -> Map.of("id", service.saveMinute(id, minuteId, draft, user())));
    }

    @PutMapping("/minutes/{minuteId:\\d+}/done")
    public ResponseEntity<?> minuteDone(@PathVariable int minuteId, @RequestBody(required = false) DoneRequest req) {
        return answerOrGone(() -> service.setMinuteDone(minuteId, req == null ? null : req.done(), user()) ? Map.of("ok", true) : null);
    }

    @DeleteMapping("/minutes/{minuteId:\\d+}")
    public ResponseEntity<?> deleteMinute(@PathVariable int minuteId) {
        return answerOrGone(() -> service.deleteMinute(minuteId) ? Map.of("ok", true) : null);
    }

    @PostMapping("/{id:\\d+}/links")
    public ResponseEntity<?> addLink(@PathVariable int id, @RequestBody(required = false) LinkDraft draft) {
        return answer(() -> Map.of("id", service.saveLink(id, 0, draft, user())));
    }

    @PutMapping("/{id:\\d+}/links/{linkId:\\d+}")
    public ResponseEntity<?> saveLink(@PathVariable int id, @PathVariable int linkId, @RequestBody(required = false) LinkDraft draft) {
        return answer(() -> Map.of("id", service.saveLink(id, linkId, draft, user())));
    }

    @DeleteMapping("/links/{linkId:\\d+}")
    public ResponseEntity<?> deleteLink(@PathVariable int linkId) {
        return answerOrGone(() -> service.deleteLink(linkId) ? Map.of("ok", true) : null);
    }

    @PostMapping("/notes/{noteId:\\d+}/files")
    public ResponseEntity<?> linkNoteFile(@PathVariable int noteId, @RequestBody(required = false) NoteFileRequest req) {
        return answer(() -> { service.linkNoteFile(noteId, req == null ? null : req.fileId(), user()); return Map.of("ok", true); });
    }

    @DeleteMapping("/notes/{noteId:\\d+}/files/{fileId:\\d+}")
    public ResponseEntity<?> unlinkNoteFile(@PathVariable int noteId, @PathVariable int fileId) {
        return answerOrGone(() -> service.unlinkNoteFile(noteId, fileId) ? Map.of("ok", true) : null);
    }

    // ---- answers -----------------------------------------------------------------------------------------------------

    private static ResponseEntity<?> gone() {
        return ResponseEntity.status(404).body(Map.of("error", "That meeting is no longer in Echo."));
    }

    private static ResponseEntity<?> answer(Supplier<Object> work) {
        try {
            return ResponseEntity.ok(work.get());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        } catch (SaveRefusedException ex) {
            return ResponseEntity.status(409).body(Map.of("error", ex.getMessage()));
        }
    }

    /** As answer, but a null result (the meeting is gone) is a 404. */
    private static ResponseEntity<?> answerOrGone(Supplier<Object> work) {
        try {
            Object v = work.get();
            return v == null ? gone() : ResponseEntity.ok(v);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        } catch (SaveRefusedException ex) {
            return ResponseEntity.status(409).body(Map.of("error", ex.getMessage()));
        }
    }
}
