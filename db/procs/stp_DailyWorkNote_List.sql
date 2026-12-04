SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkNote_List') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkNote_List
GO
CREATE PROCEDURE dbo.stp_DailyWorkNote_List
    @prmDailyWorkEntryID INT
AS

/*

Story 6934 (Daily Work dated notes): one entry's notes with their full text, oldest day first
(the story reads top to bottom), for View and Edit.

TEST
----

    EXEC dbo.stp_DailyWorkNote_List @prmDailyWorkEntryID = 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-03  Felix        New (Story 6934).
2026-12-04  Felix        Story 6936: DailyWorkItemID and ItemTitle.

*/

SET NOCOUNT ON

SELECT n.DailyWorkNoteID, n.DailyWorkEntryID, n.NoteDate, n.NoteText, CAST(0 AS BIT) AS NoteCut,
       n.CreatedBy, n.CreatedDate, n.ModifiedBy, n.ModifiedDate,
       n.DailyWorkItemID, i.ItemTitle,  -- Story 6936: the checklist item a note was written on (NULL = the story's own)
       n.NoteLabel                      -- Story 6949: its rolled-up line (NULL = the page shows the first line)
FROM   dbo.DailyWorkNote n
LEFT JOIN dbo.DailyWorkItem i ON i.DailyWorkItemID = n.DailyWorkItemID
WHERE  n.DailyWorkEntryID = @prmDailyWorkEntryID
ORDER BY n.NoteDate, n.DailyWorkNoteID

GO
