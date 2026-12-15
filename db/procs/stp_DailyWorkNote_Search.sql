SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkNote_Search') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkNote_Search
GO
CREATE PROCEDURE dbo.stp_DailyWorkNote_Search
    @prmFromDate DATE          = NULL,   -- a note's day on or after
    @prmToDate   DATE          = NULL,   -- on or before
    @prmEntryIDs VARCHAR(8000) = NULL,   -- "12,7,30": only these entries (NULL = any)
    @prmTop      INT           = 2000
AS

/*

Story 6934 (Daily Work dated notes): the notes for the Days view and for Print -- the notes in a span
of days, or every note of the listed entries. A list read: the text comes back cut to its first
2000 characters (NoteText, with NoteCut = 1 when there was more); the full note is read by
stp_DailyWorkNote_List. Oldest first within an entry.

TEST
----

    EXEC dbo.stp_DailyWorkNote_Search @prmFromDate = '20261201', @prmToDate = '20261207'

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-03  Felix        New (Story 6934).
2026-12-04  Felix        Story 6936: DailyWorkItemID and ItemTitle.
2026-12-15  Felix        Leonardo Story 7101: a span search leaves out deleted stories' notes.

*/

SET NOCOUNT ON

DECLARE @top INT = CASE WHEN ISNULL(@prmTop, 0) BETWEEN 1 AND 5000 THEN @prmTop ELSE 2000 END

DECLARE @ids TABLE (ID INT PRIMARY KEY)
INSERT INTO @ids (ID)
SELECT DISTINCT CAST(LTRIM(RTRIM(items)) AS INT)
FROM   dbo.Split(ISNULL(@prmEntryIDs, ''), ',')
WHERE  LTRIM(RTRIM(items)) <> '' AND LTRIM(RTRIM(items)) NOT LIKE '%[^0-9]%' AND LEN(LTRIM(RTRIM(items))) <= 9

DECLARE @anyIds BIT = CASE WHEN EXISTS (SELECT 1 FROM @ids) THEN 1 ELSE 0 END

SELECT TOP (@top)
       n.DailyWorkNoteID, n.DailyWorkEntryID, n.NoteDate,
       CAST(LEFT(n.NoteText, 2000) AS NVARCHAR(2000)) AS NoteText,
       CAST(CASE WHEN LEN(n.NoteText) > 2000 THEN 1 ELSE 0 END AS BIT) AS NoteCut,
       n.CreatedBy, n.CreatedDate, n.ModifiedBy, n.ModifiedDate,
       n.DailyWorkItemID, i.ItemTitle,  -- Story 6936: the checklist item a note was written on (NULL = the story's own)
       n.NoteLabel                      -- Story 6949: its rolled-up line (NULL = the page shows the first line)
FROM   dbo.DailyWorkNote n
LEFT JOIN dbo.DailyWorkItem i ON i.DailyWorkItemID = n.DailyWorkItemID
WHERE  (@prmFromDate IS NULL OR n.NoteDate >= @prmFromDate)
  AND  (@prmToDate IS NULL OR n.NoteDate <= @prmToDate)
  AND  (@anyIds = 0 OR n.DailyWorkEntryID IN (SELECT ID FROM @ids))
  -- Leonardo Story 7101: a span search (no stories named) leaves out the notes of deleted stories; named ones are answered
  AND  (@anyIds = 1 OR NOT EXISTS (SELECT 1 FROM dbo.DailyWorkEntry e WHERE e.DailyWorkEntryID = n.DailyWorkEntryID AND e.IsDeleted = 1))
ORDER BY n.NoteDate DESC, n.DailyWorkEntryID, n.DailyWorkNoteID

GO
