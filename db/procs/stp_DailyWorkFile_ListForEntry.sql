SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkFile_ListForEntry') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkFile_ListForEntry
GO
CREATE PROCEDURE dbo.stp_DailyWorkFile_ListForEntry
    @prmDailyWorkEntryID INT
AS

/*

Story 6949: every file of one Daily Work story, newest first, whole (the print of the Files tab, and the bytes to
move to the trash when the story is deleted).

TEST
----

    EXEC dbo.stp_DailyWorkFile_ListForEntry 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).

*/

SET NOCOUNT ON

SELECT  f.DailyWorkFileID, f.DailyWorkEntryID, f.FileTitle, f.OriginalFileName, f.StoredFolder, f.StoredFileName, f.ContentType,
        f.FileSizeBytes, f.FileNotes, f.CurrentVersionNumber, f.UploadedBy, f.CreatedBy, f.CreatedDate, f.ModifiedBy, f.ModifiedDate,
        ISNULL(NULLIF(LTRIM(RTRIM(e.Title)), N''), N'W-' + CAST(e.DailyWorkEntryID AS NVARCHAR(12))) AS EntryTitle,
        fl.DailyWorkFileCategoryID AS FileCategoryID, c.CategoryName, fl.DocumentDate, ISNULL(fl.IsImportant, CAST(0 AS BIT)) AS IsImportant
FROM    dbo.DailyWorkFile f
        INNER JOIN dbo.DailyWorkEntry e        ON e.DailyWorkEntryID = f.DailyWorkEntryID
        LEFT JOIN dbo.DailyWorkFileFiling fl   ON fl.DailyWorkFileID = f.DailyWorkFileID
        LEFT JOIN dbo.DailyWorkFileCategory c  ON c.DailyWorkFileCategoryID = fl.DailyWorkFileCategoryID
WHERE   f.DailyWorkEntryID = @prmDailyWorkEntryID
ORDER BY f.CreatedDate DESC, f.DailyWorkFileID DESC

GO
