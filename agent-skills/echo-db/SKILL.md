---
name: echo-db
description: Read Echo's local SQL Server database directly, read only, at your own discretion. Use when Tony says "query Echo", "look in the Echo DB", "how many stories / notes ...", when you need note text the API search does not cover, or a count or report the API does not give. Has the instance, the database, the connection, the tables and ready queries. Never writes.
---

# Echo's database -- read only

| What | Value |
|---|---|
| SQL Server instance | `{{SQL_SERVER}}` |
| Database | `{{DATABASE}}` |
| Sign-in | Windows (Integrated Security), as the user you run as |

## The rule

**SELECT only.** No INSERT, UPDATE, DELETE, MERGE, EXEC of a save / delete proc, DDL, or temp-table tricks
that write. Every change goes through Echo's API (`echo-daily-work`, `echo-solutions`), so the save rules,
the checks and the `_LOG` change history stay whole. If the database is the only way to fix something, stop
and tell Tony what and why. Never read or show the `AppUser` password columns or `LoginSecret`.

## Connecting (no install needed)

```powershell
function Invoke-EchoQuery([string]$sql) {
    $cs = "Data Source={{SQL_SERVER}};Initial Catalog={{DATABASE}};Integrated Security=True;ApplicationIntent=ReadOnly;Connect Timeout=10"
    $c = New-Object System.Data.SqlClient.SqlConnection($cs); $c.Open()
    try {
        $cmd = $c.CreateCommand(); $cmd.CommandText = $sql; $cmd.CommandTimeout = 60
        $t = New-Object System.Data.DataTable; $t.Load($cmd.ExecuteReader()); $t
    } finally { $c.Close() }
}
Invoke-EchoQuery "SELECT TOP 5 DailyWorkEntryID, Title FROM dbo.DailyWorkEntry ORDER BY DailyWorkEntryID DESC" | Format-Table
```

For a value Tony typed (a search word), use a parameter (`$cmd.Parameters.AddWithValue('@q', "%$word%")`),
never paste it into the SQL text.

## Daily Work tables

| Table / view | Holds | Key columns |
|---|---|---|
| `vw_DailyWorkEntry` | one row per story, with names folded in | DailyWorkEntryID (= W number), Title, WorkDone, StoryRef, TeamName, KindName, ContactList, ResolvedDate, Resolution, NoteCount, LastNoteDate, ItemCount, ItemOpenCount, LastActivity |
| `DailyWorkEntry` | the story | DailyWorkEntryID, WorkDate (started), Title, WorkDone, StoryRef, TeamID, DailyWorkKindID, IsFollowUp, ResolvedDate, Resolution, TodoRank |
| `DailyWorkNote` | dated notes | DailyWorkNoteID, DailyWorkEntryID, NoteDate, NoteText (Markdown), NoteLabel, DailyWorkItemID (set = a note on an action item) |
| `DailyWorkItem` | action items | DailyWorkItemID, DailyWorkEntryID, ParentItemID, ItemTitle, StatusCode, DueDate, CompletedDate, Priority |
| `DailyWorkEntryContact` / `Contact` | Who for | DailyWorkEntryID, ContactID / ContactName, TeamID |
| `Team`, `DailyWorkKind` | lookups | TeamName, KindName |
| `DailyWorkEntryLink` | links | LinkUrl, LinkName |
| `DailyWorkFile` | files on a story | FileTitle, FileNotes |

`ContactList` in the view is "id:name" pairs separated by a TAB.

## Solutions tables

`Solution` (SolutionName, SolutionAlias, StatusSummary, IsArchived), `SolutionProject` (ProjectName),
`SolutionProjectItem` (ItemTitle, ItemDetail, SolutionStatusID, ParentItemID, DueDate, CompletedDate),
`SolutionNote` (NoteTitle; its text is `SolutionNoteVersion.NoteBody` at `CurrentVersionNumber`), the log in
`SolutionLog` (LogText, LogDate).
For anything about Solutions, prefer the API: it knows what is shared with you.

## Ready queries

```sql
-- every note that mentions a word, newest first, with its story
SELECT n.NoteDate, e.DailyWorkEntryID AS W, e.Title, n.NoteLabel, n.NoteText
FROM dbo.DailyWorkNote n JOIN dbo.DailyWorkEntry e ON e.DailyWorkEntryID = n.DailyWorkEntryID
WHERE n.NoteText LIKE @q OR n.NoteLabel LIKE @q OR e.Title LIKE @q
ORDER BY n.NoteDate DESC, n.DailyWorkNoteID DESC;

-- what Tony did on one day (notes, by story)
SELECT e.DailyWorkEntryID AS W, e.Title, n.NoteLabel, n.NoteText
FROM dbo.DailyWorkNote n JOIN dbo.DailyWorkEntry e ON e.DailyWorkEntryID = n.DailyWorkEntryID
WHERE n.NoteDate = '20261207' ORDER BY e.DailyWorkEntryID, n.DailyWorkNoteID;

-- open stories, most recently touched first
SELECT DailyWorkEntryID AS W, Title, TeamName, KindName, NoteCount, ItemOpenCount, LastActivity
FROM dbo.vw_DailyWorkEntry WHERE ResolvedDate IS NULL ORDER BY LastActivity DESC;
```

Write dates as `'yyyymmdd'` (style 112). The old SQL Server here can swap day and month on `'yyyy-mm-dd'`.
