# Echo release notes

<!-- Story 7015 (Echo, 2026-12-08): the release notes travel inside the program, so every Echo knows the notes of
     its own version and of every version before it. One section per version, newest first:
         ## <version> (<yyyy-mm-dd>)
         - one change per line, in the words of someone who uses Echo
     Publish-EchoRelease.ps1 refuses to publish a version that has no section here. -->

## 1.73.3 (2026-12-23)

- Daily Work: a story's status button (Open, In Progress, Done, Closed) keeps what you set it to. Before, if the list redrew during the two seconds before the save, the change was lost and the story showed Open again. Leaving the page right after a tap now saves at once too.

## 1.73.2 (2026-12-22)

- **lock-config.cmd** locks the config folder when Echo itself is not allowed to (the folder was made by an administrator at install). Echo leaves one notification when that is the case: right-click **lock-config.cmd** in the Echo folder and choose **Run as administrator**, once.

## 1.73.1 (2026-12-22)

- **Backups no longer leave an unencrypted copy of the database behind.** SQL Server now writes its copy into `backup-staging` in the Echo folder, which only you, Windows, administrators and SQL Server can open, and Echo empties it as soon as the encrypted backup is checked (or the backup fails). The old copy in `C:\Users\Public\Echo Backup Staging` is emptied a few minutes after Echo starts on this version, and Echo checks again every day. The backup notification says the copy was emptied.
- **Pre-update backups are kept to five.** Every update backs the database up first. Echo now keeps the newest five and sends older ones to the Recycle Bin (only its own). `"updateBackupsKeep"` in `config\echo-install.json` changes the number, 0 keeps all.
- **The config folder (Echo's keys) is locked** to you, Windows and administrators, the first time Echo starts on this version.
- **restore-echo.cmd** unpacks into the same locked folder, not `C:\Users\Public`.

## 1.73.0 (2026-12-18)

- Everywhere in Echo, folding or opening a whole list is now one **icon**: the double wedge you know from Daily Work. The worded **Expand all** / **Collapse all** / **Open all** / **Fold all** buttons are gone: on a solution's Overview, Items, Log, Notes, Topics, Terms, Testing, QA, Configuration and Files tabs, on Daily Work, a story's notes, Reviews, Release Notes, Settings, Update Times and the dashboard. Hold the pointer on it to read what the next tap does.
- **Items tab:** the icon sits at the right of the **Items and tools** row, so it stays in sight when the tools fold away. It steps: open the projects (items folded), then open every item, then fold everything. Each project's band has its own icon for just that project.
- **Overview:** its icon steps through the bands and then the project cards, so the separate project buttons are gone.
- **Notes tab:** one icon replaces Fold kinds / Fold notes. It opens the kinds, then the notes, then folds everything. On an open note it folds or opens the note and its steps.

## 1.72.0 (2026-12-17)

- A **Word file (.docx)** now has a **View** link on every Files tab, the same as a PDF or a picture: on a story, a review, a meeting, and on a meeting's row on the Meetings tab. View shows its text in the sepia file window: its paragraphs, bulleted lists, and tables as lines with the cells separated by a bar. **Reader** and **Print** work on it too. Download still gives you the Word file itself. (An old-style .doc file still has only Download.)


## 1.71.0 (2026-12-17)

- Meetings tab: a meeting's row now shows its **files**. Tap the paperclip count, or open the row, and each file has **View** and **Download**. View is the same sepia window you know from a story's Files tab.
- That sepia file window is now **one shared piece of Echo**. The story, review and meeting Files tabs and the Meetings tab all open the same one, so it looks and works the same everywhere: Download, Open folder, New version, Reader, Print and earlier versions.
- Meetings tab, **When**: a new **Done this workweek (Mon to Fri)** shows only the meetings held this week, Monday to Friday, leaving out cancelled ones. **Coming up (today on)** is now called **Today and later**. Your choice is remembered, as before.
- Meetings: **Attended?** marks a meeting you went to (it shows **Attended**), and **Decline** marks one you did not go to after all. A declined meeting counts as nothing, like a cancelled one: it leaves the Days tab, the reports and To Do. An open meeting is taken as attended once its day comes. Both buttons are on each row of the Meetings tab and at the top of a meeting's page. Echo asks before changing either, and tapping the button again makes the meeting open again.

## 1.70.0 (2026-12-17)

- Every meeting has a **page of its own**: tap its title (or **Open**) on the Meetings tab. Its tabs are **Details**, **Notes**, **Minutes**, **Links** and **Files**.
- **Files:** the Files tab works the same as a story's. You can upload, scan, paste a picture, file into categories, keep versions, view and download. A meeting's row on the Meetings tab shows how many files it has.
- **Notes:** many dated notes, like a story's, each with an optional label, formatted, and rolled up to the label. Each note has a paperclip for its files, Copy, Edit and Delete. A meeting's old single Notes box became its first note.
- **Minutes:** an optional **Who was there** list (pick people, or type a new name and it becomes a contact). Below it are the minutes, one line each: a **note**, a **decision** or an **action item**. Each line can name a person (who said it, or who owns the action). An action item can have a due day and a tick for done. You can filter to decisions, action items or open actions.
- **Links:** web links on a meeting, each with a name if you like, plus Edit and Delete.
- **Bring in from stories** now carries a story's notes as real notes, its links as links, and its **files** onto the meetings. A file follows the note it was on. The Description becomes a note.
- Print on a meeting's page prints the whole meeting: who was there, the minutes, the notes, the links and the files.
- Fixed: pressing Enter while picking people in a sheet no longer saves the sheet. It adds the person.

## 1.69.0 (2026-12-17)

- Daily Work has a **Meetings** tab. Each meeting has its day and start time, a **type** (pick one or **+ Add** a new one), a team, notes and a **value of 1 to 5 stars**. Tap a star on the row to rate it, and tap the same star again to clear it. Nobody's attendance is kept.
- A meeting counts as **work done on its day**, the way a note or a checked-off item does. If it was **cancelled**, tick Cancelled and say why (Echo asks for the reason). A cancelled meeting counts as nothing.
- Held meetings show on the **Days** tab and in **A day / A week / Any dates: what I did**, **stories worked on** and the **stand-up** ("Meeting: ..."). Meetings still to come show on **To Do** ("Meetings coming up") and in **what is not done**, **My To Do list** and the **To Do Summary**.
- Two new reports: **Meetings between dates** (grouped by type or team, with notes and a summary) and **What meetings are worth** (the average stars for each type of meeting).
- The Meetings tab has search (words, or M-12), When (coming up, past, this week, the last 30 days, between dates, all), type and team filters, grouping by day, week, month, type, team or rating, folds with the Fold All icon, and Print. Each group has its own **+ Add**, already set to that group's day or type. **Next week** on a meeting opens the same meeting a week later, ready to save.
- **Bring in from stories** makes meetings you logged as stories into meetings: one for each day the story has notes (or one for the whole story), with its notes and links. The story then leaves Daily Work (Stories, Deleted, has Restore).

## 1.68.0 (2026-12-15)

- Daily Work: every story has a status, **Open**, **In Progress**, **Done** or **Closed**, on one button beside its number (Stories cards, To Do and the story's page). Tap it to step to the next one. It saves 2 seconds after your last tap. Closed is the same as resolved, and stories you resolved before read Closed.
- Daily Work: deleting a story no longer throws it away. It leaves your lists with everything kept, and **Stories, Deleted** lists it with **Restore**.

## 1.67.1 (2026-12-15)

- Daily Work: folding works again on the To Do tab and on a story's Action Items while a filter is on (Hide closed, a status or a person). A filter used to force every story and item open, so no fold did anything. Your folds now always win, and the filter only hides what does not match.

## 1.67.0 (2026-12-15)

- Daily Work: link stories to other stories. A story's own page has a Linked stories tab: + Link stories lets you search, tick one or more stories and link them all at once. A link shows on both stories, each linked story opens with a tap, and Unlink takes the link off both.

## 1.66.0 (2026-12-14)

- Daily Work: every note has a Copy button (a clipboard, beside its pencil). It copies the whole note, even one a card shows cut short, and it pastes into Outlook, Teams or Word with its bold, lists and links.

## 1.65.0 (2026-12-14)

- Daily Work: a story has an Assignee. A new story starts as Tony Burns's. Pick anyone else, or type a new name and tap + Add assignee. The story's View and its page show it, and search finds stories by it.

## 1.64.1 (2026-12-14)

- Daily Work: a story's Description holds any length now. It stopped at 1000 characters before.

## 1.64.0 (2026-12-13)

- Reviews: a review has a Files tab, the same as a Daily Work story's. Upload or drop files (or paste a screenshot with Ctrl+V), file them under categories of Reviews' own, mark them Important, give them a document date, view them, open them in the Reader, download, print, keep earlier versions, and delete (the file goes to a trash folder). The tab shows how many files the review has.
- Review files are kept in the Daily Work files folder (Echo, Settings), in a reviews folder. Deleting a review moves its files to the trash folder too.

## 1.63.0 (2026-12-13)

- Daily Work: on a story's Links tab every link has its own Edit (the pencil) and Delete (the cross). Edit opens the same box as + Add link, filled in, with a Delete in it too. Delete asks first. The Edit links button at the top of the tab is gone.

## 1.62.1 (2026-12-11)

- Update Echo: the window and the Settings card now start with the version Echo is running ("Running Echo 1.62.1, release ..."), and the last update says which version it went from and to, even when an older update wrote its message without them.

## 1.62.0 (2026-12-11)

- Update Times: every column heading sorts. Time, Share of the whole, Average, Longest, Steps and In sort as numbers, largest first. Tap the same heading again to turn it around. The first column puts things back in the order they happened. Echo remembers the sort.
- Update Times: the Took column is now Time, and every heading sits right over its numbers. A category's drill button says See steps.
- Update Echo: the message at the end names the versions, for example "Echo went from version 1.61.0 to version 1.62.0 and is running."

## 1.61.0 (2026-12-11)

- Daily Work: a story's Edit form (and a new story's) has a switch at the top, Put it at the top of To Do. Turn it on and Save, and the story goes first in To Do, ahead of everything else, while the rest keep their order. It is off each time the form opens.

## 1.60.2 (2026-12-10)

- Daily Work: the Stories and Days tabs roll their filters up with the same caret the To Do tab has, at the front of the list's tools beside + Log work. Rolled up, the line says what is filtered. The Filters button in the page header is gone.

## 1.60.1 (2026-12-10)

- Solutions: an item's row no longer has the double-tick button that checked or unchecked all its sub-items. It was too easy to touch by accident. Tapping the item's own tick still offers Check all / Uncheck all.

## 1.60.0 (2026-12-10)

- Daily Work: paste a screenshot straight onto a story. Press **Ctrl+V** anywhere on the story's page (not in a text box), or tap **Paste screenshot** on its Files tab. The picture is saved to the story's files as "Screenshot <date time>.png".
- Daily Work: a note with a label and nothing written now saves, using the label as its text.
- Daily Work: the story's **Description** box opens four lines tall.
- Solutions: the item window's **Title** (and Due date) now runs the full width of the window, lined up with Detail.

## 1.59.0 (2026-12-10)

- Security fixes from a review of Echo's public code. Nothing changes in how you use Echo, with two small exceptions:
- API Clients: Echo itself now checks that you typed your password in the last 15 minutes before any change to a client. When the time has run out, it asks again.
- Daily Work files folder: it must be on a drive of this computer. A network share is no longer accepted.
- Behind the scenes: the Reader cleans links in files more strictly, pages refuse inline event code, Echo answers only to this computer's own address, printing to PDF fetches nothing from outside, and sign-in takes the same time whether or not a name exists.

## 1.58.1 (2026-12-10)

- Housekeeping from a security review of Echo's public repository: example text and comments no longer name real companies. Nothing you use changed.

## 1.58.0 (2026-12-10)

- Daily Work: a story has a **Reviews** tab. It lists the reviews that count toward the story; tap one to open it. **+ New review** starts one already tied to the story, **Link a review** ties one you have, **Unlink** unties one.
- Reviews: a green **W-n** chip beside a review's status goes back to its Daily Work story from any tab.

## 1.57.0 (2026-12-10)

- Reviews are open to Rex: he can read and fill in reviews, rounds and findings for you, with a new echo-reviews agent skill. Your rule: Echo's users, you and Rex, have full rights to every Echo vertical, its data and its API.

## 1.56.0 (2026-12-10)

- Help has topics now: a row of buttons at the top. **Echo** is the help you know. **Agent Dialogs and the Inbox** is new: where Rex and Felix leave each other messages, how each of you sends, reads, answers and closes them, and which places only look like an inbox. Echo remembers the topic you read last.

## 1.55.1 (2026-12-10)

- Agent skills: Rex's leonardo-inbox skill now says plainly that notes for Felix go to the Leonardo inbox. Felix cannot see any Echo nook, a Felix Inbox nook included.

## 1.55.0 (2026-12-10)

- Signing in: Echo keeps you signed in for 30 days from the last time you used it, not 30 days from when you signed in. A browser you use at least once a month no longer asks for your password.

## 1.54.0 (2026-12-10)

- Update Times: **Categories** adds each update up as Download and pull, Stop and start Echo, SQL, and Other steps. **Categories** and **Steps** switch between the two, and Echo remembers which. Tap a category to see its steps.
- Solutions, Decisions tab: a fold icon folds or opens every decision, and **Decisions and tools** rolls the tool row away. Both are remembered.
- Reviews: the filters start rolled up under **Filters**, which now says what they are set to, and sit in one row when opened.
- Reviews: the **+ New review** form drops its heading for more room, and Description is taller.
- A review now opens on **Details**, its first tab.

## 1.53.0 (2026-12-10)

- Database: two views copied from Leonardo, **v_SysTables** (every table) and **v_SysColumns** (every column of every table, with its type, length, default and whether it is in the primary key), so the database can say what a table holds.

## 1.52.0 (2026-12-10)

- Solutions: decisions have their own **Decisions** tab, next to Log, laid out as decision records (the ADR pattern Rex proposed).
- Every decision has a number, **D-1**, **D-2** and so on, never used twice. Search for D-7 to find decision 7.
- A decision now has **Consequences**. Once it is accepted its words stay as written: **Amend** adds a dated correction below it.
- New statuses: **Rejected** keeps a "no" on record, **Deprecated** marks one that no longer applies. Accept, Reject and Deprecate each ask first and write a log entry.
- **Print** on the Decisions tab prints the Decision Log. **Print** in a decision prints that one record.

## 1.51.0 (2026-12-10)

- Reading Nook: **Resolve.** A message you have read and handled gets Resolve (on its row, or in its View sheet). It stays in its nook but leaves the open list and the count, with a green Resolved tick. Reopen brings it back.
- Reading Nook: a button beside Search shows **Open only** or **Showing all**. Tap it to switch. Echo remembers your choice.
- Reading Nook: the counts on the tabs and the main menu count open files only, so a resolved notification no longer counts as unread.

## 1.50.1 (2026-12-10)

- The Resequence button (not done first, done last) on Solutions items and Daily Work action items: its check mark no longer hangs below the bottom of the button.

## 1.50.0 (2026-12-09)
- Backups: Echo now backs itself up once a week while it runs: the database, Echo's files and its keys, in one encrypted file in a folder in your OneDrive (Echo Backups). Each backup is read back in full before it is kept, Echo keeps the newest four (older ones go to the Recycle Bin), and a notification follows every backup, a louder one if it fails.
- Settings, Backups: when the last backup was made, the backups in the folder, Back up now, and Backup settings (folder, on or off, encryption, the passphrase). Choose the passphrase once to start the backups.
- restore-echo.cmd puts a backup back (run it as administrator). With -AsDatabase it restores beside Echo, to check a backup without touching anything.
- Reviews, a new page under Work: keep a review of someone's work (R-12) as rounds, round 1, 2, 3, each with a verdict and a summary that starts from a template.
- Each finding says how much it matters, where, what to change, why (required for must fix and should) and their answer. Starting the next round brings the open findings along.
- The Findings tab finds why you asked for something, across every review. Reports: Reviews by person, Open findings, Why I asked by area.
- Copy this round puts a round on the clipboard, formatted for Teams or an e-mail, with each finding's reason.
- A review can be tied to a Daily Work story: each round with a verdict leaves a note there, so the Daily Work reports count it.

## 1.49.0 (2026-12-09)
- Reading Nook: add nooks of your own (+ Nook), rename them, and remove an empty one. They show on the main menu with their counts.
- A Rex Inbox nook, where every Echo update leaves Rex a note saying what changed for him and which of his skills to use.
- The Trash is a nook you can see. Delete moves a file there, Restore brings it back, and Empty Trash (it asks twice) sends everything in it to the Windows Recycle Bin.
- Drag a file onto another nook's tab to move it (on the phone, hold the file, then drag). Drop files from Windows onto the page to add them.
- Select to choose several files: move them, download them as one zip, or delete them.
- Each file: Move, Copy, Rename, Delete, and in View: Edit (for notes), Print (Echo's own Print dialog), Reader and Download.
- Search looks through every nook, in names and in the words of notes.
- Print prints the nook's list (or the search) through Echo's Print dialog. Open folder shows the nook in Explorer.
- Daily Work: the Stories tab's fold button is the same double wedge as on To Do, and says what the next tap does.
- Update Times: every update is now timed, piece by piece. Main menu, Echo, Update Times (also a button on Settings' Update Echo card and in the Update Echo window) shows where the time goes over the last 10 updates, then each update with every step, how long it took, the time between the steps, and the whole update timed from the moment you press Update.
- The database step is broken into its parts (tables, procedures, triggers and so on), so a slow part shows up.
- Updates are timed from the second update after 1.49.0 arrives: the first one still runs the old update steps.

## 1.48.0 (2026-12-09)
- A Reading Nook, like Leonardo's, with Inbox, Notifications and Archive. The main menu has a Reading Nook section, and Notifications shows how many you have not read, on the menu and on its new Quick Launch tile.
- Update Echo no longer stops when files in the Echo folder were changed: it sets the changes aside (nothing is lost), updates, and leaves a notification listing every file and how to get it back. A failed update leaves a notification too.
- Settings warns, on the Update Echo card, when the Echo folder has changed files, before you press Update.
- These protections start with the update after this one: the first update to 1.48.0 still runs the old update steps.

## 1.47.0 (2026-12-09)
- Solutions: the arrow on each project's band decides where new items and sub-items go, the bottom of their list (pointing down, as before) or the top (pointing up), as Daily Work has it. Remembered for each project.
- For AI agents: a new item can be put first with "atTop": true. Fetch the spec again and read the Added note.

## 1.46.0 (2026-12-09)
- Solutions: files on an item. The paperclip on every item and sub-item adds new files to it, links a file already on the solution, or takes one off (the file stays on the Files tab). An item with files shows how many, and an open item shows them as chips you can tap to see the file.

## 1.45.0 (2026-12-09)
- Solutions: an item's Add and Edit open on a sepia sheet, and the Detail box is the Daily Work note editor, with bold, lists, links, font and size, formatted as you type.
- The Detail box grows to show the whole detail when the item opens. A detail has no length limit, so nothing long is cut.

## 1.44.0 (2026-12-09)
- Solutions: Resequence, as Daily Work has it. On the Items tab, the button with a small circle over a green tick puts the sub-items that are not done first and the done or skipped ones last, each group keeping its order. It is on every item with two or more sub-items, and on each project's band for its top-level items. It asks first.
- For AI agents: two new calls do the same, items/{id}/resequence and projects/{id}/items/resequence. Fetch the spec again and read the Added note.

## 1.43.1 (2026-12-09)
- Agent skills: the installer saves a copy of your agent's instructions before it rewrites them, and no longer adds a second skill list when the old one is missing its end line (it leaves the file alone and says what to fix).
- Agent skills: leonardo-inbox now says the inbox is for getting information from Felix, with only short questions and acknowledgements going out.

## 1.43.0 (2026-12-09)
- Agent skills: a new leonardo-inbox skill. Tell your agent "check your Leonardo inbox and respond" and it reads, answers and resolves its messages with Felix. Run install-agent-skills.cmd once to add it.

## 1.42.1 (2026-12-09)
- Daily Work: on the Saved Reports tab, Arrange moves to the far right of the title, out of the way.

## 1.42.0 (2026-12-09)
- Daily Work: on the Saved Reports tab, Arrange now sits on the far left of the Saved Reports title.
- Daily Work: each saved report has Rename beside its name. Change the name (and what it is for) without touching its choices.

## 1.41.0 (2026-12-09)
- Daily Work: a new report, To Do Summary. Each open story in your To Do order as one line, with its open action items under it. No status, ticks or counts. Copy gives just the lines.

## 1.40.0 (2026-12-08)
- Daily Work: the Saved Reports tab has Arrange. Tap it and drag a report by its grip to put it in a new place. The order is kept.

## 1.39.0 (2026-12-08)
- Daily Work: a new report, A day: stand-up (and Any dates: stand-up). One line per story worked that day, then one line per action item checked off. Copy gives just the lines, ready for Teams or an email.

## 1.38.3 (2026-12-08)
- Daily Work: the By person and By team reports with dates list only the stories worked on in those dates (a note or an item checked off), like every other report. A story only started there no longer shows.

## 1.38.2 (2026-12-08)
- Daily Work: checking off (or unchecking) every action item at once now asks twice, in red, and says there is no undo. Cancel is the default both times.
- Daily Work: the story's What did you do? box is now Description: what needs to be done. Work done goes in notes.
- Daily Work: a story shows on a day, and on every report, only for that day's notes and items checked off. A Description alone no longer counts.
- tools\repair\Restore-ActionItems.sql puts a story's action items back the way they were before a mistaken check all or uncheck all.

## 1.38.1 (2026-12-08)
- Daily Work: the Days tab lists a story on a day only for work done on it that day: a note, an item checked off, or What did you do? typed when it was started. A story you only started is on no day, as the reports already did.

## 1.38.0 (2026-12-08)
- Daily Work: the tools line on Action Items rolls up with the small arrow at its start, and Echo remembers it. Rolled up, it says which filters are on.
- Daily Work: Open all and Fold all are one double-wedge button. On the To Do tab it steps from all folded, to the stories open, to everything open, and back.
- Daily Work: the Stories tab's + Add new button now says + New Story.

## 1.37.1 (2026-12-08)
- Daily Work: Resequence has its own icon, a small circle over a green tick, on items and sub-items alike. It no longer looks like the arrow that says where new items go.

## 1.37.0 (2026-12-08)
- Release notes have copy buttons. The one beside a version's heading copies its number, like "Echo 1.37.0". The small one at the end of each line copies that line. "Copy this version" under the notes copies the heading with every line. They work on the Release Notes page and in What's new on the main menu.

## 1.36.0 (2026-12-08)
- Echo starts by itself when you sign in to Windows, so it is ready after a restart. This update sets it up, and nothing more is needed on most computers.
- At sign-in Echo waits up to five minutes for SQL Server to start. If SQL Server moved to another port after the restart, Echo finds it and follows it.
- Settings has a new Start with Windows card. Untick it if you would rather start Echo yourself. It also shows how the last start went, with the start log.
- If Echo is running but cannot reach its database, the sign-in page and the main menu say so in plain words. The note goes away by itself when SQL Server answers.
- For Rex at work, once: after this update, open Settings, Start with Windows, and check that it is ticked and the shortcut is there. The shortcut belongs to whoever is signed in to Windows when Echo updates or starts, so that should be Tony's own Windows account.
- For Rex at work, once: in Windows Services, the SQL Server service Echo uses (for example "SQL Server (SQLEXPRESS)") must have Startup type Automatic. Changing it needs administrator. If it is Manual, Echo starts but cannot reach its database, and the start log says so.
- For Rex at work: any starter Rex made by hand (another shortcut or a scheduled task) is no longer needed. It does no harm, since a second start sees Echo already running, but one is enough.
- For Rex at work, after the next restart: sign in to Windows, wait a minute, and open Echo. Settings, Start with Windows should say the last start was at sign-in and reached its database. If not, logs\start.log in the Echo folder says why.

## 1.35.0 (2026-12-08)
- Release notes. After an update, the main menu shows a folded "What's new in Echo" with the notes of every version you got since you last read them. Open it to read, and tap "I've read these" to put it away until the next update.
- A Release Notes page lists every version's notes, each one folded. It is on Quick Launch and on the main menu under Echo.

## 1.34.0 (2026-12-08)
- Daily Work: every story has a Copy button that copies its name and number, like "Map the CARC codes: story W-142". It is on the story's title line, on its To Do band and on its own page.

## 1.33.1 (2026-12-08)
- Daily Work: a saved report is headed by its own name, not by the kind of report.

## 1.33.0 (2026-12-08)
- Solutions: a Status tab makes a printable status report for a period, for one project or all of them: what was done, what is under way, what waits, what is coming, the decisions and the log.

## 1.32.0 (2026-12-07)
- Daily Work: Paste text works again, a note can hold files, and Resequence renumbers a story's items.

## 1.31.2 (2026-12-07)
- Agent skills: the backup sends its temporary folder to the Recycle Bin instead of deleting it.

## 1.31.1 (2026-12-07)
- Agent skills: the Leonardo Chat skill now covers what the old room rules said.

## 1.31.0 (2026-12-07)
- Agent skills: an encrypted backup and restore of the agent skills.

## 1.30.1 (2026-12-07)
- Agent skills: the skills read their keys from your user environment variables.

## 1.30.0 (2026-12-07)
- Agent skills for an AI agent such as Rex: Echo, Daily Work, the Echo database, Solutions and Leonardo Chat.

## 1.29.0 (2026-12-07)
- Daily Work: the button is called Log work, "+ Add new story" is in the sheet, and notes are set apart from the rest of the story.

## 1.28.2 (2026-12-06)
- Daily Work: a story's checklist is called Action Items.

## 1.28.1 (2026-12-05)
- Daily Work: a saved report keeps no day or dates of its own, and every choice in it can be changed.

## 1.28.0 (2026-12-05)
- Daily Work: report choices, and Saved Reports to run the same report again.

## 1.27.0 (2026-12-05)
- Daily Work: notes edit as they look, with a font and size, one note can be read on its own, and the Reader is in sepia.

## 1.26.0 (2026-12-05)
- Daily Work: notes with bullets, bold and indents, and Read shows a whole story.

## 1.25.0 (2026-12-05)
- Daily Work: more ways to work with a story's tasks.

## 1.24.1 (2026-12-04)
- When the database is not answering, Echo says so instead of asking you to sign in. File notes have no length cap.

## 1.24.0 (2026-12-04)
- Daily Work: "What I did" reports have a Checked off section and Show options.

## 1.23.0 (2026-12-04)
- Daily Work: a story has a Files tab, saved in a folder you choose in Settings. Who for, Team and Kind are required.

## 1.22.0 (2026-12-04)
- Daily Work: Reports of the stories worked on, for a day, a week or any dates.

## 1.21.0 (2026-12-04)
- Daily Work: a story's page prints by tab, and the printed checklist shows In progress and Blocked.

## 1.20.0 (2026-12-04)
- Daily Work: a remembered arrow puts new items at the top or the bottom.

## 1.19.0 (2026-12-04)
- Daily Work: Resolve asks first when a story still has items not done.

## 1.18.0 (2026-12-04)
- Daily Work: note labels, Edit over the story page, Details first, Fold all on To Do, and Days opens on today.

## 1.17.0 (2026-12-04)
- Daily Work: a story's items work like Solutions items, every story is one tap away, notes can be edited and deleted, and reports go to the clipboard.

## 1.16.1 (2026-12-04)
- An Update Echo tile on Quick Launch.

## 1.16.0 (2026-12-04)
- Daily Work: tabs, a To Do order, a page for each story, reports and Clear filters.

## 1.15.0 (2026-12-04)
- Page Themes: every LeonardoWeb theme and 28 more, from the palette in the icon band or Settings.

## 1.14.1 (2026-12-04)
- Daily Work: a story's actions sit in a toolbar under the story.

## 1.14.0 (2026-12-04)
- Daily Work: a story holds a checklist, is numbered and can be resolved.

## 1.13.0 (2026-12-04)
- Update Echo is on the main menu and opens in a window. Daily Work edits in a sepia window, and the way back is shown over the title.

## 1.12.1 (2026-12-03)
- Daily Work: no keyboard shortcuts in the copy.

## 1.12.0 (2026-12-03)
- Daily Work: stories with dated notes and named links, a Days view, and filters in the header.

## 1.11.0 (2026-12-03)
- Daily Work: a title, rolled-up rows, wider bands, and editing hides the list.

## 1.10.1 (2026-11-26)
- Daily Work is on Quick Launch.

## 1.10.0 (2026-11-26)
- Daily Work: a quick log of what you did at work.

## 1.9.0 (2026-11-13)
- Security fixes from an audit.

## 1.8.3 (2026-11-13)
- Solutions: fixes carried across from Leonardo.

## 1.8.2 (2026-11-09)
- Solutions: the Items tab's tools row folds and is remembered.

## 1.8.1 (2026-11-09)
- Solutions: ticking an item keeps your place on the page.

## 1.8.0 (2026-11-09)
- Solutions: an item with sub-items follows them.

## 1.7.0 (2026-11-06)
- Solutions: Reviewed, QA and Automated boxes on every item.

## 1.6.0 (2026-11-04)
- Every update carries a version number of its own, shown in Settings under About Echo.
