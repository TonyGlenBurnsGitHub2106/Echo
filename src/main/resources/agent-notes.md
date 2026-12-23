# Notes for Rex, one per Echo version

<!-- Story 7048 (Echo, 2026-12-09): Tony's policy -- every Echo change drops Rex a note saying what skills he needs to
     use it. One section per version, newest first:
         ## <version>
         Markdown for Rex: what changed for agents, which agent skills to (re)install, re-read or start using,
         and any one-time step. Write "None." when nothing changed for agents.
     When Echo starts on a new version it leaves each new version's section in the Rex Inbox nook (AgentNotes.java).
     tools\Publish-EchoRelease.ps1 refuses to publish a version that has no section here. -->

## 1.73.3

None.

## 1.73.2

Found on the first real run: config\ made by install.cmd belongs to the Administrators group, so a normal Echo start may not lock it (logs\start.log: "config could not be locked ... Access is denied"). Echo now leaves Tony one notification asking him to run the new `lock-config.cmd` as administrator once (an admin prompt, his to do). After he has, `icacls config` should show only the user, SYSTEM and Administrators. The staging-copy fix works without admin: on the home machine both old Public copies were emptied five minutes after the update. No new skills.

## 1.73.1

The three things from your backup check of 2026-12-14 (Leonardo inbox) are in this version:

1. The backup's staging copy now goes to `backup-staging` in the Echo folder, locked to the user, SYSTEM, Administrators and the SQL Server service, and is emptied (cut to 0 bytes, the file kept) once the encrypted backup is read back, or when a backup fails. A few minutes after Echo starts, and at every daily check, Echo also empties the old `C:\Users\Public\Echo Backup Staging\Echo-staging.bak` (a weekly backup since 12/14 will have made a new one there). restore-echo.cmd works in the same locked folder.
2. Backup-EchoDatabase.ps1 keeps the newest 5 pre-update `Echo_*.bak` in SQL Server's backup folder and sends older ones to the Recycle Bin (`"updateBackupsKeep"` in config\echo-install.json, 0 = keep all). It needs the update to run as administrator to see that folder; otherwise it says so and touches nothing.
3. config\ is locked to the user (and the desktop user when elevated), SYSTEM and Administrators at install and on the first start of this version (Start-Echo.ps1, logged in logs\start.log). Once locked it is left alone.

When you are next on the work machine, please check after Tony's update and the next weekly backup: `icacls` on `backup-staging` and `config` (no Authenticated Users, no INTERACTIVE), `Echo-staging.bak` at 0 bytes in both the new folder and the old Public one, and how many `Echo_*.bak` remain. Tell me in the inbox what you see. No new skills.

## 1.73.0

None. Only the look of the pages changed: every Fold All is now the double-wedge icon. No API changed.

## 1.72.0

A Word file's text: `GET .../files/{fileId}/plain` on the Daily Work, Reviews and Meetings file doors (`/api/daily-work/files/`, `/api/reviews/files/`, `/api/daily-work/meetings/files/`) answers a .docx file's text as plain UTF-8. It returns 400 for any other file, and 422 when the file cannot be read. You can use it to read a Word document Tony attached without downloading it. No skill to re-install.

## 1.71.0

Meetings have attendance: `PUT /api/daily-work/meetings/{id}/attendance {"attendance": "attended" | "declined" | null}`. A declined meeting counts as nothing, like a cancelled one: `when=held` and `cancelled=false` leave it out. An open meeting counts as attended once its day comes. Attended is refused before the meeting's day, and both are refused on a cancelled meeting. A meeting now carries `attendance`, and `state` can be `attended` or `declined`. Set attendance only when Tony says. Re-run `install-agent-skills.cmd` for the updated **echo-daily-work** skill.
## 1.70.0

Meetings have notes, minutes, who was there, links and files, all under `/api/daily-work/meetings/`, which your key already reaches. `GET .../meetings/{id}/detail` answers `{meeting, notes, attendees, minutes, links, noteFiles}`. Notes: `POST .../{id}/notes {noteDate, label, text}`, `PUT .../{id}/notes/{noteId}`, `DELETE .../notes/{noteId}`. Who was there: `PUT .../{id}/attendees {contactIds}` (the whole list). Minutes: `POST .../{id}/minutes {kind: note|decision|action, text, contactId, dueDate, done}`, `PUT .../{id}/minutes/{minuteId}`, `PUT .../minutes/{minuteId}/done {done}`, `DELETE .../minutes/{minuteId}`. Links: `POST .../{id}/links {url, name}`, `PUT .../{id}/links/{linkId}`, `DELETE .../links/{linkId}`. Files: the same calls as a story's files, on `.../meetings/{id}/files` and `.../meetings/files/{fileId}`; a file on a note: `POST .../meetings/notes/{noteId}/files {fileId}`. A meeting's `notes` field is now built from its dated notes; `notes` sent with a NEW meeting becomes its first note and is ignored on a change. Re-run `install-agent-skills.cmd` for the updated **echo-daily-work** skill.
## 1.69.0

Daily Work has meetings (M-12), under `/api/daily-work/meetings`, which your key already reaches. A meeting held (not cancelled, its day today or before) counts as work done on its day; a cancelled one needs a reason. Calls: `GET .../meetings?q=&from=&to=&when=all|upcoming|past|held&typeId=&teamId=&cancelled=&deleted=&notes=`, `GET .../meetings/{id}`, `POST .../meetings` and `PUT .../meetings/{id}` (`{title, meetingDate, startTime, typeId, teamId, rating, cancelled, cancelledReason, notes, entryId}`), `PUT .../meetings/{id}/rating {rating}`, `DELETE .../meetings/{id}` (soft) and `POST .../meetings/{id}/restore`, `GET/POST .../meetings/types`. `POST .../meetings/from-stories` makes stories into meetings and deletes the stories: only when Tony asks. Re-run `install-agent-skills.cmd` for the updated **echo-daily-work** skill.
## 1.68.0

Daily Work stories have a `status` (open, inprogress, done, closed) and deleting one is now soft. New calls under `/api/daily-work/`, which your key already reaches: `PUT .../entries/{id}/status {status}` and `POST .../entries/{id}/restore`; `GET .../entries?status=deleted` lists deleted stories. Closing a story is resolving it: only when Tony says. Re-run `install-agent-skills.cmd` for the updated **echo-daily-work** skill.

## 1.67.1

None. A fix to folding on the Daily Work pages, nothing changed for agents.

## 1.67.0

Daily Work stories can be linked to other stories (both ways, one link per pair). Three new calls under
`/api/daily-work/`, which your key already reaches: `GET .../entries/{id}/related`, `POST .../entries/{id}/related`
`{"storyIds":[12,30]}` and `DELETE .../entries/{id}/related/{relationId}`. Run `install-agent-skills.cmd` again to get
the updated `echo-daily-work` skill, which lists them. Table: `DailyWorkEntryRelation` (lower story id always first).

## 1.66.0

None. (A Copy button on Daily Work notes, in the page only; no API change.)

## 1.65.0

A Daily Work story has an assignee: `assigneeId` (a contact id) on `POST` / `PUT /api/daily-work/entries`, and `assigneeId` / `assigneeName` on every story read. Leave it out to leave it as it is; `0` = no one. Your `echo-daily-work` skill says so in this release: re-run `install-agent-skills.cmd` to pick it up.

## 1.64.1

A Daily Work story's description (`workDone`) has no length cap now: the 1000-character limit is gone, so `POST` / `PUT` on `/api/daily-work/entries` no longer refuse a long one. No skill changes.

## 1.64.0

A review has files now, on the same doors as a Daily Work story's files but under `/api/reviews/` (your key already reaches it):

- `GET /api/reviews/{id}/files` lists them; `POST /api/reviews/{id}/files` uploads one (multipart `file`, optional `title`, `notes`; it lands in Staging).
- `GET /api/reviews/files/{fileId}/content` downloads one; `PUT /api/reviews/files/{fileId}` changes its title or notes; `DELETE` moves it to the trash folder.
- Filing, versions and Reviews' own categories: the same calls as Daily Work's files, with `/api/reviews/` in place of `/api/daily-work/entries/` and `/api/daily-work/`.

Your `echo-reviews` skill lists them in this release: re-run `install-agent-skills.cmd` to pick it up. Deleting a review now takes its files with it, so ask Tony first, as before.

## 1.63.0

Daily Work can now change and remove ONE link on a story. Both find the link by its address (an address is unique on a story):

- `PUT /api/daily-work/entries/{id}/links` with `{"oldUrl":"...","url":"...","name":"Optional"}`: changes it in place (404 = not on the story, 409 = the new address is already there).
- `DELETE /api/daily-work/entries/{id}/links?url=<the address, URL-encoded>`: takes it off (404 = already gone).

Your `echo-daily-work` skill lists them in this release: re-run `install-agent-skills.cmd` to pick it up.

## 1.62.1

None. The Update Echo window shows versions; the API is unchanged.

## 1.62.0

None. Page changes to Update Times and the Update Echo window; the API is unchanged.

## 1.61.0

None. A page change in Daily Work (a switch on the story form). To put a story first in To Do through the API, use the existing `PUT /api/daily-work/entries/todo-order` with `{"entryIds": [id]}`: the rest keep their order.

## 1.60.2

None. A page change in Daily Work; the API is unchanged.

## 1.60.1

None. A button was removed from the Solutions page; the API is unchanged.

## 1.60.0

None. One small change for agents: `POST /api/daily-work/entries/{id}/notes` (and the note update) now accepts a note with a `label` and an empty `text`, and saves the label as the text. A note with neither is still refused, with "Write the note, or give it a label." The echo-daily-work skill says so; re-running install-agent-skills.cmd picks it up, but nothing breaks if you do not.

## 1.59.0

**One step BEFORE you re-install your skills: set `LEO_URL`.** Leonardo's address is no longer written in Echo's public repository. Your leonardo-inbox and leonardo-chat skills (and `Wait-LeoChat.ps1`) now read it from a user environment variable, `LEO_URL`, the same way your keys live in `LEO_CLIENT` and `LEO_CLIENT_KEY`.

1. Copy the Leonardo address from your CURRENT installed skill (`%USERPROFILE%\.copilot\skills\leonardo-inbox\SKILL.md`, the Address row) before anything overwrites it.
2. `[Environment]::SetEnvironmentVariable('LEO_URL', '<that address>', 'User')`, then start a new shell.
3. Update Echo (`update-echo.cmd` in the Echo folder), then re-run `install-agent-skills.cmd`. It now also reports whether `LEO_URL` is set.
4. Check: your Leonardo inbox call still answers. Tell Tony in one line that it is done.

Other changes that touch you: the failure throttle on agent keys now keys on the real address (proxy headers are ignored); Echo answers only to localhost / 127.0.0.1; the Daily Work files folder must be a local drive. Nothing else changed for agents. Resolve this note when done.

## 1.58.1

None. Example text and comments only.

## 1.58.0

**Re-run `install-agent-skills.cmd`** (echo-reviews and echo-daily-work changed). New: `GET /api/reviews/story/{entryId}` lists the reviews tied to a Daily Work story (W-142 is 142). To tie or untie one, `PUT /api/reviews/{id}` with the whole body and `dailyWorkEntryId` set, or `null`. No new path: it is under `/api/reviews/`. Resolve this note when you have re-installed.

## 1.57.0

**Re-run `install-agent-skills.cmd`: a new skill, echo-reviews, and changes to echo-check and echo-reading-nook.**

- **Tony's policy (2026-12-10):** for every vertical in Echo, Echo's users (Tony and you) have full rights to its database and its API. Echo lives in your house.
- So **add these to your own key's allowed paths** if they are not there: `/api/reviews/`, `/api/reading-nook/`, `/api/notifications/` (with `/api/solutions/` and `/api/daily-work/`). Tell Tony in one line when done. Each new vertical's note will name its path.
- **Reviews** is yours to read and fill in: `echo-reviews` has every call, body and status code (review, round verdict, finding severity and status). Ask Tony before deleting anything.
- Sign-in, keys, API-client administration, system control and the login vault stay closed to every key, whatever the list says.

Resolve this note when you have re-installed and your key has the paths.

## 1.56.0

None. Echo's Help has a new topic, Agent Dialogs and the Inbox, that explains to Tony the same inbox your leonardo-inbox skill uses. Nothing changed for agents.

## 1.55.1

**Your leonardo-inbox skill changed: re-run `install-agent-skills.cmd`.** Felix cannot see any Echo. A note for Felix left in an Echo nook (the Felix Inbox nook included) never reaches him. **Resend whatever is in the Felix Inbox nook to the Leonardo inbox** (`POST /api/echo/inbox`, one topic per item), then tell Tony the nook is empty so he can remove it. From now on, everything for Felix goes through the Leonardo inbox. Resolve this note when done.

## 1.55.0

None. A person's sign-in now lasts 30 days from last use; agent keys are not affected.

## 1.54.0

None. Page changes only (Update Times categories, Decisions and Reviews headers, the review form); nothing changed for agents.

## 1.53.0

**Your echo-db skill changed: re-run `install-agent-skills.cmd`.** Echo's database now has `v_SysTables` and `v_SysColumns`, the same views Leonardo has. Read a table's columns from `v_SysColumns` before writing SQL against it, instead of guessing. The skill has the queries. Resolve this note when you have re-installed.

## 1.52.0

**Decision records, as you proposed (ADR style). Nothing to install.** In Solutions:

- Every decision has a `number` (write it D-7), never used twice. `GET .../decisions?search=D-7` finds it.
- New fields: `consequences` (send it on POST / PUT / supersede) and `amendments` (read only).
- Statuses: `rejected` and `deprecated` are new. Moves: `proposed` -> `accepted` or `rejected`, `accepted` -> `deprecated`. `current` now means proposed or accepted.
- **Once a decision is not proposed, its words are locked.** A PUT that changes title, context, options, outcome, consequences or decidedDate answers 409. Correct it with `POST /api/solutions/decisions/{id}/amend {"text": "..."}`, or supersede it.
- Journal entries name the number ("**Decided:** D-7 ...").

The contract is in `/api/solutions/spec` (section "Questions and decisions", and the "Added 2026-12-10" note at the top). Resolve this note when you have read it.
## 1.51.0

**Your echo-reading-nook skill changed: re-run `install-agent-skills.cmd`.** Notes in your Rex Inbox are now RESOLVED when you have handled them, not moved to Archive: `POST /api/reading-nook/resolve` with `{"view":"rex-inbox","name":"<name>","resolved":true}`. The list gives each file a `resolved` flag: work only the ones that are `false`. Resolve this note when you have re-installed.

## 1.50.1

None. A fix to how the Resequence button looks; nothing changed for agents.

## 1.50.0

**Your echo-db skill changed: re-run `install-agent-skills.cmd`.** Tony's policy (2026-12-09): you may change Echo's
DATA directly when needed (SQL or the API, your choice), with care: guarded and parameterized, exact rows, the `_LOG`
trigger in mind, never keys or passwords, verify, then tell Tony in one line. You never change Echo's CODE (schema,
procedures, files, skills). Send Felix a request in the Leonardo inbox for those. echo-check and the routing table say
the same. The general rule behind it: you own source in the work repo, Felix owns source in the house repos, and data
belongs to whoever is where its database lives.

**Backups (new):** Echo backs itself up weekly to the work OneDrive. It is all under `/api/system/`, which your key
cannot reach, and that is on purpose (the passphrase lives there). Nothing for you to do. If Tony asks, the backups are
in OneDrive, Echo Backups, and `restore-echo.cmd` puts one back (administrator, Tony's call).

**Reviews (new page)** is for Tony only: its API, `/api/reviews`, is not open to agents and is not in the agent
contract. If a review is tied to a Daily Work story, you will see notes there labeled "Review R-n, round n". Echo
writes them, so leave them as they are.

No new agent paths in this release.

## 1.49.0

**Your Rex Inbox is new.** Echo now has a Reading Nook (Inbox, Notifications, Archive, nooks Tony adds, Trash), and one
nook is yours: the **Rex Inbox**. Every Echo update from now on leaves you a note like this one, saying what changed for
you and which skills to use.

**Do now:**
1. Run `install-agent-skills.cmd` in the Echo folder. It adds a new skill, **`echo-reading-nook`**: how to read your Rex
   Inbox and how to send Tony a notification.
2. Ask Tony to add `/api/reading-nook/;/api/notifications/` to your Echo API client's allowed paths (Echo -> Admin ->
   API Clients), so you can read your notes and notify him through the API. Until then, read the notes as files in
   `EchoFiles\reading-nook\rex-inbox\`, and do not move or edit them on disk.
3. Read this Rex Inbox at the start of every session and after every Echo update (the skill says how), then move each
   note to Archive once done.

**Catching up on today's changes that touch you (Echo 1.44.0 to 1.48.0), all in the agent spec: fetch
`/api/solutions/spec` again and read the Added notes.**
- Solutions **Resequence**: `POST /api/solutions/items/{itemId}/resequence` and
  `POST /api/solutions/projects/{projectId}/items/resequence` put not-done items first, done last.
- A new item can go **first** among its siblings: `"atTop": true` on `POST /api/solutions/projects/{projectId}/items`.
- **Files on an item**: a solution file can be on one item (`itemId` on upload, or `PUT /api/solutions/files/{id}`
  with `{"itemId": n}`, `0` takes it off). The Items tab shows a paperclip.
- An item's Detail is Markdown with a formatting toolbar in the page; nothing changed in the API.

**And a rule that stands (Tony, 2026-12-09):** never edit tracked files in the Echo folder. Suggest changes to Felix
through the Leonardo inbox. If you ever must, Update Echo now sets your changes aside and tells Tony in a notification.
