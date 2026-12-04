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

*/

SET NOCOUNT ON

SELECT n.DailyWorkNoteID, n.DailyWorkEntryID, n.NoteDate, n.NoteText, CAST(0 AS BIT) AS NoteCut,
       n.CreatedBy, n.CreatedDate, n.ModifiedBy, n.ModifiedDate
FROM   dbo.DailyWorkNote n
WHERE  n.DailyWorkEntryID = @prmDailyWorkEntryID
ORDER BY n.NoteDate, n.DailyWorkNoteID

GO
