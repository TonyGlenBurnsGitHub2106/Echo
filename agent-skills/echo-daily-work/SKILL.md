---
name: echo-daily-work
description: Echo's Daily Work, Tony's own work stories (W-142), each with dated notes, action items and links. Use when Tony says "check Daily Work", "look at my notes on X", "review my Daily Work on <topic>", "what did I do on <day / this week>", "log work", "add a note to W-142", "start a story", "add an action item", "tick it off", "resolve W-142", or names a story number. Complete flows for reading and writing, through Echo's API.
---

# Echo Daily Work -- every flow

Read `echo-check` once for the address, the key headers (`$h` below) and the 403 / 503 rules.
`$E` below is `{{ECHO_URL}}`.

## What Daily Work is

- A **story** is one piece of Tony's work: `id` (shown as **W-<id>**), `title`, `workDone` (an old
  one-line summary, often empty), `contacts` ("Who for"), `teamName`, `kindName` ("Kind of work"),
  `storyRef` (a Jira key), `webLinks`, `followUp`, `resolvedDate` / `resolution` (blank = open), and since Echo 1.68.0
  `status` (open, inprogress, done or closed; closed = resolved) and `deletedOn` (set only on a deleted story).
- A story's **notes** (`noteItems`) are the real record: each has `noteDate` (the day the work was done),
  `text` (Markdown) and an optional `label` (blank = the note shows its first line). The reports count a
  story on a day only when it has a note or a ticked action item that day.
- **Action items** (`items`): a checklist inside the story, nested by `parentId`. `status` is open,
  inprogress, blocked, done or skipped. Ticking one done writes its own "Done: <item>" note. A parent
  follows its sub-items.
- Tony resolves a story himself. Never resolve one unless he asks.

## Read

| Want | Call |
|---|---|
| Open stories (the queue) | `GET $E/api/daily-work/entries?status=open` |
| Find a story by words | `GET $E/api/daily-work/entries?q=billing&status=all` (matches title, what was done, Jira key, action item titles. **Not note text**: see below) |
| One story by number | `GET $E/api/daily-work/entries?q=W-142` or `GET $E/api/daily-work/entries/142` |
| One story with EVERYTHING (all notes in full, items, links) | `GET $E/api/daily-work/entries/{id}` |
| Notes in a span of days | `GET $E/api/daily-work/notes?from=2026-12-01&to=2026-12-07` |
| Notes of some stories | `GET $E/api/daily-work/notes?entryIds=142,150` |
| Action items of some stories | `GET $E/api/daily-work/items?entryIds=142` |
| Teams, contacts, kinds | `GET $E/api/daily-work/lookups` |
| Stories worked on in a span | `GET $E/api/daily-work/entries?from=2026-12-01&to=2026-12-07&activity=true&status=all` |
| A story's reviews (R-12) | `GET $E/api/reviews/story/{id}`: see `echo-reviews` |

Dates are `yyyy-MM-dd`. `status` is open, resolved, deleted or all (default all; deleted lists only deleted stories, any date). `top` caps the list (500).

### "Review my Daily Work on <topic>" (the full flow)

1. `GET .../entries?q=<topic>&status=all`: stories whose title or items name it.
2. Search NOTE text too, which the API search does not do. Either read the notes
   (`GET .../notes?from=<a year ago>&to=<today>` and filter on `text` and `label`), or ask the database
   (`echo-db`: `DailyWorkNote.NoteText LIKE '%topic%'`). Do both when unsure.
3. For each story found, `GET .../entries/{id}` and read every note in date order.
4. Report: each story as "W-142 Title", its status, then what the notes say, by date. Say what you searched.

## Write (every change through the API, never SQL)

| Do | Call | Body |
|---|---|---|
| Log work on a story (a dated note) | `POST $E/api/daily-work/entries/{id}/notes` | `{"noteDate":"2026-12-07","text":"What was done","label":"Optional short label"}` (since 1.60.0 a label alone is enough: it becomes the text) |
| Start a story | `POST $E/api/daily-work/entries` | see below |
| Edit a note | `PUT $E/api/daily-work/notes/{noteId}` | `{"noteDate","text","label"}` |
| Add an action item | `POST $E/api/daily-work/entries/{id}/items` | `{"title":"Call billing","parentId":null,"dueDate":null,"day":"2026-12-07"}` |
| Tick / untick an item | `PUT $E/api/daily-work/items/{itemId}/status` | `{"status":"done","day":"2026-12-07"}` (open, inprogress, blocked, done, skipped) |
| Add a link | `POST $E/api/daily-work/entries/{id}/links` | `{"url":"https://...","name":"Optional"}` |
| Change a link (Echo 1.63.0) | `PUT $E/api/daily-work/entries/{id}/links` | `{"oldUrl":"the address now","url":"https://...","name":"Optional"}` |
| Remove a link (Echo 1.63.0) | `DELETE $E/api/daily-work/entries/{id}/links?url=<address, URL-encoded>` | none |
| Stories linked to a story (Echo 1.67.0) | `GET $E/api/daily-work/entries/{id}/related` | none; answers `[{relationId, id, title, workDonePreview, workDate, resolvedDate, itemCount, itemOpenCount, linkedBy, linkedDate}]`, open first |
| Link stories to a story (Echo 1.67.0) | `POST $E/api/daily-work/entries/{id}/related` | `{"storyIds":[12,30]}`; answers `{"added":n}`. A link goes both ways; already linked ones are passed over (409 when none is new); never the story itself |
| Unlink two stories (Echo 1.67.0) | `DELETE $E/api/daily-work/entries/{id}/related/{relationId}` | none; both stories stay |
| Flag for follow-up | `PUT $E/api/daily-work/entries/{id}/follow-up` | `{"followUp":true}` |
| Resolve (only when Tony says) | `PUT $E/api/daily-work/entries/{id}/resolved` | `{"resolved":true,"resolution":"Optional line"}` |
| Reopen | same | `{"resolved":false}` |
| Set a story's status (Echo 1.68.0) | `PUT $E/api/daily-work/entries/{id}/status` | `{"status":"inprogress"}`: open, inprogress, done or closed. closed stamps the resolved date (only when Tony says), any other clears it |
| Restore a deleted story (Echo 1.68.0) | `POST $E/api/daily-work/entries/{id}/restore` | none; 404 when it is not deleted. Delete is soft since 1.68.0: everything under the story is kept |

**Start a story.** A story needs Who for, Team and Kind of work. Read their ids from `lookups`
(add one if missing: `POST .../contacts {"name","teamId"}`, `POST .../teams {"name"}`, `POST .../kinds {"name"}`,
each find-or-create). Then one call makes the story and its first note together:

```json
{ "title": "Billing export fails on Mondays", "workDone": "", "teamId": 3, "kindId": 2,
  "contactIds": [7], "followUp": false, "webLinks": [],
  "noteItems": [ { "noteDate": "2026-12-07", "text": "Found the failing job.", "label": "First look" } ] }
```

It answers `{"id": 143}`, so the story is W-143.

**Assignee (Echo 1.65.0).** `assigneeId` is the contact the story is assigned to (from `lookups` contacts).
Leave it out to leave the assignee as it is (a new story then has none), send `0` for no one. A story read
carries `assigneeId` and `assigneeName`. The page starts a new story as Tony Burns's; when you start one for
Tony, send his contact's id.

**Never PUT a whole story to add a note.** A PUT of `entries/{id}` with `noteItems` REPLACES the story's
notes with that set. Use `POST .../notes` to add one.

## Meetings (Echo 1.69.0)

Daily Work has meetings (M-12) on their own tab. Tony (2026-12-17): a meeting "will be considered done on the day the
meeting is due, unless I say it was cancelled, which will have to be provided." So a **held** meeting (not cancelled,
its day today or before) is work done that day, like a note; a cancelled one needs its reason and counts as nothing.
Nobody's attendance is kept, on purpose. Value is 1 to 5 stars, or none.

| Do | Call | Body |
|---|---|---|
| Find meetings | `GET $E/api/daily-work/meetings?q=&from=&to=&when=&typeId=&teamId=&entryId=&cancelled=&deleted=&notes=&top=` | when: all (default), upcoming (today on), past, held. `cancelled=false` leaves cancelled out, `deleted=true` lists only deleted ones, `notes=true` sends whole notes (else 300 characters and `notesCut`). "M-12" alone finds meeting 12 |
| One meeting | `GET $E/api/daily-work/meetings/{id}` | none; whole notes. `state` is cancelled, held or upcoming |
| Add a meeting | `POST $E/api/daily-work/meetings` | `{"title":"Sprint planning","meetingDate":"2026-12-17","startTime":"09:30","typeId":2,"teamId":3,"rating":4,"cancelled":false,"cancelledReason":null,"notes":"Markdown","entryId":null}`; answers the meeting |
| Change one | `PUT $E/api/daily-work/meetings/{id}` | the same body, whole (a field left out is cleared) |
| Rate one | `PUT $E/api/daily-work/meetings/{id}/rating` | `{"rating":4}`, or `{"rating":null}` for none |
| Delete / restore | `DELETE $E/api/daily-work/meetings/{id}` / `POST $E/api/daily-work/meetings/{id}/restore` | none; delete is soft |
| Kinds of meeting | `GET $E/api/daily-work/meetings/types`, `POST $E/api/daily-work/meetings/types` | `{"name":"Stand-up"}` (find or make) |
| Stories that look like meetings | `GET $E/api/daily-work/meetings/story-candidates?q=` | none |
| Make stories into meetings (only when Tony asks) | `POST $E/api/daily-work/meetings/from-stories` | `{"entryIds":[12],"perDay":true,"typeId":null}`; each story becomes one meeting per note day (or one in all) and is then soft-deleted. Answers `{meetingIds, storiesMoved, refused}` |

**A meeting's notes, minutes, links and files (Echo 1.70.0).** Each meeting has a page of its own with these. Tony
(2026-12-17): "Meetings need files attached ... They need notes. I need to be able to record what minutes of a meeting
with contacts if I choose to." Who was there is optional; never fill it in unless Tony gives the names.

| Do | Call | Body |
|---|---|---|
| Everything on a meeting | `GET $E/api/daily-work/meetings/{id}/detail` | none; `{meeting, notes, attendees, minutes, links, noteFiles}` |
| Add a note | `POST $E/api/daily-work/meetings/{id}/notes` | `{"noteDate":"2026-12-17","label":"Optional","text":"Markdown"}` (a label alone is the note); answers `{id}` |
| Change / delete a note | `PUT $E/api/daily-work/meetings/{id}/notes/{noteId}` / `DELETE $E/api/daily-work/meetings/notes/{noteId}` | the same body / none |
| Who was there | `PUT $E/api/daily-work/meetings/{id}/attendees` | `{"contactIds":[3,7]}`, the WHOLE list (empty = nobody); contacts from `lookups` |
| Add a line of the minutes | `POST $E/api/daily-work/meetings/{id}/minutes` | `{"kind":"action","text":"Send the report","contactId":7,"dueDate":"2026-12-20","done":false}`; kind note, decision or action (only an action keeps dueDate and done) |
| Change / tick / delete a line | `PUT .../{id}/minutes/{minuteId}`, `PUT .../minutes/{minuteId}/done {"done":true}`, `DELETE .../minutes/{minuteId}` | |
| Links | `POST .../{id}/links {"url","name"}`, `PUT .../{id}/links/{linkId}`, `DELETE .../links/{linkId}` | the same address twice is a 409 |
| Files | `GET/POST $E/api/daily-work/meetings/{id}/files` (multipart `file`), `GET .../meetings/files/{fileId}` ... | the same as a story's files |
| A file on a note | `POST $E/api/daily-work/meetings/notes/{noteId}/files {"fileId":12}`, `DELETE .../notes/{noteId}/files/{fileId}` | the file must be on the same meeting |

**Attendance (Echo 1.71.0).** `PUT $E/api/daily-work/meetings/{id}/attendance {"attendance":"attended"}` (or `"declined"`,
or `null` for open). Declined counts as nothing (like cancelled); open is taken as attended once its day comes. Attended is
refused before the meeting's day; both are refused on a cancelled meeting. Only when Tony says.

A meeting's `notes` field (in lists and reports) is built from its dated notes. `notes` sent when ADDING a meeting
becomes its first note; on a change it is ignored (change notes through the notes calls).
The same title on the same day at the same time is refused (409). A cancelled meeting with no reason is a 400.
## Answers

400 = bad input (the message says what), 404 = no such story, 409 = refused and nothing saved (the same
note twice the same day, a contact that is gone ...). Read the message and tell Tony plainly.
