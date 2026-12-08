SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkNoteFile_ListForEntry') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkNoteFile_ListForEntry
GO
CREATE PROCEDURE dbo.stp_DailyWorkNoteFile_ListForEntry
    @prmDailyWorkEntryID INT
AS
/*
Story 7002: every note-to-file link on one story, with what a note needs to show the file (title, original name,
size) and what the Files tab needs to say which notes a file goes with (the note's label or first line, its day).

TEST
----
    EXEC dbo.stp_DailyWorkNoteFile_ListForEntry 1

VERSION HISTORY
Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-07  Felix        New (Story 7002, Echo Story 5653).
*/
SET NOCOUNT ON
SELECT nf.DailyWorkNoteID AS NoteID, nf.DailyWorkFileID AS FileID,
       f.FileTitle, f.OriginalFileName, f.FileSizeBytes,
       n.NoteDate, n.NoteLabel, LEFT(n.NoteText, 200) AS NoteStart,
       nf.CreatedDate
FROM   dbo.DailyWorkNoteFile nf
JOIN   dbo.DailyWorkNote n ON n.DailyWorkNoteID = nf.DailyWorkNoteID
JOIN   dbo.DailyWorkFile f ON f.DailyWorkFileID = nf.DailyWorkFileID
WHERE  n.DailyWorkEntryID = @prmDailyWorkEntryID
ORDER BY nf.DailyWorkNoteID, f.FileTitle
GO
