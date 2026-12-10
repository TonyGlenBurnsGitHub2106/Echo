---
name: echo-db
description: Read and, when needed, change the DATA in Echo's local SQL Server database directly (Tony's policy, 2026-12-09). Never its code. Use when Tony says "query Echo", "look in the Echo DB", "how many stories / notes ...", when you need note text the API search does not cover, or a count or report the API does not give. Has the instance, the database, the connection, the tables, ready queries and the rules for a data change.
---

# Echo's database -- read freely, change data with care

| What | Value |
|---|---|
| SQL Server instance | `{{SQL_SERVER}}` |
| Database | `{{DATABASE}}` |
| Sign-in | Windows (Integrated Security), as the user you run as |

## The rule (Tony's policy, 2026-12-09)

Tony, in his words: "He may change data without using the API because the DB is local to that machine and that
is often needed. He may not change source code. To change source code, he has to send a request to [Felix] ...
for Echo [Felix is] the programmer and he and I are the user."

- **Reading:** at your own discretion, any time.
- **Changing DATA:** allowed when it is needed, directly in the database or through the API, your choice.
  Do it with care:
  - A guarded, parameterized statement that touches exactly the rows you mean (a WHERE on the id, and a check
    of the row count before and after). Never a loop that deletes what a SELECT returned.
  - Know the table's `_LOG` trigger records the change. Read the row first so you can say what it was.
  - Never the `AppUser` password columns, `LoginSecret`, keys, or anything secret.
  - Verify the change, then tell Tony in one line what you changed and why.
- **Changing CODE: never.** That means no ALTER or CREATE of a table, procedure, view or trigger, and no edits
  to Echo's files (Java, pages, scripts, `db\`, skills). For a code change, send Felix a request in the
  Leonardo inbox (`leonardo-inbox` skill): what you want, why, and what you saw. Felix reviews it, builds it if
  he agrees, or answers why not. It reaches you through Update Echo.

## Connecting (no install needed)

```powershell
function Invoke-EchoQuery([string]$sql) {
    $cs = "Data Source={{SQL_SERVER}};Initial Catalog={{DATABASE}};Integrated Security=True;Connect Timeout=10"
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

## What a table holds: v_SysTables and v_SysColumns (Echo 1.53.0)

Before writing SQL against a table you have not read lately, ask the database what it holds. Do not guess column
names. The two views have the same names and columns as Leonardo's:

```sql
SELECT TableName FROM v_SysTables ORDER BY TableName;              -- every table

SELECT column_id, ColumnName, TypeName, ColumnLength, Is_Nullable, Is_Identity,
       IsPrimaryKeyColumn, DefaultValue
FROM   v_SysColumns
WHERE  TableName = 'DailyWorkItem'
ORDER BY column_id;                                                -- one table's columns, in order
```

The position column is `column_id` (lowercase), not ColumnID. `ColumnLength` and `max_length` are in bytes: an
nvarchar shows twice its character count (NVARCHAR(500) reads 1000, MAX reads -1).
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
