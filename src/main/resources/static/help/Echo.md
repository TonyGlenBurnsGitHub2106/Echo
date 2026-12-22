# Echo

Echo is a small app of its own that echoes parts of Leonardo. It has its own sign-in, its own
database and its own address, so it can run on a computer that has no Leonardo on it, such as your
work machine. The first part it echoes is **Solutions**: every feature of Leonardo's Solutions, with
the same screens, buttons and behavior, minus the record links that only make sense inside Leonardo.
It also has **Daily Work**, a quick log of what you did at work (11/26/2026).
It looks and works like LeonardoWeb: the same icon band, Quick Launch, menu and Print menu. (An
Email Client was added on 10/26/2026 and taken out on 10/28/2026: the company's security policy does
not allow a program like Echo to read work mail.)

The help is in two parts; tap a heading to open it.

<details>
<summary><strong>Setting up and installing Echo</strong></summary>

### Running Echo

On the computer Echo is installed on, these files in the Echo folder do the work. **Every one of
them must be run as administrator** (right-click -> Run as administrator, or from a Command Prompt
opened as administrator). Each checks that first, before it does anything: without administrator
rights it says so, changes nothing and waits for a key (since 11/04/2026). The one exception is the
start at sign-in (on unless you switch it off, see *Starting with Windows*), which Windows never runs as administrator, so it goes through
`scripts\start-echo-at-logon.cmd` instead of `start-echo.cmd`.

| File | What it does |
|---|---|
| `install.cmd` | Installs Echo, start to finish. **Run it as administrator** (right-click -> Run as administrator); otherwise it stops and changes nothing. Finds the running SQL Server on this computer by itself (asks which one if several are running), and, if that SQL Server's TCP/IP is off, asks before switching it on and restarting SQL Server (other programs using it are disconnected for a moment; add `-RestartSqlServer` to say yes ahead of time). If the SQL Server the last install used is stopped, it stops and says so rather than use another. At the end it asks for your sign-in password; pressing Enter with nothing typed stops the install there, keeps what is done and does not start Echo -- run it again to finish. Safe to run again: a run over an existing install says so in yellow at the start, keeps your settings and sign-in, and so asks for no password. Each run is written to `logs\install-<date>.log`. |
| `start-echo.cmd` | Starts Echo in the background. |
| `stop-echo.cmd` | Stops it. |
| `update-echo.cmd` | Gets the newest Echo, backs up the database, updates it and restarts -- the same as **Settings -> Update Echo**. Nothing is compiled: it downloads the finished program. If the new Echo does not start, the one you had is put back. |
| `backup-echo.cmd` | Backs up the Echo database to a dated file. |
| `lock-config.cmd` | Locks the config folder (Echo's keys) to you, Windows and administrators. Run it once as administrator when Echo's notification asks (see **Backups** below). |
| `restore-echo.cmd` | Puts one of Echo's own weekly backups back (see **Backups** below): the database, Echo's files and the login key. Run it as administrator. Add `-AsDatabase <new name>` to restore beside Echo instead, to look or to test, touching nothing that runs. |
| `uninstall-echo.cmd` | Takes Echo off the computer again: backs up the database, removes it and Echo's SQL login (kept if another Echo database on that SQL Server still uses it), and moves Echo's settings, logs and files to the Recycle Bin. Run it as administrator. It asks twice before it changes anything: type YES, then type the database name (it tells you how many solutions go with it). Run `install.cmd` to put it back. |
| `set-password.cmd` | Sets a new password (or creates another sign-in). Also how a forgotten password is reset. A password too short or typed differently twice is asked for again; Enter with nothing typed cancels. |
| `export-solution.cmd` / `import-solution.cmd` | Copy a solution from Leonardo (or another Echo) into this Echo -- see below. |

---

### Bringing a solution over from Leonardo

A solution you already keep in Leonardo can be copied into Echo whole -- every project and item,
the log with its numbers, dates and authors, every note with all its versions and steps, the
terms, the testing and QA checklists with their ticks, both Configuration tabs, the file filing,
the conversations, the files themselves and the Web tab's web addresses. Two steps:

1. **At home**, in the Echo folder, write the solution to one file (`-Alias` is the solution's short
   name, or use `-SolutionId`):

   ```
   export-solution.cmd -SqlServer MYPC\SQLEXPRESS -Database Leonardo -Alias claims -OutFile C:\temp\claims.echo.json
   ```

2. **At work**, carry that file over and load it:

   ```
   import-solution.cmd -InFile C:\temp\claims.echo.json
   ```

The import keeps every id, so it refuses -- and changes nothing -- if this Echo already has that
solution (or anything else with the same ids). Who the solution is shared with is not copied: give
the agent its own key in this Echo and share it again. Logins on the Web tab are not copied either;
add them again in Echo if you need them there.

Copied a solution before Echo had a Web tab (before 10/26/2026)? Export it again at home, then at work
add just its web addresses -- nothing else is touched, and one already there is left alone:

```
import-solution.cmd -InFile C:\temp\claims.echo.json -WebAddressesOnly
``` The file holds the whole solution, so keep
it private and remove it yourself once it is in. The same two commands also move a solution from
one Echo to another (`-Database Echo` on the export).

### Technical details

> Everything below is for developers and for troubleshooting. If you just wanted to know what Echo
> does, you are done.

**What it is.** Java 21 / Spring Boot 4 (package `com.echo`), its own git repository
(`TonyGlenBurnsGitHub2106/Echo`, at home `C:\Tony\Dev\java\Echo`), its own SQL Server database
`Echo`, port **8770**, bound to 127.0.0.1 unless `echo.bind` says otherwise. Story 5653.

**Echoed, not shared.** Echo depends on nothing of Leonardo's at run time. The Solutions classes,
static pages and stored procedures were COPIED from LeonardoWeb and the Leonardo database with their
names unchanged, so a later change on either side can be carried across by comparing files of the
same name. Shared front-end files (auth.js, picasso-utils.js, quick-launch.js, the Picasso controls)
are LeonardoWeb's own, with small marked edits (passwords only, Echo's print destinations,
Quick Launch as the only pin destination, Arrange on Manage Quick Launch).

**Sign-in.** `AppUser` (PBKDF2-SHA256 hashes; the `_LOG` copy never holds the hash). The same
two-token shape as LeonardoWeb so its auth.js works unchanged: `POST /api/auth/login` answers an
access token (15 minutes) and sets the `echo_refresh` httpOnly cookie (30 days);
`POST /api/auth/refresh` mints a new access token. `SessionGeneration` is stamped into the refresh
token; a password change or Sign out everywhere bumps it. `POST /api/auth/verify-password` is the
step-up before API Clients (wrong password = 400, never 401, so auth.js does not take it as a lapsed
session). Scripts use the service key, header `X-Echo-Key`.

**The agent door.** `X-Echo-Client` + `X-Echo-Client-Key` (keys start `echo_`), allowlist
`/api/solutions/`, the same three fences as LeonardoWeb (`ApiClientAuthFilter` first in the chain,
`ApiClientPathFence` deny by default, `SolutionAccess`). The contract is
`GET /api/solutions/spec`, with this Echo's own address (`echo.public.url`) in place of
`{{BASE_URL}}`. An agent is refused (403) on every path outside `/api/solutions/**`.

**Database.** `db\tables.sql` (99 tables with their `_LOG` mirrors, scripted out of Leonardo with
SMO), `db\tables-app.sql`, `db\functions`, `db\views`, `db\procs`, `db\triggers` (one file each),
`db\seed.sql` (lookups with Leonardo's ids). Every script is idempotent;
`scripts\Install-EchoDatabase.ps1` runs them in that order. The Leonardo-only columns
`SolutionFile.LeonardoFileID` is kept (always NULL) so every table matches Leonardo's one for one.
Edited from Leonardo's copies: `stp_Solution_Delete` (no record links; unlinks the Web tab),
`stp_SolutionFile_Save` (storage code `local`), `stp_FileCategory_List` / `_Delete` (count and clear
`SolutionFileFiling`), the Quick Launch procs (`QuickLaunch`, not `LWQuickLaunch`).

**The Web tab and the Reader (10/26/2026).** A solution is an entity in Echo too: `stp_Solution_Save`
calls `stp_Entity_Create` (type 222) exactly as Leonardo's does, and an update gives older solutions
theirs. Echoed from Leonardo with their names: `tblEntity`, `tblEntityType` (four types: 7, 55, 204,
222), `tblWebAddress`, `tblWebAddressType`, `tblEntityWebAddressXRef`, `WebSiteType` /
`WebSiteTypeStyle` (the general types, Leonardo's ids), `EntityWebAddressFlag` / `Sequence`,
`LoginSetup`, `EntityLoginSetupXRef` (plus an Echo-only `_LOG`), `LoginSecret`, `LookupRegistry` /
`Reference`, and `ReaderHighlight` / `ReaderMarkNote` / `ReaderPosition`, each with its `_LOG`; their
procedures; the Java (`EntityWebAddress*`, `WebType*`, `EntityLogin*`, `LoginVault`, `Lookup*`,
`Reader*`); the pages (`contacts\entity-detail.js`, `entity-web/logins/phones`, `reader\`,
`picasso-tts.js`). Echo's own pieces: `GET /api/entity-browse?type=222` (`EntityBrowseController`,
`stp_Solution_GetEntity`) answers a solution's EntityID to the Web tab; `EntityRecordErrors` gives the
copied controllers Leonardo's error answers; `contacts\entity-detail-echo.js` switches off Pin / Needs
attention; `reader\reader-echo.css` hides the four Library actions; logins' Owning User is an Echo
sign-in (`AppUser`); `LoginVault` reads `echo.login.vault.key`. All of it is house-only: an agent's key
is fenced to `/api/solutions/`, and `/api/entities/` and `/api/web-addresses/` (where the logins live)
are on the fence's never-list.

**Login passwords (11/13/2026, Story 5765).** `Initialize-EchoLoginVault` (`scripts\EchoCommon.ps1`,
run by install.cmd and by every start) makes the 32-byte vault key once, writes it to
`config\application-local.properties` and keeps a copy protected by Windows (DPAPI, this computer) in
`config\login-vault.key.dat`, so settings written again with `-Reconfigure` get the same key back.
`EntityLoginService` stores every new or edited login encrypted (Leonardo's "LV1" cipher), and
`LoginVaultSweep` encrypts any plain login when Echo starts. Unlike Leonardo, Echo's
`trg_Update_LoginSetup` logs an encrypted login's password as `(encrypted)`, never as plain text.
Back up `config\` with the database: without that key the encrypted passwords cannot be opened.

**Signed updates (11/13/2026, Story 5765).** `tools\Publish-EchoRelease.ps1` signs each release's tag,
version, commit and sha256 (RSA 3072, SHA-256) with a private key that lives only in the publishing
Windows user's profile (`%USERPROFILE%\.echo-signing\`, DPAPI, made once by
`tools\New-EchoReleaseKey.ps1`). An installed Echo checks every release against its own copy of the
public key, `config\release-public-key.xml`, pinned once from `scripts\release-public-key.xml` (at install,
or the first start or update that finds none). `update-echo.cmd` then refuses an unsigned or wrongly
signed release, or one whose version is not higher than the running jar's (unless `-Force`), and moves
the git clone only to the signed release's commit, so the scripts it runs came with that release.
`-TrustNewKey` takes GitHub's key instead, for a real key change. `-Build` keeps the old unsigned pull.

**Update times (12/09/2026, Leonardo Story 7045).** `Update-Echo.ps1` keeps a list of steps in memory
(`Start-UpdateStep` / `Stop-UpdateStep`); `Install-EchoDatabase.ps1 -Timings` adds one per part of the database
step. The whole is the wall clock from the Update button's `started` in `logs\update-state.json` (written by
`EchoUpdater`, to the millisecond) or the PowerShell process start, to the end. In `finally`,
`Save-EchoUpdateRun` (EchoCommon.ps1) writes the run and every step in ONE call, `stp_UpdateRun_Save` (steps as
XML), and never throws. Tables `UpdateRun` / `UpdateRunStep` (+ `_LOG`, triggers). The page reads
`GET /api/system/update/runs` (`stp_UpdateRun_List`, `stp_UpdateRunStep_ListForPage`,
`stp_UpdateRun_StepAverages`), fenced from agents like all of `/api/system/`.

**Files.** `echo.files.path` (default `EchoFiles` beside the jar), `EchoFiles\<solutionId>\<random>-<name>`,
StorageCode `local`; a removed file moves to `EchoFiles\trash`. Downloads are always attachments; a web
page is drawn in a sandboxed frame, as in LeonardoWeb.

**Configuration.** `config\application-local.properties` (git-ignored, written by the installer):
`spring.datasource.*`, `echo.jwt.secret`, `echo.service.key`, `echo.port`, `echo.bind`,
optionally `echo.files.path`, `echo.public.url`, `echo.session.inactivity-minutes`.
`config\echo-install.json` records the Java, SQL Server and port the scripts use. Logs:
`logs\echo.log`.

**Which SQL Server.** Without `-SqlServer` the installer (and `Install-EchoDatabase.ps1`,
`Set-EchoPassword.ps1`) uses the one `config\echo-install.json` recorded, else reads the instances
installed on this computer from the registry (`Instance Names\SQL`), tries each RUNNING one, uses
the only one that answers or asks which when several do; a stopped instance is never chosen or
started; when the recorded instance is stopped or does not answer, the installer stops rather than
fall back to another (the kept settings point at the recorded one). The installer and uninstaller
run as administrator (`Assert-EchoAdmin`): a chosen local instance with TCP/IP off, after a Y/N
question (or `-RestartSqlServer`), gets `SuperSocketNetLib\Tcp\Enabled = 1` and a restart of its service
(`Enable-EchoSqlTcp`), since Java connects only over TCP/IP; the services that depend on it (SQL
Server Agent) are started again. The first install at home failed on the old `localhost` default.
`-Password` (a SecureString) on `scripts\Install-Echo.ps1` / `scripts\Set-EchoPassword.ps1`, called
from PowerShell, is for scripted installs (a .cmd cannot pass one). Run elevated, the installer starts Echo through
`explorer.exe` so Echo itself runs as the signed-in person, not as administrator, and a plain
`stop-echo.cmd` can stop it; a re-run stops a running Echo before it rebuilds. Neither the
installer nor the uninstaller will touch Leonardo, Hearth or a system database
(`Assert-EchoDatabaseName`) -- Echo's procedures carry Leonardo's names. The installer marks a database it creates
with the extended property `EchoDatabase` before any table goes in, and both scripts accept only an
empty database or one with that mark or Echo's `AppUser` (`Test-EchoIsEchoDatabase`) -- so a first
install that failed halfway can be finished or uninstalled. The uninstaller checks before it stops
or asks anything, and drops a login only when no other database on the server maps a user to it.
A run given `-AdminSqlPassword` writes no install log (the log's header records the command line).

**SQL Server connection.** The installer turns a named instance into its TCP port (so SQL Browser
need not run) and turns encryption on for SQL Server 2016 and newer only (older ones cannot do the
TLS Java 21 requires). `-Auth SqlLogin` (default) makes the login `echo_app` (db_datareader,
db_datawriter, EXECUTE); `-Auth Windows` uses `integratedSecurity=true` and downloads
`lib\mssql-jdbc_auth-<version>.x64.dll`, passed to Java as `java.library.path`; since Echo runs
without administrator rights, the desktop account gets its own login and database user with the same
rights (recorded as `windowsLogin` in `echo-install.json` when the install made it, so uninstall removes it).

**Copying a solution.** `scripts\EchoSolutionTables.ps1` lists, table by table and parents first,
which rows make up one solution (and the shared lookups it uses). `Export-Solution.ps1` writes
those rows plus each file's bytes (base64) to one JSON file (`format: echo-solution/1`);
`Import-Solution.ps1` checks every id first, then writes everything in ONE transaction with
`SqlBulkCopy` (KeepIdentity, CheckConstraints, FireTriggers -- so the `_LOG` rows are made) and
reseeds each identity. A lookup row that exists with the same id must carry the same code or name.
`Conversation.Linked*` and `SolutionFile.LeonardoFileID` arrive NULL; files arrive as StorageCode
`local`. The solution gets a new EntityID here, and its web addresses (exported by value: name,
address, both types by name, notes, Important, order) are made again with Echo's procedures in the
same transaction -- an address Echo already has is linked, not duplicated. A failed import moves the
files it had written to `EchoFiles\trash`.

**Daily Work (11/26/2026, Story 6852; Title 12/03/2026, Story 6933: `DailyWorkEntry.Title`, NVARCHAR(200), nullable, and a title or WorkDone is required).** Echo's own tables (in `db\tables-app.sql`, each with its
`_LOG` mirror and three triggers): `Team`, `Contact` (with the `TeamID` it learns), `DailyWorkKind`,
`DailyWorkEntry`, `DailyWorkEntryContact`, `DailyWorkEntryLink`. Leonardo's 2008 `DailyWork` tables
are a different shape, so these are named apart and the drift tool never pairs them. The view
`vw_DailyWorkEntry` folds contacts and links into one column each. Procedures: `stp_Team_List` /
`_Save`, `stp_Contact_List` / `_Save`, `stp_DailyWorkKind_List` / `_Save` (find or create by name),
Story 6947: `DailyWorkEntry.TodoRank` (the To Do order; `stp_DailyWorkEntry_ArrangeTodo`, `PUT /api/daily-work/entries/todo-order`,
`GET /api/daily-work/entries?sort=todo`); page tabs; `daily-work/story.html` + `story.js` / `story.css` (a story's own page);
`daily-work-todo.js`, `daily-work-reports.js` (every report is built in the page from the API).
Story 6949: `DailyWorkItem` gains `ItemDetail`, `Priority` (1-5, default 3), `AssigneeContactID`, `ReviewedCode` / `QaCode`
(pass / fail) and `AutomatedCode` (done / wontdo); `StatusCode` adds inprogress and blocked. Procs `stp_DailyWorkItem_Get`,
`_SetCheck`, `stp_DailyWorkNote_Save` / `_Delete`; `_SetStatus` takes `@prmWithSubItems`. API: `GET /api/daily-work/items/{itemId}`,
`PUT /api/daily-work/items/{itemId}/check`, `PUT|DELETE /api/daily-work/notes/{noteId}`. `DailyWorkNote.NoteLabel` (NVARCHAR(200),
NULL = the page shows the first line), through `stp_DailyWorkNote_Add` / `_Save` (`@prmNoteLabel`), `_List` / `_Search`, and the story
form's notes (`l="..."` in `@prmNoteItems`; a note sent with no `l` keeps its label). The story page's Edit draws
`daily-work.html?edit=N&back=story&embed=1` in a frame over the page (the add arrow: `stp_DailyWorkItem_Save @prmAtTop`,
`atTop` on `POST .../items`, view-state `echo.dw.items.addTop.<story>`) (only the form shows; it posts saved / cancelled / deleted back). Pages: `daily-work-items.js` / `.css` (the items
view, Solutions' design on Daily Work's tables, no shared schema), `daily-work-notes.js` (a note's Edit / Delete); `picasso-utils.js`
gains the Print menu's Clipboard. The To Do tab no longer uses `daily-work-todo.js`.
Story 7002, files on a note: table `DailyWorkNoteFile` (+ `_LOG`, triggers; ON DELETE CASCADE from the note and the file),
procs `stp_DailyWorkNoteFile_Link` (same story only, files a Staging file under "Notes") / `_Unlink` / `_ListForEntry`,
API `GET /api/daily-work/entries/{id}/note-files`, `POST` / `DELETE /api/daily-work/notes/{noteId}/files/{fileId}`.
Story 7001: `picasso-capture.js` / `.css` copied from LeonardoWeb (Echo had never had them).
Story 6949, a story's Files tab (Solutions' Files tab duplicated, never its schema). Tables:
`DailyWorkFile` (`StoredFolder` + `StoredFileName`: every file records the folder its bytes went to),
`DailyWorkFileVersion`, `DailyWorkFileFiling` (category or Staging, `IsImportant`, `DocumentDate`), `DailyWorkFileCategory`
(Daily Work's own list) and `DailyWorkSetting` (key `FilesFolder`), each with its `_LOG` mirror and triggers. The view is
`vw_DailyWorkFileFiled`. Procs: `stp_DailyWorkFile_Save` / `_Get` / `_ListForEntry` / `_Delete` / `_NewVersion` /
`_ListFiled` / `_CountsFiled`, `stp_DailyWorkFileVersion_ListForFile` / `_ListForEntry` / `_Get`,
`stp_DailyWorkFileFiling_Set` / `_SetImportant` / `_FileMany`, `stp_DailyWorkFileCategory_List` / `_Save` /
`_FindOrCreate` / `_Delete` / `_Reorder` and `stp_DailyWorkSetting_Get` / `_Save`. `stp_DailyWorkEntry_Delete` removes a
story's file rows, and the controller first moves their bytes to `<folder>\trash`.
The API, behind the sign-in and outside an agent's paths (`DailyWorkFileController`):
- `GET|POST /api/daily-work/entries/{id}/files`, `.../files/filed`, `.../files/counts`
- `PUT .../files/{fileId}/filing|important`, `POST .../files/file`
- `GET|PUT|DELETE /api/daily-work/files/{fileId}`, `.../content`, `POST|GET .../versions`,
  `GET /api/daily-work/files/versions/{versionId}/content`, `POST .../open-folder`
- `/api/daily-work/file-categories`
- `GET|PUT /api/daily-work/settings/files-folder`

The default folder is `echo.dailywork.files.path`, or `<echo.files.path>\DailyWork` when that is blank. Page:
`daily-work-files.js` (from `solutions/solution-files.js`, folds under `echo.dw.files.*`). Settings has the
**Daily Work files** card.
Story 6936: `DailyWorkItem` (a story's action items, called its checklist until Story 6981; `ParentItemID` nests it, `StatusCode` open / done / skipped,
`DoneNoteID` the note a tick wrote), `DailyWorkEntry.ResolvedDate` / `Resolution`, `DailyWorkNote.DailyWorkItemID`
(a note on an item); procs `stp_DailyWorkItem_List` / `_Save` / `_SetStatus` / `_Delete` / `_Arrange`, the helpers
`stp_DailyWorkItem_ApplyStatus` (one item and its Done note) and `_RollUp` (parents follow their sub-items), and
`stp_DailyWorkEntry_SetResolved`; `stp_DailyWorkEntry_Search` takes `@prmStatus` and finds a story number whatever the
dates. API: `PUT /api/daily-work/entries/{id}/resolved`, `GET /api/daily-work/items`, `POST|PUT /api/daily-work/entries/{id}/items[/{itemId}]`,
`PUT /api/daily-work/entries/{id}/items/order`, `PUT /api/daily-work/items/{itemId}/status`, `DELETE /api/daily-work/items/{itemId}`
(not agent-reachable). Page scripts `daily-work-sheet.js` (the sepia sheet) and `daily-work-checklist.js`.
`stp_DailyWorkNote_Add` (Story 6935: one note from the Note window, `POST /api/daily-work/entries/{id}/notes`;
refuses blank text, a story that is gone, and the same text on the same day), `stp_DailyWorkEntry_Save` (one transaction; refuses a blank entry, a link that is not http(s), a
missing team / kind / contact, and the same words saved twice within two minutes), `_Search` (never
returns or searches the notes), `_Get`, `_SetFollowUp`, `_Delete`. API `/api/daily-work/**`
(`DailyWorkController`), signed-in users only: an agent cannot reach it.
Story 6934 (12/03/2026): `DailyWorkNote` (one row per dated note, NVARCHAR(MAX) text, with its `_LOG`
and triggers) and `DailyWorkEntryLink.LinkName`. `seed.sql` copied each entry's old `Notes` once into its first note
(database mark `Seed_DailyWorkNotes_FromNotes`; the old column is kept as it was). The save takes the notes as a set
(`@prmNoteItems`, XML, in the same transaction) and links as "URL, TAB, name" lines. `_Search @prmActivity = 1` matches
a story's own day or a note's day and sorts by `LastActivity`. `stp_DailyWorkNote_List` (one story, full text) and
`stp_DailyWorkNote_Search` (a span and / or stories, text cut to 2000 characters) back `GET /api/daily-work/notes`.

**Execution policy.** The `.cmd` files start PowerShell with `-ExecutionPolicy Bypass`, so the
scripts run on a machine whose policy is AllSigned or Restricted. A Group Policy that forbids
Bypass would still stop them.

</details>

<details>
<summary><strong>Using Echo</strong></summary>

**Page themes (12/04/2026, Story 6946).** LeonardoWeb's `page-themes/page-themes.js` (+ `.css`) and
`theme-concepts/theme-concepts-data.js`, copied with their names; Echo's edits are marked: the `PAGES` list (Echo's
pages), the script versions, and `ThemeConcepts.add()` so `theme-concepts/theme-concepts-more.js` (Echo only, keys
`echo-*`) can add families and concepts. Each themed page loads the three scripts at the end of its `<head>`. The
choices are one PicassoViewState value, `leo.pagethemes` (no table, no API). Manage Quick Launch is in the list
but has no icon band, so its palette is not shown there.

**Release notes (12/08/2026, Story 7015).** The notes are `src/main/resources/release-notes.md`, inside the jar: one
`## <version> (<yyyy-mm-dd>)` section per version with a `- ` line per change. `ReleaseNotes.java` reads it and
`GET /api/system/release-notes` (`ReleaseNotesController`, signed in, fenced from agents with the rest of
`/api/system/`) returns `{current, previous, since, versions}`. `VersionHistory.java` keeps
`config/version-history.json`: on each start it adds the running version when it differs from the last. With no
history yet it first reads the version of the newest program in `target/previous` (the one the last update put
aside, from its manifest), so the first update that brought this already knew where it came from. The pages
(`static/release-notes/`) count as new every version after the person's PicassoViewState value
`echo.releaseNotes.read`, or, before they have read any, after `previous`, up to `current`.
`tools/Publish-EchoRelease.ps1` refuses a version with no section in the notes, and `ReleaseNotesSpec` fails when
`pom.xml`'s version has none. Copy (Story 7016): `versionHtml(v, {copy: true})` / `notesHtml(v, true)` add
`[data-rn-copy]` buttons (`rn-copy-version`, `rn-copy-line`, `rn-copy-all`), handled by one document listener in
the capture phase so a button in a card's fold head copies without folding it. Hidden in print.

**Starting with Windows (12/08/2026, Story 7012).** The choice is `autoStart` in `config/echo-install.json` (absent =
on, so every Echo installed before it turns on with its first update). `Sync-EchoStartupShortcut` (EchoCommon.ps1)
makes the Startup shortcut `Echo.lnk` agree with it: on, it is made or repointed at `scripts/start-echo-at-logon.cmd`;
off, it goes to the Recycle Bin. Install, every update and every `Start-Echo.ps1` run call it, so an update never
undoes the choice and the first update after 1.36.0 makes a shortcut that was never there (the work machine's
case). `install.cmd -NoAutoStart` records off. Settings calls `GET` / `PUT /api/system/start-with-windows`
(`StartWithWindows.java`, signed in, fenced from agents), which runs `scripts/Set-EchoAutoStart.ps1 -On|-Off`.
`start-echo-at-logon.cmd` passes `-AtLogon` to `Start-Echo.ps1`, which then waits up to 300 seconds (90 by hand)
for SQL Server: on this computer for its service to run, then for it to listen on the port in
`config/application-local.properties`. For a local named instance it first reads the port SQL Server is on now
from the registry (`SuperSocketNetLib/Tcp/IPAll`: `TcpPort`, else `TcpDynamicPorts`) and rewrites the URL's port
when it moved. A SQL Server service not set to Automatic is named in the log. Every start appends to
`logs/start.log` (trimmed to 500 lines past 1000) and writes `logs/start-state.json` (`result`: up, already,
database-down, slow, failed). Health answering 503 (Echo up, database down) is now a failure, not a success.
`static/system/database-down.js` on the main menu shows a red band while `/api/system/health` says the database
is down and asks again every 10 seconds.

### Signing in

Open Echo in a browser on the computer it runs on: [http://localhost:8770](http://localhost:8770). Type your user name
and password and tap **Sign in**. Your user name is the one `install.cmd` made -- **tony** unless it was
told otherwise -- and the password is the one you chose when the installer asked. Forgot it? Run
`set-password.cmd` to choose a new one. Echo keeps you signed in on that browser; tap the **Logout** icon
at the right of the icon band to sign out.

**How long you stay signed in** (since 12/10/2026, Story 7058): 30 days from the last time you used Echo on that
browser, so a browser you use at least once a month never asks again. You are asked again after 30 days away,
after **Logout**, after a password change, or after **Sign out everywhere**. Let the browser save the password and
it fills the form in for you (in Chrome, the key icon in the address bar).

Five wrong passwords in a row lock the account for fifteen minutes.

**When Echo cannot reach its database.** If the computer runs short of memory, SQL Server can slow to a crawl,
and Echo cannot read anything. Echo then says **Echo cannot reach its database right now** instead of asking
you to sign in. You are still signed in and nothing on the page is lost. Close a heavy program or two, wait a
minute and tap **Try again**. If it lasts, restart SQL Server, then Echo. The sign-in page says the same thing,
because no password can work until the database answers.

### The icon band and the main menu

Every page has the icon band across the top, exactly as in LeonardoWeb:

| Icon | What it does |
|---|---|
| Back / Forward | The page you came from, and back again |
| Main menu | Echo's main menu |
| Quick Launch (lightning) | Your pinned pages, from anywhere |
| Search (magnifier) | Find a page in the menu by typing part of its name |
| Pin | Pin the page you are on to Quick Launch |
| Palette | **Page themes**: dress this page (or any of Echo's pages) in a theme |
| Print | The Print menu for the page you are on |
| Logout (right) | Sign out |

The main menu has the **Quick Launch** row, a **Solutions** section, a **Work** section (Daily Work),
and an **Echo** section for housekeeping (Manage Quick Launch, API Clients, Update Echo, Release Notes, Update Times, Settings, Help). Tap a section's heading to fold or
open it; the **Fold All icon** (the double wedge) works them all at once. Echo remembers which sections you
folded, in its database, so every browser you use sees the same menu.

### Quick Launch

- **Pin a page**: open it, tap the **Pin** icon, pick an icon and a label, tap **Save**.
- **Open a pin**: tap its tile on the main menu, or tap the lightning icon on any page.
- **Put pins in order**: on the main menu, press and hold a tile and drag it. Or open
  **Echo -> Manage Quick Launch**, tap **Arrange**, drag the rows by their grips, and tap **Done**.
- **Rename, change the icon, or remove a pin**: Echo -> Manage Quick Launch -> **Edit** or **Delete**.
  A delete asks first.

### Solutions

Main menu -> Solutions -> Solutions. Everything here works as it does in LeonardoWeb, tab for tab:
Overview, Items, Log, Notes, Topics, Terms, Testing, QA, Configuration, Configuration II, Files,
Conversations, Web and Search (plus Echo's own **Status** tab, below), with Arrange, folding, the item tick, View and Edit on every record,
and the printed report. Since 11/04/2026 that includes the Overview's band for every tab, **Since you
were last here**, **Links** (tie any item, note, log entry, file, term or topic to any other, from its
View) and the **Topics** tab. Open a PDF, a picture or a text file in the **Reader** from the Files tab
(**Reader** on the file): reading view, search, contents, bookmarks, highlights with notes, the
Notebook and its Print, and Listen -- and it remembers where you stopped. See *Solutions* in Leonardo's help for the full walkthrough; it describes Echo's
Solutions too.

What is different in Echo:

- **No linked records.** Leonardo can hang a solution on a matter, a person or a vendor; Echo has
  none of those. The Web tab has no **Pin** (pins go to Leonardo's Needs attention).
- **Every login's password is kept encrypted.** A password you save on a Web tab's Logins is stored
  encrypted, with a key that lives in Echo's own settings on this computer, not in the database. So a
  copy of the database, or a backup of it, does not show your work passwords. You see and type them
  just as before. Logins saved before 11/13/2026 were encrypted the first time Echo started after that
  update.
- **Files come from this computer.** **+ Add Files** offers Upload from this device (pick as many
  files as you like), Scan, Paste text and New text note. There is no Reading Nook or Leonardo Files
  library to pick from. While files are added a spinner says which one it is on ("Uploading 2 of 6"),
  and then the page scrolls to the new files in Staging, lit up (10/29/2026).
- **Files are kept in Echo's own files folder** on the computer Echo runs on (the Files tab says so).
  Removing a file moves it to a trash folder there; nothing is erased. There is no "from the
  Reading Nook" or "from Leonardo Files".
- **The Reader has no Library actions**: no Save Excerpt, Send to Quotes, Define or Send to Reading
  Nook. Research (Wikipedia, a web search) is there.
- **No quizzes.**

#### What Echo's Solutions has that Leonardo's does not yet

Echo is getting these first (Story 5695, from 11/04/2026), so they can be tried at work before they
come to Leonardo.

**Questions and decisions.** The **Log** tab has two views on its tool row: **Journal** (the log as
before) and **Questions**. The Questions switch shows how many are open. Decisions have their own
**Decisions** tab, next to Log (since 12/10/2026, see *Decision records* below).

- **+ Question** asks one: the question, some detail, and who should answer it. A question stays
  open until a decision answers it, or you answer or drop it yourself (View, then **Drop**).
- **+ Decision** (on the Decisions tab) records one: what was decided in a line, then the context and
  problem, the options considered, the decision and its consequences. It is **Accepted** unless you
  choose **Proposed** (still to be agreed) or **Rejected** (decided against). Recording a decision also
  writes it into the journal, so the log still tells the story in order.
- **Answer** on a question's View starts a decision already linked to that question.
- **Close what a decision settles.** Link a decision to the questions it answers and the items it
  settles (from its View, **Linked**, then **Link**). Its View then lists them under **Still open**.
  Tick the ones it settles and tap **Close them**. Echo asks first, naming them. The questions become
  answered by that decision, the items become done, and one log entry says so.
- **Changed your mind?** Open the decision and tap **Replace**. That records a new decision. The old
  one stays in the register, marked **Replaced**, pointing at the new one. The Decisions tab shows
  the **Current** ones (proposed and accepted) unless you choose otherwise.
- **Make a log entry into a decision or a question.** A log entry's **Make into** button offers a
  decision, a question or a runbook step. The decisions already written in a log become the register
  this way, without retyping. The entry itself is not changed. The two are linked.
- The Overview has an **Open questions** band and a **Decisions** band, **Since you were last here**
  names questions asked and decisions made, a topic lists its decisions first, and the **Search** tab
  finds topics, questions and decisions.

**Decision records** (since 12/10/2026, Story 7054). Decisions follow the ADR pattern, short for
Architecture Decision Record, a common way to keep a decision log. Rex proposed it.

- **Numbers.** Every decision has a number in its solution, shown **D-1**, **D-2** and so on. A number
  is never used twice, even after a decision is deleted. Search for **D-7** to find decision 7.
- **The record.** A decision's View reads in order: **Context and problem**, **Options considered**,
  **Decision**, **Consequences** (what gets easier, what gets harder, the work it creates), then any
  **Amendments**.
- **Its words are kept as written.** A **Proposed** decision can be edited freely. Once it is accepted,
  rejected or deprecated, its words stay as they were. A typo or a fact learned later goes in with
  **Amend**: a dated note added below the decision, with your name. A changed mind is **Replace**.
- **Statuses.** A proposal is **Accept**ed or **Reject**ed. **Rejected** keeps a "no" on record, so
  the same idea is not argued again. An accepted decision can be **Deprecate**d when it no longer
  applies and nothing replaces it. Each of these asks first, naming the decision, and writes a log entry.
- **Show** filters the tab: Current, Proposed, Accepted, Rejected, Deprecated, Replaced, or every
  decision.
- **Fold and roll up.** The fold icon beside **+ Decision** folds every decision card, or opens them all; it shows
  what the next tap does. **Decisions and tools** at the top of the tab rolls the filters and buttons away. Echo
  remembers both.
- **Print.** On the Decisions tab, **Print** prints the Decision Log: a table of the decisions shown,
  with number, status, date, who decided, and what replaced each one. **Print** in a decision's View
  prints that one record. Both go through the Print menu, so every place it can send to works.

**Kinds of topic.** A topic on the **Topics** tab is now one of four kinds, chosen in its editor:

- **Subject**: one subject that runs across the solution, like "Charset". Every older topic is one.
- **Part**: a piece of what the solution is made of. A book's chapters and characters, a debt's
  accounts, a program's environments. Give it a **kind of part** (Chapter, Character ... typed once,
  then offered), a **status** and, if you like, a **number** (words, a balance). The Topics tab shows
  each kind of part as its own group, in your order: tap **Arrange** and drag them. Link the items,
  notes and log entries about a part to it, and its View shows everything about it in one place.
- **Assumption**: something the plan rests on, like "The 837 submit path is live". Link the items
  that rest on it. If it turns out to be false, open it and tap **Proved false**: Echo lists the open
  items resting on it, all ticked. Untick any to keep, say why it no longer holds, and tap **Save**.
  Echo asks first, then cancels the ticked items (Skipped) and writes one log entry with your reason.
  **Holds again** puts it back. The items stay as they are.
- **Tag**: a quick flag. On any record's View, the **Linked** section shows its tags as green chips
  and offers the solution's other tags (and Important, Risk, Idea, Parking lot) as dashed ones. One
  tap puts a tag on, and the x takes it off. A tag's own View lists everything carrying it.

**Show** on the Topics tab narrows the list to one kind. Each group folds, and Echo remembers it.

**What an item waits on.** An item's View has a **Waits on** section. **+ Waits on** picks another item
of the solution, and the View also lists the items waiting on this one. While something it waits on is
still open, its row on the Items tab says "waits on 1" (or 2, 3 ...). Echo refuses a wait that would go
round in a circle, so two items can never end up waiting on each other.

**Now, Waiting and Next.** The **Items** tab has two views on its tool row: **Projects** (the tree, as
before) and **Now**. Now puts every open item in one of three groups:

- **Now**: in progress, or due within a week. Overdue items come first and say so, then the soonest
  due, with your own before others'.
- **Waiting**: blocked, or waiting on an item that is still open.
- **Next**: everything else still open.

An item in Now that nobody has changed for a week says **idle** and for how long, so a quiet item is
easy to catch at the weekly look. Tap a row to see the item in its place in the tree. The Overview has a
**Now** band too, with all three counts.

**A note for next time.** **Note for next time** on the Overview's tool row lets you write yourself a
short note ("Next time, start with the charset sign-off"). The next time you open the solution it is the
first thing on the Overview, under **Where I left off**. Only you see yours, and Rex has his own. **Change
it** writes a new one, and saving it empty takes it away.

**Activity.** The Overview's **Activity** band lists the last week's changes by everyone, you included.
**Show all, with filters** opens the whole feed, newest first, which narrows by who, what kind of record,
how far back (a week, 30 days, 90 days, a year) and topic (that topic and everything linked to it). Tap a
change to open the record.

**Change many items at once.** **Select** on the Items tab's tool row puts a box on every row and opens a
bar under the tool row. Tick the items (or **All shown**), choose what to change (status, project, who has
it, due date, priority, or a topic to link them to) and what to, and say **why**. **Change them** asks first,
naming how many and what. One log entry records the change and your reason, linked to every item changed.
Moving items to another project takes their sub-items with them. An item already that way is left alone.

**Make into.** Turn one record into another kind without retyping. The source stays as it was.

- A thread message: the arrow button on the message makes it an **item**, a **note** or a **question**.
  The new record starts with who wrote the message and when.
- A log entry: **Make into** now also offers **An item** and **A note**.
- An item: **Make into a note** on its View. A note: **Make into an item** on its View.

The title is the first line unless you type one, and the whole text comes along. The two are linked (a
message cannot be linked, but the item, note or question says where it came from). Echo refuses to make
the same thing into the same kind twice while the first one is still there.

**Saved views.** **Save view** on the Items tab keeps the filters you have set (project, status, who,
Hide closed, and Projects or Now) under a name of your own. Choose it from **View** to put them all back in
one tap. Saving under the same name replaces it. **Delete view** takes it away. Only you see your views.

**File versions.** A file's View has **New version**. Choose the new file and say what changed. The file
keeps its title, links, item and filing, and its View says which version it is. **Earlier versions** lists
the ones before it, each with what changed next, and each still downloads.

**Start from a shape.** **+ Solution** asks what to **Start from**. **Blank** is as before. A shape gives
the new solution its starting frame:

- **Programming effort**: projects Design, Build, Test and Release, the parts Dev, QA and Production
  (Environments), and the tags Risk and Idea.
- **Writing effort**: projects Draft, Revise and Publish, Chapters (counting words) and Characters as
  kinds of part, and the tags Idea and Cut.
- **Life matter**: projects Gather the facts, Decide and Do it, Accounts (counting a balance) as a kind
  of part, and the tags Important and Waiting on someone.
- **The shape of another solution**: choose which one. Its projects, kinds of part, parts, tags, term
  types and term categories come across, every status back at the start. None of its items, notes, log,
  files, terms, questions or decisions do.

**Close out.** **Close out** on the Overview's tool row lists everything still open before a solution is
called done: projects not closed, items still open, open questions, decisions not yet agreed, parts not
done, assumptions still marked holding, and threads waiting for an answer. Tap one to go to it. **Mark the
solution Done** asks first, saying how much is still open. What is open stays as it is.

**Fold the Items tools away.** The Items tab's tools sit under a head row, **Items and tools**. Tap it to
fold the views, filters and buttons away and give the list the screen, and tap it again to bring them back.
Echo remembers which you chose, on every device (11/09/2026).

**Fold or open everything with one icon.** Every list in Echo that folds has the **Fold All icon**: two
small wedges, with no words. Two closed wedges mean a tap folds; two open wedges mean a tap opens; hold the
pointer on it to read what the next tap does. On the Items tab it sits at the right of the **Items and
tools** head row, so it stays in sight when the tools fold away, and it steps: the first tap opens the
projects with their items folded, the next opens every item, the next folds everything. Each project's band
has its own icon too, doing the same for that project. The Overview's icon steps the same way through the
bands and then the project cards (12/18/2026, Story 7127).

**Reviewed, QA and Automated.** **Checks** on the Items tab's tool row puts three small boxes on every
item and sub-item: **Rev** (Reviewed), **QA** and **Auto** (Automated). Tap **Checks** again to hide them.
Echo remembers which you chose. Each box is a three-way tick, saved the moment you tap it:

- **Reviewed** and **QA**: empty (not done), then a green tick (passed), then a red cross (failed), then
  empty again.
- **Automated**: empty (not done), then a green tick (automated), then a gray dash (won't do: dealt with,
  it will not be automated), then empty again.

The boxes never change the item's status. An item's **View** says which boxes are filled in ("Reviewed
passed | QA failed"), even with the boxes hidden.

**An item with sub-items follows them.** When every sub-item is checked or otherwise handled (done or
skipped), the item checks itself. When one is unchecked, the item unchecks itself (In progress). This works
at every level, so finishing the last sub-sub-item can close its parent and that parent's parent too. If
every sub-item was skipped, the item shows as skipped, and if any of them is done, it shows as done. Adding a new open sub-item to a done item reopens it,
and deleting or moving away the last open one closes it. An item with no sub-items is just itself and ticks
as before. Tapping the tick on an item that has sub-items asks whether to check or uncheck all of them, and
the item follows. (An item's row no longer has a separate double-tick button for this: it went on 12/10/2026 because it
was too easy to touch by accident. The item's own tick does the same.) You can still set its status by hand from the colored status button. It stays that way
until one of its sub-items changes. The rule covers changes made many at once and changes made by an AI
agent too.

**Resequence: not done first, done last** (since 12/09/2026, Story 7033, the same as Daily Work's). On the
Items tab, an item with two or more sub-items has a button with a small circle over a green tick. Tap it and
Echo puts the sub-items that are not done on top and the done (and skipped) ones at the bottom. Each group
keeps the order it had, and sub-items further down keep theirs. The same button on a project's band does it
for the project's top-level items, each taking its sub-items along. It asks first and says how many go each
way. No status changes. If they are already in that order, it says so and changes nothing.

**New items at the top or the bottom** (since 12/09/2026, Story 7041, the same as Daily Work's). Each
project's band has an arrow beside + Item. Pointing down (the start) means a new item or sub-item goes to
the bottom of its list. Tap it and it points up: new items and sub-items in that project go to the top of
their list instead. Echo remembers the choice for each project. It only decides where NEW items land: it
never moves the ones you have.

**An item's Detail is a note** (since 12/09/2026, Story 7036). Add or Edit an item and it opens on a sepia
sheet, with an X at the top and Save and Cancel always in sight at the bottom. The Detail box is the same
editor as a Daily Work note: bold, italic, bullet and numbered lists, indent, links, the font and size (Aa),
and `</>` for the plain text underneath. It shows the formatting as you type. The box grows to show the whole
detail when the item opens, however long it is, and nothing is ever cut: the detail has no length limit.
The list shows the first lines of a long detail. View and Edit show all of it.

**Files on an item** (since 12/09/2026, Story 7037). Every item and sub-item has a paperclip. Tap it for the
item's files: **+ Add new files** uploads files onto the solution and this item at once, **Link a file already
on this solution** puts one of the solution's files on this item (a file on another item says so and offers
**Move here**, since a file is on one item at a time), and **Take off** takes a file off the item. Taking a file
off never deletes it: it stays on the Files tab. An item with files shows a paperclip and how many beside its
title, and an open item shows its files as chips. Tap a chip to see the file without leaving the Items tab.

**How old "Where things stand" is.** Under the summary on the Overview, Echo says when it was last
written ("Written 46 days ago, 09/17/2026"). At two weeks or more it turns amber with an **Update it**
button. It counts from when the words were written, not from when the solution was last saved. A
solution copied in from Leonardo does not bring that history with it, so there it counts from the
last time the solution was saved in Leonardo.

**The Status tab: a status report you can print (12/08/2026).** Open a solution (835 work, say) and tap
**Status**, next to Overview. It shows a short report of where the work stands, the way it prints:

- **Where things stand** -- the solution's summary. **Edit summary** opens the solution to rewrite it.
- **At a glance** -- how many items were closed and added in the period, how many are in progress,
  blocked or waiting, overdue, and how many questions are open, plus how far along the whole thing is.
- **Projects** -- each project with its items, how many are closed, the percent done, how many closed in
  the period and how many are blocked.
- **Done in the period** -- every item closed in the period, newest first. A sub-item shows its parent
  ("CAS codes > Map CARC") so the line makes sense on its own.
- **In progress** -- with who has it, when it is due and when it last changed. One untouched for a week
  says "idle".
- **Blocked or waiting** -- blocked items and items waiting on another item.
- **Coming up** -- open items due in the next 14 days, and anything overdue (in red).
- **Decisions and questions** -- decisions made in the period, questions answered in the period, and the
  questions still open.
- **Work logged** -- the log entries of the period, one line each. Off unless you tick it.

The choices sit under the line at the top of the tab (tap it to open them): **Period** (This week, which
starts on Monday, Last 7, 14 or 30 days, This month, or From a date with your own From and To),
**Project** (all, or one project, whose report then names it), and a box for each section. Echo remembers
them for each solution. **Print** (the printer button in the icon band) sends the report to the Print
menu: print it, display it, copy it or download the PDF. **Copy** puts it on the clipboard, formatted,
to paste into an email or a Teams chat. **Refresh** reads everything again.

### Sharing a solution with an agent (Rex)

An outside agent -- Rex, say -- can work inside a solution you share with it, and nowhere else.

1. **Echo -> API Clients.** Echo asks for your password again first, because this page hands out keys. Since
   12/10/2026 (Story 7063) Echo itself checks that you did, within the last 15 minutes, before any change to a client.
   If the time ran out, it simply asks again and then makes the change.
2. Add a client (a short code such as `rex` and a name), then **Issue key**. The key is shown once:
   copy it straight into the agent's own secret store.
3. Open the solution -> Overview -> **Share**, and tick the client.
4. **Brief** (in the same Overview row) is the text you paste into the agent's instructions. Paste
   the key into the box and tap **Copy with key** to fold it in; the key never leaves the page.

The agent can read and change everything inside the shared solution. It cannot see any other
solution, cannot delete or share the solution, and cannot reach any other page or setting of Echo.

### Daily Work

Main menu -> Work -> Daily Work. A log of what you did at work, kept so it takes seconds, not minutes.
Each thing you log is a **story** of your own: a review, an issue, a piece of work that can run over
many days. It has a number (**W-142**), a title, the notes you add as it goes (each with its own day),
the people, its web links, and, when it needs one, a list of **action items** with sub-items. When it is
finished you **resolve** it. (Stories 6852, 6933, 6934 and 6936.)

**Action Items, not Checklist** (since 12/06/2026, Story 6981). A story's list of items was called its
**checklist** before Echo 1.28.2. It is called **Action Items** now, everywhere you see it (the story page's tab,
the Stories and Days cards, the reports, Print, Read), because Leonardo has Checklists of its own and they are
something else. Nothing else changed: the items, their sub-items and everything you remembered stay as they were.

**The tabs** (since 12/04/2026, Story 6947): **To Do**, **Stories**, **Days** and **Reports**. Only the
tab you chose is on the page; Echo remembers it.

- **To Do** is your to do list, laid out like a solution's Items tab with each story as a project: every
  open story in the order you will do it, numbered, as a band with its items and sub-items underneath (see
  *Items* below). Each band has **Open**, **Edit** and **Resolve** (solid green when every item is closed),
  a double tick that checks or unchecks every item (it asks twice, in red, since 12/08/2026, Story 7020:
  there is no undo), and **+ Item**. Tap a band's grey bar to roll it up.
  To put a story first, turn on **Put it at the top of To Do** at the top of its Edit form (or a new story's)
  and Save: it goes ahead of everything else and the rest keep their order. The switch is off each time the
  form opens (since 12/11/2026, Story 7072).
  The **double wedge** at the right of the tools line steps through the levels (since 12/08/2026, Story 7018):
  from all folded, one tap opens the stories with their items folded, the next opens everything, the next folds
  it all again. It shows what the next tap does.
  The **arrow** on each story's header (next to **+ Item**, and on its title line in the Stories and Days
  views) says where new items go: down (the start) adds them at the bottom of their list, up adds them at the
  top. It counts for items and sub-items alike, and Echo remembers it for each story (since 12/04/2026, Story 6949).
  **Arrange** puts the stories and the items in a new order: tap it (every row shrinks to one line), drag a
  story or an item by its grip, tap **Done arranging**. The order stays from day to day until you change it;
  a new story joins at the bottom.
- **Stories** and **Days** are the lists below. Their filters roll up with the caret at the front of the list's tools, the same one To Do has.
- **Reports**: see *Daily Work reports* below.

**A story's own page.** Every story opens on a page of its own: tap its **title** on the To Do, Stories or
Days tab (since 12/04/2026, Story 6949), **Open** on its title line, **Open** on its View sheet, or **Open in
its own page** on the story form. The way back is over the title (Echo > Daily Work). The page has the
story's status and **Edit**, **Follow up** and **Resolve**, then a tab for each kind of thing: **Details**
(first, and where a story opens until you pick another), **Action Items** (the story's items, laid out as on the
To Do tab), **Notes** (newest first, rolled up to their labels, **+ Add note**, the **Fold All icon**, and each note's own
Edit and Delete), **Links**, **Linked stories** (other stories tied to this one, below), **Reviews** and **Files**. **Edit** opens the story form right over the page (since 12/04/2026, Story
6949): the page stays where it was behind it, and Save or Cancel leaves you on the same tab. **Print** follows
the tab: on **Details** it prints the whole story; on **Action Items**, **Notes**, **Links** or **Files** it prints only that
tab's content, under the story's number and title (the action items with each item's status, person, priority,
due day and detail; the notes newest first with their labels; the links with their addresses; the files by
category, each with its size, dates and version).

**Linked stories** (since 12/15/2026, Echo 1.67.0). When stories belong together (one waits on another, one
follows up an older one, several are parts of the same piece of work), link them. On a story's own page, open the
**Linked stories** tab and tap **+ Link stories**. Search by a word or a number like W-142 (until you search, the
open stories show), tick one or more, and tap **Link**. Your ticks stay while you search for more. A link goes
both ways: each story you link lists this one on its own Linked stories tab too. Each linked story shows its number,
title, whether it is open or resolved and how many of its action items are done. Tap it to go to it. **Unlink**
takes the link off both stories (it asks first) and leaves both stories as they are. A deleted story drops off
the list, and comes back on it when you restore it. **Print** on that tab prints the list.

**A story's status** (since 12/15/2026, Echo 1.68.0). Every story has a status: **Open**, **In Progress**,
**Done** or **Closed**. Its button sits beside the story's number on the Stories cards, on the To Do tab and at the
top of the story's own page. Tap it to step to the next status (Open, In Progress, Done, Closed, then Open again).
The button changes at once and shows a blue ring until it is saved, 2 seconds after your last tap, so you can tap
past a status without saving it. Tapping it never folds the story. **Done** means finished but not yet checked:
the story stays on To Do. **Closed** is the same as resolved: it leaves To Do and the Open list. **Resolve** still
closes a story with a line on how it ended, and **Reopen** sets it back to Open. Stories resolved before 1.68.0
read Closed.

**Deleting and restoring a story** (since 12/15/2026, Echo 1.68.0). Deleting a story (**Edit**, then **Delete**)
no longer throws it away. It leaves your lists, and everything under it is kept: notes, action items, files, web
links and linked stories. To find it, open the Stories view and tap **Deleted** beside Open, Resolved and All
(it lists every deleted story, whatever its dates). Tap **Restore** on it and it comes back whole. Deleting a
single note, action item or file is still for good, so those ask first.

**Meetings** (since 12/17/2026, Echo 1.69.0). Daily Work's **Meetings** tab keeps your meetings. Tap **+ Add meeting**
and give it a title and its day, and if you like a start time, a **type** (pick one, or type a new one and **+ Add**),
a team, the story it is about and notes. A meeting's **value** is 1 to 5 stars: tap a star on its row to rate it, and
tap the same star again to clear it. Echo does not keep who was there.

- **A meeting is work done on its day**, the way a note or a checked-off item is. Its row gets a green tick once its
  day has come. If it was **cancelled**, tick **It was cancelled** and say why (Echo asks for the reason). A cancelled
  meeting counts as nothing.
- **Where meetings show.** Held meetings are on the **Days** tab (a Meetings box on their day) and in the reports **A day /
  A week / Any dates: what I did**, **stories worked on** and the **stand-up** ("Meeting: ..."). Meetings still to come are
  on **To Do** (**Meetings coming up**, the next 7 days) and in **what is not done**, **My To Do list** and the **To Do
  Summary**. Two reports of their own: **Meetings between dates** and **What meetings are worth** (the average stars for
  each type). A Who for or Kind of work filter on a report leaves meetings out (a meeting has neither).
- **Finding them.** Search by words or a number like M-12. **When** picks coming up, past, this week, the last 30 days,
  between dates or all. Filter by type or team, group by day, week, month, type, team or rating, and tick **Cancelled**
  or **Deleted** to see those. Each group folds; the Fold All icon opens the groups, then everything, then folds it all.
- **Each group has its own + Add**, already set to that group's day, type or team.
- **Next week** on a meeting opens the same meeting a week later, ready to look over and save.
- **View**, **Edit**, **Delete** (in Edit, asks first) and **Restore** (tick Deleted) work as they do for stories.
- **Bring in from stories.** If you logged meetings as stories, tap **Bring in from stories**. Echo lists the stories
  whose kind of work or title says meeting (or find any story). Tick them, choose one meeting for each day the story
  has notes, or one for the whole story, and tap **Bring in**. Echo asks twice. Each meeting gets the story's title, team,
  notes and links; its type is named like the story's kind of work unless you pick one. The story then leaves Daily
  Work: **Stories, Deleted** has **Restore**.
**Word files** (since 12/17/2026, Echo 1.72.0). A Word file (.docx) on any Files tab, or on a meeting's row, has **View**
like a PDF or a picture. View shows its text in the sepia file window: paragraphs, bulleted lists, and tables as lines
with the cells separated by a bar. **Reader** and **Print** work on it. **Download** gives you the Word file itself. An old-style
.doc file has only Download.

**Files and When on the Meetings tab** (since 12/17/2026, Echo 1.71.0). Tap a meeting row's paperclip count, or open
the row, to see its files. Each has **View** and **Download**. View is the sepia file window, the same one a story's,
a review's and a meeting's Files tabs open. It is one shared window everywhere in Echo, with Download, Open folder,
New version, Reader, Print and earlier versions. **When** has **Done this workweek (Mon to Fri)**: only the meetings held
Monday to Friday of this week, without cancelled ones. **Today and later** shows today's meetings and the ones to come.
Echo remembers which you chose.

**Attended and Declined** (since 12/17/2026, Echo 1.71.0). Each meeting row on the Meetings tab, and the top of a meeting's
page, has **Attended?** and **Decline**. Attended marks a meeting you went to. Decline marks one you did not go to after all.
A declined meeting counts as nothing, the same as a cancelled one: it leaves the Days tab, the reports and To Do. A meeting
left open is taken as attended once its day comes, so you only need Decline for the ones you missed. Echo asks first, and
tapping the button again makes the meeting open again. Attended waits for the meeting's day; a meeting still to come can
be declined ahead of time.
**A meeting's own page** (since 12/17/2026, Echo 1.70.0). Tap a meeting's title, or **Open**, on the Meetings tab.
Its row there already shows how many files, notes, lines of minutes (and open action items), people and links it has.
The page has five tabs:

- **Details:** its day, time, state, type, team, value and story. Tap a star at the top to rate it. **Edit**,
  **Next week** and **Delete** sit above the tabs.
- **Notes:** dated notes, as a story has. Each has an optional label and is rolled up to that label (tap to read).
  The Fold All icon opens or folds them all. Each note has a **paperclip** for its files (add new files, or link one
  already on the meeting), **Copy**, **Edit** and **Delete**. A meeting's old single notes box became its first note.
- **Minutes:** **Who was there** is optional. Pick people, or type a new name and press Enter: it becomes a contact.
  Below it are the minutes, one line each, a **note**, a **decision** or an **action item**, each with an optional person
  (who said it, or who owns the action). An action item can have a due day, and its round tick marks it done. The
  buttons over the list show all, decisions, action items or open actions.
- **Links:** web links, each with an optional name, with Edit and Delete.
- **Files:** the meeting's files, the same as a story's Files tab (upload, scan, paste a picture, categories,
  versions, view, download).

**Print** on a meeting's page prints the whole meeting. Bring in from stories now carries a story's notes, links and
files onto the meetings it makes. A file goes to the meeting holding the note it was on.
**A story's files.** The **Files** tab (since 12/04/2026, Story 6949) works just like a solution's Files tab.
The tab's label shows how many files the story has.

**Files on a note** (since 12/07/2026, Story 7002). Say you did a review and want the email you sent with
the note about it. Daily Work -> open a story -> **Notes** tab -> the paperclip on the note.

- **+ Add new files** opens the same Add Files box (upload, scan, paste text, new text note). Each file is
  saved on the story and linked to the note.
- **Link a file already on this story** picks one from the story's files. Tap **Link**.
- The note's files show as chips under it, even when the note is rolled up, and the paperclip shows how many.
  Tap a chip to open the file's View, with Download, the Reader and New version, just as on the Files tab.
- A file on a note is still the story's file, with everything the Files tab does. One that was still in
  Staging is filed under a **Notes** category (made the first time it is needed). One already filed keeps
  its category. On the Files tab, its card says **On note: ...**. Tap that to go to the note.
- **Take off** (in the paperclip's sheet) takes the file off the note and leaves it on the story. Deleting the
  note or the file takes the link with it.

- **+ Add Files** (or drop files from the desktop onto the tab) uploads them. They land in **Staging**.
- **Screenshots paste straight onto the story** (since 12/10/2026, Story 7064). Take one (Windows + Shift + S),
  open the story and press **Ctrl+V** anywhere on the page while you are not typing in a box: the picture is
  saved to the story's files as **Screenshot <date time>.png**, in Staging, and the page shows the Files tab.
  The **Paste screenshot** button beside + Add Files does the same with a tap. A paste inside a text box is
  left alone, so pasting into a note still pastes text. With no picture on the clipboard, Echo says so.
  **Scan**, **Paste text** and **New text note** in the same box work too (fixed 12/07/2026, Story 7001: they
  used to say `picasso-capture.js could not be loaded`).
- **File to** puts a file under a category, and so does tapping one of the category chips on its card.
  **Select** files several at once, and **File all** on the Staging band files everything waiting there.
  **Categories** adds, renames, colors, reorders and deletes categories. Daily Work keeps its own list of
  categories, apart from Solutions'. Deleting a category sends its files back to Staging.
- The flag marks a file **Important**, and important files come first.
- **Edit** changes a file's title, category, document date, Important and notes.
- Group the files by **Category**, **Type**, **Year** or **All**, sort them, and search names and categories.
  Each band folds, and the **Fold All icon** works them all. Arrange drags the category bands.
  The preview view shows the list and the file side by side, and **Rows** or **Cards** changes the layout.
  Echo remembers all of this.
- **View** reads a file right there without letting anything in it run. **Reader**, **Download**,
  **Print** and **Open folder** (Explorer at the file, on the computer Echo runs on) are on each card.
- **New version** (in View) uploads a newer copy. The file keeps its title and filing, and the copy it had
  is kept under **Earlier versions**, which you can download.
- **Delete** asks first, naming the file. The file comes off the story, and its saved copy, with every
  earlier version, moves to a **trash** folder inside the folder that holds it.

Deleting a story moves its files to the trash the same way.

**Log work.** The quickest way in: tap **+ Log work**, pick the story (type a few letters or its number
to find it), or type a new title and tap **+ Add new story**, then say what you did and **Save**. It is
a note on that story, dated today (change the day if it was another one), with an optional **Label** (left
blank, the note shows its first line). **+ Add new story** opens a **New story** box in the same window,
with the title you typed and **Who for**, **Team** and **Kind of work** (a story needs all three). One
**Save** makes the story with what you did as its first note. **Pick a story I have instead** closes the box.
(Before 12/07/2026 a new story opened the full story form and what you did was not saved as a note.)

**Telling notes apart.** A line runs between one note and the next, and a note you open becomes its own
tinted panel with a blue bar down its left side, so you can see where its text starts and ends.

**Start a story.** Tap **+ New Story** (it said **+ Add new** before 12/08/2026). The story opens in its own window over the list (since 12/04/2026,
Story 6935); it closes only by **Save**, **Cancel** or its **x** (a tap outside does nothing). Give it a **Title** (a few words, the line the list shows) or say
what needs to be done in **Description** (it said **What did you do?** before 12/08/2026: it is what the story is
about, not work done; work done goes in notes; it holds any length, since 12/14/2026, Story 7093, it stopped at
1000 characters before), fill in **Who for**, **Team** and **Kind of work** (each marked
with a red star), and tap **Save**. A story will not save without those three (since 12/04/2026,
Story 6949): Echo names what is missing. The rest is optional:

- **Assignee**: who the story is assigned to. A new story starts as **Tony Burns**'s. Pick anyone else, or type a
  new name and tap **+ Add assignee** (it becomes a contact, so it can be picked in Who for too); **No one**
  clears it. The story's View and its own page show it, and the list's search finds stories by it (since
  12/14/2026, Story 7094).
- **Who for**: pick a contact, as many as you like; each one shows as a chip (tap its x to take it off).
  Someone new? Type the name in the dropdown's box and tap **+ Add contact**.
- **Team**: fills itself from the first contact you pick who has a team, unless you already chose one.
  Pick a team once with a contact and Echo remembers that contact's team. **+ Add team** makes a new one.
- **Notes**: **+ Add note** opens the Note window: the **Day** (today, change it if the note belongs to
  another one) and the note. **Save** adds it; **Cancel** asks first if you typed something. On a story
  that is already saved the note is kept at once; on a new one it is kept when you save the story.
  The notes on the form can still be changed in place; the x takes one off (it asks when the note has
  words, and the note goes when you save).
- **Web links**: **+ Add link** gives a row for a name (optional) and the address. The list shows the
  name, or the page name taken from a Confluence address.
- **Kind of work** sits beside Team; **+ Add kind** makes a new one.
- **More** is open whenever the form is (fold it if you like): the **Jira key or link** (ABC-123, or
  its link), when the story **Started** (change it to log
  something from earlier), and **Needs a follow-up**. Folded, More says what it holds. (**Minutes spent**
  is hidden for now, Story 6949: a story that already has minutes keeps them.)

**Cancel** (or the x, or Escape) asks first when you have typed or changed something.

**Add to a story later.** On a story in the list, tap **Note**: the Note window opens, dated today,
with the story's title on it. Type and **Save**: the note is on the story at once (the story itself
never opens). The same note twice on the same day is refused, so a double tap cannot post it twice.

**A note's label** (since 12/04/2026, Story 6949). Every note window has a **Label** box. Wherever notes
show (the Stories and Days views, the story's Notes tab, View), each note is rolled up to one line: its
day and its label. Leave the label blank and the line is the note's first line. Tap the line to roll the
note down and read the rest; Echo remembers which ones you rolled down. Two or more notes on a story get
the **Fold All icon**. The story form shows each note's label above it. Printed notes show the label in bold over
the text.

**A label with no note** (since 12/10/2026, Story 7066). A note with a label and nothing written saves: the
label becomes its text too. Only a note with neither is refused.

**Change or delete a note** (since 12/04/2026, Story 6949). Every note shows a pencil and an x on its
right, in the Stories and Days views and on the story's Notes tab. The pencil opens the note in its own
window: change the day or the words and **Save**, or **Delete** it. The x deletes it straight away, after
asking (the question names the note). **Edit** opens the whole story; **Delete** is there too (it asks,
and takes the story's notes and links with it).

**Copy a whole note** (since 12/14/2026, Story 7097). Every note has a clipboard button beside its pencil, in the
Stories and Days views and on the story's Notes tab. It puts the WHOLE note on the clipboard, even when a card shows
it cut short, with its label first when it has one of its own. Paste it into Outlook, Teams or Word and the bold,
lists and links come along; paste it somewhere plain and you get the note's own text. The button shows a green tick
for a moment once it is copied.

**Items** (since 12/04/2026, Story 6949). On the To Do tab and a story's Action Items tab, the items look and
work like a solution's Items tab, on Daily Work's own records:

- Each row: the round **tick**, the **status** (Not started, In progress, Blocked, Done, Skipped: tap it to
  pick another), the title, chips for sub-items and notes, and its tools: **+** a sub-item, a double tick
  (check or uncheck every sub-item, asked twice like the band's), **View**, **Edit**, **Copy** (the title) and **Delete**.
- **Resequence** (the button with a small circle over a green tick, on an item with two or more sub-items,
  since 12/07/2026, Story 7006; it is not an arrow, because the arrow on the band means where new items go) puts the sub-items that are not done on top and the done ones (and skipped ones) at the bottom.
  Each group keeps its own order. It asks first and says how many go each way. The same button on the
  **Action Items** band (and on each story's band in the To Do tab) does it for the story's top-level items. Sub-items further down keep their order.
- Tap the title to open the row: it shows who it is assigned to, its priority (when not normal), its due
  day (red when late), when it closed, and its **detail** (written in Markdown: bold, lists, links).
- **Edit** (and **+ Item**) opens the item's window: the item, its detail, status, priority (P1 highest to
  P5 lowest), who it is **Assigned to** (pick a person, or type a new name and **+ Add person**), the due
  day, and, when editing, a note on it and the notes it already has.
- **View** shows the whole item: the story, status, person, priority, due day, detail, sub-items, checks
  and notes, with **Edit**.
- **Checks** in the tools row shows three boxes on each item, as Solutions has: **Reviewed** and **QA**
  (tap: passed, failed, not done) and **Automated** (done, won't do, not done).
- The tools row filters by **status** and **person**, **Hide closed** hides what is done or skipped, and
  the **double wedge** opens or folds every item (on a story's page it flips between the two). Echo remembers
  all of these.
- **Roll up the tools row** with the small arrow at its start (since 12/08/2026, Story 7018): the filters,
  Checks and Arrange fold away and only the double wedge (and **+ Log work** on To Do) stay. While it is rolled
  up the line says which filters are on. Echo remembers it, on the story page and the To Do tab alike.
- Ticking an item Done writes **Done: <the item>** on the story for today, as before. An item with
  sub-items follows them: it closes when they all close, and goes back to In progress (unticked) when one opens
  again or a new sub-item is added under it, all the way up, taking its Done line back.

**A story's action items on the Stories and Days tabs** (since 12/04/2026, Story 6936) is the short form of
the same items:

- **Item** on a story (or **+ Add item** on its action items) adds an item; **+ Sub-item** at the end of an
  item's row adds a sub-item under it. The action items show in the Stories and Days views alike.
  Each opens a small window with the item and, if you like, the day it is due.
- **Tick** an item's circle when it is done. Echo writes **Done: <the item>** on the story for today, so
  the Days view shows it as work done that day. Untick it and that line goes again.
- An item with sub-items **follows them**: it ticks itself when every sub-item is done or skipped, and
  opens again when one is opened. Ticking it ticks all of its sub-items.
- Tap an item's **title** to change it, give it a due day, add a **note on it** (it shows on the story
  too, named for the item), read its notes, **Skip** it (not needed after all: it counts as dealt with,
  with no Done line), or **Delete** it (its sub-items and their Done lines go with it; notes written on
  it stay on the story).
- The arrow by an item rolls its sub-items up or down; Echo remembers which ones you rolled up.
- **Arrange** puts the items in order: tap it, drag an item by its grip among its neighbors, tap
  **Done**.
- The story's title row shows how many items are done (**3/5**). When every item is done or skipped it
  says **All done**: resolve it when you are ready. Echo never resolves a story for you.

**Resolve** on a story closes it: one tap, with an optional line on how it ended ("handed to QA"). It
leaves the Open list and shows a green tick and the line. **Reopen** puts it back. When items on it are not
done or skipped, Resolve asks first and names them (since 12/04/2026, Story 6949): **No** leaves the story open,
**Yes** goes on to resolve it and the items stay as they are. A story with **no notes at all** gets a warning
first too (since 12/05/2026, Story 6954): the What I did reports would never show it.

**Change the day an item was closed** (since 12/05/2026, Story 6954). Did the paperwork late? Edit a done or
skipped item (the pencil on its row): a **Closed on** box shows under the status. Set the day you really did it
and Save. Its check-off moves to that day on the reports. A future day is refused. Unchecking an item clears
its closed day, so it drops off the reports.

**Who for and Kind of work follow each other** (since 12/05/2026, Story 6954). Pick **Sprint work** as the
Kind of work (or as Who for) while the other is still empty, and the other is set to Sprint work too. Any
pair with the same name works the same way.

**Links** (since 12/05/2026, Story 6954). On a story's **Links** tab, **+ Add link** asks only for a name
(the cursor starts there) and the address. A link can be any address: a web page, a shared folder
(`\\server\share`), a bare site name. Only `javascript:`, `vbscript:` and `data:` addresses are refused, because
they run code when tapped.

**Edit or delete a link** (since 12/13/2026, Story 7090). Each link on the **Links** tab has a pencil (Edit) and a
cross (Delete) on its right. Edit opens the same box as **+ Add link**, filled in, with a **Delete** button too.
Delete asks first and names the link. (The old **Edit links** button at the top of the tab is gone.)

**Bullets, bold and indents** (since 12/05/2026, Story 6958). Every box where you write a note, an item's
detail or What I did has a small toolbar over it: **B** (bold), **I** (italic), bullets, a numbered list,
outdent, indent and a link. Select some words first to format just those.

- **You see the effect, not the marks** (since 12/05/2026, Story 6959). Bold looks bold and bullets look like
  bullets while you type. Echo still saves the note as plain text with marks underneath, so search, print and
  reports work as before. The **&lt;/&gt;** button shows those marks for a fix by hand. Tap it again to go back.
- **Link** asks for the web address in a small box under the toolbar. Select words first to make them the link.
- **Font and size** (the **Aa** button). Pick a font and a size for note text in Daily Work: the boxes you write
  in and every note, detail and What I did on the page. Echo remembers your choice, on every computer and phone.

- **Enter** on a bullet or numbered line starts the next one. Enter on an empty bullet ends the list.
- **Tab** on a bullet moves it in one level, **Shift+Tab** moves it back out. Indent on a plain line makes
  it a bullet.
- The keys: **Ctrl+B** bold, **Ctrl+I** italic, **Ctrl+K** link, **Ctrl+Shift+8** bullets, **Ctrl+Shift+7**
  numbers.
- **Pasting** from Outlook, Teams, Word or a web page keeps the bullets, bold and links. Cells copied from
  Excel become a table.
- Notes, item details and What I did **show** their formatting everywhere: the To Do, Stories and Days tabs,
  a story's own page, View, the reports and Print. A note rolled up shows its first line without the marks.

**Read a whole story** (since 12/05/2026, Story 6958). On a story's own page, tap **Read**. The Reader opens
in a new tab with the whole story as one document: its details, What I did, the action items with each item's
detail, every note by day, and the links. **Listen** reads it aloud, highlights and notes work as they do on
a file, and the Reader remembers where you stopped.

**Read one note** (since 12/05/2026, Story 6959). Every note has a book button beside its pencil and x. It opens
just that note in the Reader, with its own place and highlights.

**The Reader opens in Sepia** (since 12/05/2026, Story 6959), for files and stories alike. Light and Dark are
still there in its settings, and a choice you make there is remembered on that device.

**Daily Work reports** (the Reports tab, Story 6947). Pick a report, fill in what it asks, and tap **Show it
here** to read it in the tab, or **Print** for the Print menu (print it, display it as a PDF, put it on
the clipboard, or download it). The reports:

- **A day: stand-up** (and **Any dates: stand-up**, since 12/08/2026, Story 7022): for a daily stand-up. One line
  per story worked that day (a note written on it), its number and title, in number order. Then one line per
  action item checked off that day, its title only (a sub-item as Parent > Sub-item; a parent that closed by
  itself with it is not repeated). Nothing else: no status, counts or notes. A story whose only work was
  checking items off shows as those items. **Copy** puts just the lines on the clipboard, ready for Teams or
  an email. Save it on the Saved Reports tab to run it with one tap each morning.
- **To Do Summary** (since 12/09/2026, Story 7028): your to do list without the noise. Each open story is one
  line, its number and title, in your To Do order, with its open action items under it, title only (a sub-item
  a step further in). Nothing else: no status, ticks, due days, people or counts. A story with no open items is
  still its one line. Who for, Team and Kind of work narrow it like the other reports. **Copy** puts just the
  lines on the clipboard. **My To Do list** is still there when you want the details.
- **A day: what I did** and **A week: what I did** (Monday to Sunday of the week the date falls in), and
  **Any dates: what I did**: day by day, each story with that day's notes. **What counts as work**
  (since 12/05/2026, Story 6954): the notes you wrote that day and the items you checked off that day,
  and nothing else. Opening or starting a story, or writing its Description, does not put it on any report or
  on the Days tab (since 12/08/2026, Story 7019; the Description counted before then). After the stories, each day
  has a **Checked off** section: every item and sub-item you checked off that day, under its story,
  a sub-item shown with its parent (Parent > Sub-item). Under **Show** you choose what goes in (Echo
  remembers your choice): **Checked-off items, in their own section** (off puts them back among the
  notes), **Note labels only** (each note's label, or its first line, instead of the whole note), each
  story's **details line**, and **What I did** on the day a story started.
- **A day: stories worked on**, **A week: stories worked on**, **Any dates: stories worked on**: only
  the stories you worked on, one line each with the number and title, and nothing else. Print gives the
  usual menu, Clipboard included.
- **A day: what is not done**, **A week: what is not done**, **Any dates: what is not done**: the open
  stories you worked on then, each with the action items still open.
- **My To Do list**: the To Do tab on paper.
- **By person** and **By team**: every open story for them, or all of them (optionally within dates).
- **One story**: everything on it.
- **Items with a due day**: open action items with a due day, soonest and late first.
- **Resolved between dates**: what got finished.
- **Follow-ups**. (**Time spent** is hidden for now, with the minutes field, Story 6949.)

**Choosing what a report shows** (since 12/05/2026, Story 6961). Every choice is remembered:

- **Each story shows**: tick what each story's line carries: the story number, its title, when it started,
  **Who for** (who you worked with), team, kind of work, Jira, needs a follow-up, resolved or open, and the
  items done. Each report starts the way it always looked (the stories worked on reports show the number and
  title only, the others show everything) and keeps your ticks for itself. **As it always looked** puts them
  back.
- **Which stories**: **Open and resolved** (the default), **Open only** or **Resolved only**.
- **A date range on a day or week report**: tap the small **Use dates instead** under the day. **Dates**
  offers ready-made ranges (Today, Yesterday, This week, Last week, The last 7 days, This month, Last month,
  The last 30 days, This year) or **The dates below**. **Use one day** (or week) goes back.
- **More choices** (folded): **Only for** one person, **Only team**, **Only kind of work**, **Group by** who
  for, team or kind of work (on the reports that list stories), and **A summary at the top**: how many
  stories, open and resolved, and how many by person, kind of work and team (the What I did reports add the
  days worked, the notes and the items checked off).
- **Copy** beside Print puts the report on the clipboard in one tap, formatted, ready to paste into an email
  or Teams. Print's own menu still has Clipboard too.

**Saved Reports** (the Saved Reports tab, since 12/05/2026, Story 6961). On the Reports tab, set up a report
the way you like it and tap **Save New Report**: give it a name and, if you like, what it is for. It keeps
every choice except the day or the dates, which you pick each time it runs (since 1.28.1, Story 6974). A
ready-made range is a choice, not a date, so a report saved as **Last week** always runs for last week.
Names are unique.

- The **Saved Reports** tab lists them, each with what it runs. A report that runs for a day or a week shows
  **The day** (today unless you change it). A report over dates shows **Dates**: its ready-made range, or two
  dates to pick. **Show it here** runs it on the tab, **Print** gives the Print menu, **Copy** puts it on the
  clipboard.
- **Edit** opens it on the Reports tab with its saved choices filled in. They are only the starting point:
  change any of them and run it. To keep the changes, tap **Save changes to** it (its name and what it is for
  are there too), or **Save New Report** for a copy under another name.
- **Rename** (beside each report's name, since 12/09/2026, Story 7030) changes its name and what it is for, and
  nothing else: its choices stay as they are.
- **Delete** asks first. It deletes only the saved choices, never your stories.
- A saved report is headed by its own name ("Weekly for Heitor"), not by the kind of report it runs
  ("A day: what I did"), wherever you run it: the Saved Reports tab, or the Reports tab while you edit it (12/08/2026).
- **Arrange** (since 12/08/2026, Story 7023) puts the saved reports in your order: tap it, every report shrinks
  to its name with a grip, drag one by its grip to a new place (with the mouse or a finger), and tap **Done
  arranging** or press Escape. The order is saved as you drag and kept for next time. The button sits on the
  far right of the Saved Reports title, out of the way (since 12/09/2026, Story 7030) and shows once there are two reports.
- Print on the Saved Reports tab prints the list of saved reports.

Echo remembers the last report you chose. On the To Do tab, the header's **Print** prints the To Do list.

**The Days tab opens with every day folded except today** (since 12/04/2026, Story 6949), each time you
choose it. Open any day with a tap; it stays open until you leave the tab.

**The filters** roll up with the caret at the front of the list's tools, beside + Log work, the same caret the
To Do tab has (since 12/10/2026; it used to be a **Filters** button in the page header). Rolled up, the line says
what is showing (for example "Filtered: Days | Week of 11/30/2026 to 12/06/2026"). Echo remembers whether you left
them open.

- **View**: **Stories** shows one card per story, the most recently worked first, with all its notes
  in order. **Days** shows what you did each day: the stories with a note dated that day (checking an item off
  writes one). A story worked on three days shows on all three, each time with just that day's notes. A story you
  only started, or only gave a Description, with no note and nothing checked off, is on no day: that is not work
  (since 12/08/2026, Story 7019).
- **Stories** (the Stories view): **Open** is your work queue, every story not resolved yet whatever
  its dates (When is hidden then). **Resolved** and **All** show the stories with work in the When span.
  **Deleted** (since 1.68.0) shows the deleted stories, whatever their dates, each with **Restore**.
  The Days view always shows everything you did, resolved or not.
- **When**: Today, **A day**, This week, **A week**, the last two weeks, this month, the last 90 days,
  this year, or everything. For a day or a week, pick the date, or step with the arrows (stepping from
  Today or This week moves to the day or week before). A story counts in a span when it started there
  or has a note dated there.
- **Search** finds a story by its **number** (W-142, or just 142: that story shows whatever the other
  filters say), or by words in the title, what you did, an action item, the Jira key, a person, a
  team, a kind or a link (every word must match; the notes are not searched).
- **Clear filters** puts them back: open stories, this week, no search, no follow-up filter. Every control
  in the row is the same height, so the labels line up. **Follow-ups only** shows just the flagged ones.

**Each story rolls up** to its title (a story with no title shows the first line of what you did), with
the day of its last activity (Stories) or its time or "note" (Days), and how many notes it has. Tap it
to see the rest. Echo remembers which ones you rolled down. The **fold button** on the list's heading steps
through the levels: in the Days view, from all folded, it opens the days with the stories rolled up, then
opens everything, then folds it all again. Since 12/09/2026 (Story 7049) it is the To Do tab's double wedge:
&#9662; opens the days, &#9662;&#9662; opens everything, &#9656;&#9656; folds everything to one line, and
holding the pointer over it says what the next tap does.

- Every story's title line has **Open**, **Edit** and **Resolve** (or **Reopen**), rolled up or not (since
  12/04/2026, Story 6949); on a phone they sit on their own line under the title. Tap the title itself to
  open the story's own page.
- **Copy** (on every story's title line, on its To Do band and on its own page, since 12/08/2026) puts the story's
  name and number on the clipboard, the way Leonardo's Copy title does: "Map the CARC codes: story W-142".
  The button says **Copied** for a moment.
- Under each story is its toolbar: **Note**, **Item** and **Follow up** on the left, **View**, **Edit** and
  **Resolve** on the right (Resolve turns solid green when every action item is done).
- **Follow up** on a story flags it (an amber edge); tap it again when it is dealt with.
- **View** shows the whole story, every note and link, with **Edit** and **Print**.
- **Print** prints exactly what the filters show: a day prints that day, a week that week. The Days view
  prints a table per day (what you did that day); the Stories view prints each story with its number,
  whether it is resolved, its action items (a green tick on what is done) and all its notes.
  The top line names the view, the span with its dates, the search, and the count.

### Reviews

Since 12/09/2026 (Echo 1.50.0, Story 7051). Echo main menu -> Work -> Reviews (also on Quick Launch).

Keep a review of someone's work: a pull request, a design, a test plan or a document. **+ New review** opens one
form for a new review and for editing: the title, the kind, whose work it is, the team, a second reviewer, the
ticket or PR number (Subject key), a link to the work, and a Daily Work story if you want the review counted there.

A review opens on its own page with five tabs, and always opens on **Details**, the first (since 12/10/2026, Story
7057; when you open it to show one finding, it opens on Findings):

- **Details**: everything about the review. **Edit** opens the same form.
- **Rounds**: each round of the review, round 1 first. **+ Start round** begins the next one and brings every open
  finding along. Its summary starts from the kind's template. **Verdict** sets the day, the verdict (changes
  requested, approved with comments, approved) and the summary. **+ Finding** adds what to change: how much it
  matters, where, what, and **why**. A must fix or a should always says why, so later you know why you asked.
  **Answer** records their answer and whether it was fixed, won't be fixed, or is disputed. **Copy** puts the round
  on the clipboard, formatted, ready to paste into Teams or an e-mail.
- **Findings**: the cycle. Each finding once, with its status in every round it lived through. Tap one to answer it.
- **Links**: links to the PR, the ticket or the build, and the reviews related to this one (same subject, same
  person's work, or the same area).
- **Files** (since 12/13/2026, Story 7091): the review's files, the same Files tab a Daily Work story has. Upload or
  drop files, or paste a screenshot with Ctrl+V anywhere on the page. A new file lands in **Staging**. File it under a
  category (Reviews keep their own list), mark it Important, give it a document date. View, Reader, Download, Print,
  Open folder, New version (the old one is kept) and Delete (the file goes to a trash folder) are on each file. The
  tab's name says how many files there are. The files are kept in the Daily Work files folder (Echo, Settings), in a
  **reviews** folder. Deleting a review moves its files to the trash folder too.

On the Reviews page the filters (search, status, person, kind, severity) and the **Templates** and **+ New review**
buttons are under **Filters** in the header. They start rolled up, and the button says what the filters are set to
("Filters: Active"), so the list gets the page. Tap it to open them, in one row on a wide screen. Echo remembers
whether you left them open. The **+ New review** form has no heading, to leave more room, and a taller Description.

On the Reviews page, the **Findings** tab answers "why did I ask for that?": search any word of the what, the why or
their answer, across every review. **Reports** has Reviews by person, Open findings, and Why I asked by area.
**Templates** changes the kinds of review and the template each one starts a round with. **Status** on a review
closes it when it is finished. **Delete** asks twice.

**Reviews and Daily Work, back and forth** (since 12/10/2026, Story 7061). A Daily Work story has a **Reviews** tab:
the reviews that count toward it, each with its status, rounds and open findings. Tap one to open it. **+ New review**
there starts a review already tied to the story. **Link a review** ties one you already have (one that counts toward
another story moves, after asking). **Unlink** unties one and keeps it. On a review, the green **W-n** chip beside its
status goes back to its story from any tab. **Print** on the Reviews tab prints the list.

When a review is tied to a Daily Work story, each round with a verdict leaves a note on that story, so Days and the
Daily Work reports count the review.

### The Print menu

Tap **Print** on any page. Echo's Print menu offers **Print on this device**, **Display** (opens the
PDF), **Clipboard** (puts the report on the clipboard, formatted, so it pastes into an email or a
document; since 12/04/2026, Story 6949), **Download**, and **Cancel**. (Leonardo's other destinations -- the home printer, the Reading
Nook, email, a record -- belong to Leonardo.)

### Page themes

Since 12/04/2026 (Story 6946), as in LeonardoWeb. Tap the **palette** in the icon band on the Dashboard,
Solutions (and every solution), Daily Work, API Clients, Settings or Help. The Page Themes window lists
each of those pages with a theme dropdown and a little swatch: pick a theme for a page and it shows at
once; **Save** keeps it, **Cancel** puts things back. To dress several pages alike, tick them and use
**Set the checked pages to**. **Default** is the page exactly as it was built.

Every theme LeonardoWeb has is here (71 of them, in the Sepia, Light, Sunny, Dark, Character and
Metallic families), plus 28 that only Echo has: a **Nature** family (Redwood, Tidepool, Desert Mesa,
Glacier, Meadow, Slate Quarry, Coral Reef), a **Seasons** family (Cherry Blossom, Midsummer, Autumn
Harvest, Winter Cabin, Holiday, First Frost), a **City** family (Neon Night, Concrete, Transit Map, Night
Office, Brownstone), and new ones in the old families (Solar Paper and Solar Ink, Midnight Purple, Polar
Night, Sticky Notes, Typewriter Desk, Lemon Sorbet, Obsidian, Mother of Pearl, Verdigris).

Echo remembers your choices in its database, so every browser you sign in to shows the same themes.
**Settings -> Page themes** opens the same window, and **Reset every page to Default** puts every page
back the way it was built.

### Release notes

Since 12/08/2026 (Echo 1.35.0, Story 7015), every update tells you what it brought.

- **What's new in Echo.** After an update, the main menu shows a green **What's new in Echo** band above
  Quick Launch. It is folded every time it appears, so the menu looks as it always does until you tap it.
  Open, it holds the notes of every version you got since you last read them, newest first: three versions
  behind shows three versions. Tap **I've read these** to put it away until the next update, or
  **All release notes** to see the rest.
- **The Release Notes page.** On Quick Launch (the **Release Notes** tile, added once by the update. Remove
  it and it stays removed) and on the main menu: Echo -> Release Notes. Every version is a card, folded each
  time you come. Tap one to read it. Versions you have not read yet carry a green **New** mark.
  The **Fold All icon** works them all, and **I've read these** clears the New marks. **Print** makes a
  report of the versions you opened, or of every version when none is open.
- What you have read is kept per person, in Echo's database, so every browser you use agrees. Someone else
  signing in to the same Echo has their own.
- **Copy** (since 12/08/2026, Echo 1.37.0, Story 7016). Beside each version's heading, **Copy** copies its
  number, like "Echo 1.37.0". The small clipboard at the end of a line copies that line. **Copy this version**,
  under the notes, copies the heading with every line, ready to paste into a message. The button shows a tick
  for a moment once it has copied. They are on the Release Notes page and in What's new, and never printed.
- A new Echo, just installed, starts with nothing new to tell you.

### The Reading Nook: Inbox, Notifications and Archive

Since 12/09/2026 (Echo 1.48.0, Story 7043), Echo has a Reading Nook, like Leonardo's, with three nooks.

- **Where:** the main menu's **Reading Nook** section (Inbox, Notifications, Archive), and the **Notifications**
  tile on Quick Launch (added once by the update; remove it and it stays removed). The number beside
  Notifications, amber, is how many you have not read yet. The tile shows it too.
- **Notifications** are things Echo tells you, such as an update that set files aside or failed. A notification
  stays unread while it sits in Notifications. Tap it to read it, then **Done, to Archive**. **Mark all read**
  moves them all to Archive at once, after asking.
- **Inbox** is for notes and files you want to read later. **+ Note** writes a note (with bold, lists and links,
  as in Daily Work) into the nook you are on. **Add files** puts files there.
- **Archive** keeps what you have read. **Back to Inbox** returns one.
- Each file has **View** (a sepia page; a Markdown note shows formatted), **Move**, **Copy**, **Rename** and
  **Delete**. Delete asks first and moves the file to the **Trash** nook. In View: **Edit** (a note, in the same
  sheet as + Note), **Print** (Echo's Print dialog: print, display, download or copy), **Reader** (the Echo
  Reader) and **Download**. A file that is not text downloads when you tap it.
- The nook you were on is remembered.
- **Where the files are:** in the Echo folder, under `EchoFiles\reading-nook\` (one folder per nook). Echo's backup
  saves the database only, so like the other files in EchoFiles they are not in it.

Since 12/09/2026 (Echo 1.49.0, Stories 7047 to 7049), the nook does what Leonardo's does, where it makes sense:

- **Nooks of your own.** **+ Nook** adds one: a name and a line saying what goes there. On its own tab,
  **Rename nook** changes them, and **Remove nook** takes away an empty one (its files are never lost with it).
  They show on the main menu too, with their counts.
- **The Rex Inbox** is a nook for Rex (your agent at work). Every Echo update leaves him a note there saying what
  changed for him and which of his skills to use. He reads it and resolves it. It is not where Rex and Felix message each other: that is Leonardo's inbox, see *Agent Dialogs and the Inbox* (the second Help topic).
- **Trash.** Deleted files wait here. **Restore** puts one back in Inbox. **Empty Trash** asks twice, then sends
  everything in it to the Windows Recycle Bin, so even that can be undone from there.
- **Drag and drop.** Drag a file onto another nook's tab to move it there (on the phone: hold the file for half a
  second, then drag). Drop files from Windows onto the page to add them to the nook you are on, or onto a tab
  to add them to that nook.
- **Several at once.** **Select** puts a box on every file: **Move**, **Download zip** or **Delete** the ones you
  chose (in the Trash: **Restore**). Dragging a chosen file moves all the chosen ones.
- **Search** looks through every nook, in file names and in the words of notes, and says which nook each is in.
- **Print** prints the list of the nook you are on, or of the search, through Echo's Print dialog.
- **Open folder** shows the nook's folder in Explorer.
- Not brought over from Leonardo, because Echo has no place for them: e-mailing a file, and Leonardo Files.

Since 12/10/2026 (Story 7052), a message you have read and handled is **resolved**, not moved:

- **Resolve.** Every file has a **Resolve** button, on its row and in its View sheet. It asks first, then the file
  stays in its nook but leaves the open list and the nook's count. A resolved file shows a green edge and a
  green **Resolved** tick. **Reopen** puts it back on the open list.
- **Open only / Showing all.** The button beside Search says what you are seeing. **Open only** (the start)
  hides resolved files. Tap it and it reads **Showing all**, with resolved files listed too. Echo remembers
  which one you chose. Search always looks through everything, and the Trash has no Resolve.
- **The counts** on the tabs and the main menu count open files only, so a resolved notification no longer
  counts as unread.
- A resolved file stays resolved when you move or rename it. Sent to the Trash and restored, it comes back open.
- **Where it is kept:** beside the files, in a hidden list named `.resolved` in each nook's folder, so it goes
  wherever the files go. Agents resolve with `POST /api/reading-nook/resolve {view, name, resolved}`.


### Backups

Since 12/09/2026 (Echo 1.50.0, Story 7050), Echo backs itself up. Nobody has to remember to.

- **What one backup holds:** the database, Echo's files (solution files, Daily Work files, the Reading Nook) and
  Echo's config folder, which holds the keys. Without the keys a restored database's saved logins could not be read.
- **When:** once a day Echo checks whether a backup from the last seven days is in the folder. If not, it makes one.
  It also checks a few minutes after it starts, so a computer that was off for a week catches up the same morning.
  **Back up now** makes one whenever you like (before a big change, say).
- **Where:** a folder called **Echo Backups** in your work OneDrive, so the backups leave the computer. Echo finds
  your OneDrive by itself. You can choose another folder.
- **Encrypted:** each backup is one file, `Echo-backup-<date>.echobak`, locked with a **backup passphrase** you
  choose. **Keep a copy of the passphrase where you keep your secrets, off this computer** (Tony's is in Leonardo:\n  Software Licenses -> Echo -> Backup passphrase). Without it a backup cannot be opened, and
  Echo never shows it again. Encryption can be switched off (the backups are then plain `.zip` files), but it is
  on unless you say otherwise.
- **Checked:** every backup is read back in full before Echo keeps it.
- **Four kept:** Echo keeps the newest four. When a fifth is made and checked, the oldest goes to the Windows
  Recycle Bin. Echo only ever touches files it named itself. Anything else in the folder is left alone. It counts
  backups, not days, so even after months away you still have four.
- **You are told:** a notification in the Reading Nook after every backup (where, how big, what it held), and a
  louder one, **ECHO BACKUP FAILED**, if one fails. A failed backup removes nothing.
- **No unencrypted copy left behind:** SQL Server first writes the database into a folder of Echo's own,
  `backup-staging` in the Echo folder, which only you, Windows (SYSTEM), administrators and the SQL Server service
  may open. As soon as the encrypted backup is read back, and also when a backup fails, Echo empties that copy (the
  file stays, at 0 bytes). Before 1.73.1 the copy sat in `C:\Users\Public\Echo Backup Staging`, open to anyone who
  signs in to the computer, and was never emptied. A few minutes after Echo starts, and at its daily check, it
  empties any copy left in either place.

**Before every update:** Update Echo backs up the database first, into SQL Server's own backup folder (only
administrators and the SQL Server service can open it). Echo keeps the newest **five** of those and sends older
ones to the Recycle Bin, only files it named itself. To keep a different number, add `"updateBackupsKeep": 10` to
`config\echo-install.json` (0 keeps them all).

**The config folder** holds Echo's keys. Since 1.73.1 Echo locks it, at install and when it starts, so only you,
Windows (SYSTEM) and administrators can open it (before, it took whatever the folder above it allowed). When install.cmd
made the folder as administrator, a normal start is not allowed to change it: Echo then leaves one notification, and
you run `lock-config.cmd` in the Echo folder once, as administrator.

**Setting it up (once):** Main menu -> Echo -> Settings -> **Backups** -> **Backup settings**. Choose a passphrase
(12 characters at least, typed twice), leave the folder blank for the OneDrive default, and **Save**. Until a
passphrase is chosen, backups wait, and Echo says so once in a notification. The **Backups** card shows when the
newest backup was made, warns in red when it is more than eight days old, lists the backups in the folder, and has
**Back up now**.

**Putting one back:** run `restore-echo.cmd` in the Echo folder as administrator. It asks which backup and the
passphrase. A wrong passphrase or a damaged file is refused before anything is changed. It stops Echo, backs up
today's database first, puts the backup's database back, renames today's files and config folders to
`...-before-restore-<date>` (nothing is deleted), puts the backup's files back, and starts Echo again. This
computer's database connection is kept. Only the backup's login key comes back, so saved logins open.

To check a backup without touching Echo: `restore-echo.cmd -File "<backup>" -AsDatabase EchoRestoreCheck`. The
database comes back under that name and the files go into a folder beside it.

### Starting with Windows

Since 12/08/2026 (Echo 1.36.0, Story 7012), Echo starts by itself each time you sign in to Windows, so it
is ready after a restart. Nobody has to start it by hand.

- **It waits for SQL Server.** After a restart SQL Server can take a while to start. Echo waits for it
  for up to five minutes before it starts.
- **It follows SQL Server.** A SQL Server that picks its own port can be on a different one after a
  restart. Echo looks again each time it starts and follows it.
- **Switch it off** in Settings -> **Start with Windows** by unticking **Start Echo when I sign in to
  Windows**. Echo asks first. Tick it again to switch it back on. An update never changes your choice.
- **How the last start went.** The same card says when Echo last started, whether it reached its
  database, and how long it waited for SQL Server. **Show the start log** shows the start log.
- **When the database is not answering,** the sign-in page and the main menu show a red band that
  says so. It goes away by itself once SQL Server answers.
- **One thing Windows must do.** The SQL Server service has to start with Windows too (Startup type
  **Automatic** in Windows Services). If it does not, Echo starts but cannot reach its database, and the
  start log says so. Changing it needs administrator once.

### Settings

Main menu -> Echo -> Settings:

- **Change your password.** Type the current one and the new one twice. Every other browser you are
  signed in to is signed out; this one stays signed in.
- **Sign out everywhere.** Ends every Echo session in every browser, this one included.
- **Update Echo.** Also on the main menu: Echo -> Update Echo (12/04/2026, Story 6935), and as an **Update Echo** tile on
  Quick Launch (the update adds it once; remove it and it stays removed). Either way
  it opens the **Update Echo** window: the version and release Echo is running, how the last update
  went (from which version to which, since 12/11/2026), **Update now**, **Refresh**, and the update log. **Update now** gets the newest Echo, backs up the
  database, updates it and restarts. Echo is away for a minute or so; the window waits, shows the
  log as it goes, then says how it went, naming the versions: "Echo went from version 1.61.0 to version 1.62.0"
  (since 12/11/2026, Leonardo Story 7073). Close the window any time; the update carries on. If Echo was already up to date it says so and changes
  nothing. If the new Echo will not start, the one you had is put back and started.
  Every update is signed by the person who published it, and Echo checks that signature before it
  changes anything. An update that is not signed, is signed by anyone else, or is not newer than the
  Echo you have is refused, and the page says why. Nothing is changed when that happens.
  **Changed files in the Echo folder no longer stop an update** (since 12/09/2026, Story 7044). If someone (an
  agent, usually) edited files inside the Echo folder, Update Echo sets those changes aside in a named git stash,
  where nothing is lost, updates anyway, and leaves a notification in the Reading Nook listing every file, what
  changed in it, and how to get it back. Only commits made inside the folder still stop it (a stash cannot carry
  those), and then the notification names them. Any update that fails leaves a notification saying why. The
  Update Echo card here shows a yellow warning, listing the files, whenever the folder has such changes, so you
  see them before you press Update.
- **Update Times** (since 12/09/2026, Leonardo Story 7045). How long each update took, piece by piece. Open it
  from the **Update Times** button beside Update Echo here, from the Update Echo window, or from the main menu:
  Echo -> Update Times.
  - **Categories or Steps** (since 12/10/2026, Story 7056). The two buttons at the top show the times one way or
    the other, never both, and Echo remembers which. **Categories** (the start) adds the steps up: **Download and
    pull** (getting the new program), **Stop and start Echo** (stopping it, starting it, waiting until it
    answers), **SQL** (the database backup and every database update step) and **Other steps**, then the time
    between the steps and the whole update. Tap a category, or its **See steps** button, to see the steps inside it in
    a window: each one's time, its share of the category, and its detail. On **Where the time goes**, the same tap
    shows each step's average. **Steps** shows every step on its own, as before. Print prints whichever you chose.
  - **Where the time goes** sums up the last 10 finished updates: each step's average and longest time, with
    the slowest step in bold.
  - Below it, every update has a card, newest first. The header shows when it finished, the versions it went
    from and to, how it ended (Done, Already up to date or Failed) and how long it took. Tap it to see every
    step: when it started, how long it took, a bar for its share of the whole, and a detail (the size of the
    download, how many database scripts ran).
  - **Between the steps** is time no step accounts for. **The whole update** is timed on its own clock, from
    the moment you press Update (or the window starts) to the end, so it shows if the whole ever takes longer
    than its parts.
  - The database step is broken into its parts (tables, procedures, triggers and so on), so you can see which
    part is slow.
  - Echo remembers which cards you opened. The **Fold All icon** works them all; **Print** prints what the
    page shows.
  - **Sorting** (since 12/11/2026, Leonardo Story 7073). Tap any column heading to sort by it: **Time**,
    **Share of the whole**, **Average**, **Longest**, **Steps** and **In** sort by the number, largest first. Tap
    the same heading again to turn it around. The first column (**Category**, **Step**, **#** or **Started**)
    puts things back in the order they happened. The arrow shows the sort in use, and Echo remembers it.
    **Between the steps** and **The whole update** always stay at the bottom. The column that says how long
    something took is called **Time**, and each heading sits right over its numbers.
  - A failed update is timed too, up to the step that failed, when the database can still be reached.
  - Updates are timed from the second update after Echo 1.49.0 arrives: the first one still runs the old
    update steps.
- **Start with Windows** (since 12/08/2026, Story 7012). Whether Echo starts when you sign in to Windows,
  and how the last start went. See *Starting with Windows*.
- **Page themes.** Opens the Page Themes window (see *Page themes*), or resets every page to Default.
- **Daily Work files** (since 12/04/2026, Story 6949). This sets the **Daily Work files folder**, where
  the files you add to a story's Files tab are saved. Give a whole folder, like `D:\Work\Daily Work Files`,
  and tap **Save**.
  - It must be a folder on a drive of this computer. A network share (\\server\share) is refused (since 12/10/2026,
    Story 7063, for safety).
  - Echo makes the folder if it is missing, then writes a small note file there
    (`echo-daily-work-files.txt`) to prove it can.
  - If it cannot, nothing changes and Echo says which folder it could not use.
  - Files already saved stay where they are and still open. New files go to the new folder.
  - Leave the box blank to go back to the default, a `DailyWork` folder inside Echo's files folder. The
    installer's `echo.dailywork.files.path` setting can change that default.
- **About Echo.** The version, the release it is running, how long it has been running, the
  database it uses, and the folder that holds its files.

</details>
