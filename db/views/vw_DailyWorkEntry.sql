SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.vw_DailyWorkEntry') IS NOT NULL DROP VIEW dbo.vw_DailyWorkEntry
GO
/*

View vw_DailyWorkEntry (Story 6852, Daily Work): one row per entry with its team and kind
names, and its contacts and links folded into one column each, so a list is one query.

  ContactList  "id:name" items separated by a TAB, in the order they were picked (a tab is legal
               in FOR XML; the save procs keep tabs out of names and links)
  LinkList     the URLs separated by a TAB, in the order they were typed
  Notes        the full notes -- list procs must NOT return it (they read NotesPreview). Since Story 6934
               the dated notes live in DailyWorkNote; this column is the old single note, kept.
  LinkNameList the link names, TAB-separated and aligned with LinkList (an empty name stays empty)
  NoteCount, LastNoteDate, LastActivity   the dated notes: how many, the newest note's day, and the
               later of that day and the entry's own date (what the Stories view sorts by)

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-11-25  Felix        New (Story 6852).
2026-12-03  Felix        Story 6933: Title.
2026-12-03  Felix        Story 6934: LinkNameList, NoteCount, LastNoteDate, LastActivity.
2026-12-04  Felix        Story 6936: ResolvedDate, Resolution, ItemCount, ItemOpenCount (the checklist, any depth).
2026-12-04  Felix        Story 6947: TodoRank (the To Do tab's standing order).
2026-12-04  Felix        Story 6949: ItemOpenCount counts every item not done or skipped.
2026-12-14  Felix        Story 7094: AssigneeContactID, AssigneeName.
2026-12-15  Felix        Leonardo Story 7101: StatusCode, IsDeleted, DeletedOn, DeletedBy (every row; callers hide deleted ones).

*/
CREATE VIEW dbo.vw_DailyWorkEntry
AS
SELECT e.DailyWorkEntryID,
       e.WorkDate,
       e.WorkDone,
       e.Title,
       e.StoryRef,
       e.TeamID,
       t.TeamName,
       e.DailyWorkKindID,
       k.KindName,
       e.MinutesSpent,
       e.IsFollowUp,
       e.Notes,
       CAST(LEFT(e.Notes, 300) AS NVARCHAR(300)) AS NotesPreview,
       CAST(CASE WHEN LEN(ISNULL(e.Notes, N'')) > 300 THEN 1 ELSE 0 END AS BIT) AS NotesCut,
       e.CreatedBy,
       e.CreatedDate,
       e.ModifiedBy,
       e.ModifiedDate,
       e.ResolvedDate,
       e.Resolution,
       e.TodoRank,
       e.AssigneeContactID,
       e.StatusCode, e.IsDeleted, e.DeletedOn, e.DeletedBy,   -- Leonardo Story 7101
       a.ContactName AS AssigneeName,
       ISNULL(isum.ItemCount, 0) AS ItemCount,
       ISNULL(isum.ItemOpenCount, 0) AS ItemOpenCount,
       STUFF((SELECT NCHAR(9) + CAST(c.ContactID AS NVARCHAR(12)) + N':' + c.ContactName
              FROM   dbo.DailyWorkEntryContact x
              JOIN   dbo.Contact c ON c.ContactID = x.ContactID
              WHERE  x.DailyWorkEntryID = e.DailyWorkEntryID
              ORDER BY x.SortOrder, x.DailyWorkEntryContactID
              FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1, 1, N'') AS ContactList,
       STUFF((SELECT NCHAR(9) + l.LinkUrl
              FROM   dbo.DailyWorkEntryLink l
              WHERE  l.DailyWorkEntryID = e.DailyWorkEntryID
              ORDER BY l.SortOrder, l.DailyWorkEntryLinkID
              FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1, 1, N'') AS LinkList,
       STUFF((SELECT NCHAR(9) + ISNULL(l.LinkName, N'')
              FROM   dbo.DailyWorkEntryLink l
              WHERE  l.DailyWorkEntryID = e.DailyWorkEntryID
              ORDER BY l.SortOrder, l.DailyWorkEntryLinkID
              FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1, 1, N'') AS LinkNameList,
       ISNULL(ns.NoteCount, 0) AS NoteCount,
       ns.LastNoteDate,
       CASE WHEN ns.LastNoteDate IS NOT NULL AND CAST(ns.LastNoteDate AS DATETIME) > e.WorkDate
            THEN CAST(ns.LastNoteDate AS DATETIME) ELSE e.WorkDate END AS LastActivity
FROM   dbo.DailyWorkEntry e
OUTER APPLY (SELECT COUNT(*) AS NoteCount, MAX(n.NoteDate) AS LastNoteDate
             FROM dbo.DailyWorkNote n WHERE n.DailyWorkEntryID = e.DailyWorkEntryID) ns
OUTER APPLY (SELECT COUNT(*) AS ItemCount, SUM(CASE WHEN i.StatusCode NOT IN ('done', 'skipped') THEN 1 ELSE 0 END) AS ItemOpenCount
             FROM dbo.DailyWorkItem i WHERE i.DailyWorkEntryID = e.DailyWorkEntryID) isum
LEFT JOIN dbo.Team t          ON t.TeamID = e.TeamID
LEFT JOIN dbo.DailyWorkKind k ON k.DailyWorkKindID = e.DailyWorkKindID
LEFT JOIN dbo.Contact a       ON a.ContactID = e.AssigneeContactID   -- Story 7094

GO
