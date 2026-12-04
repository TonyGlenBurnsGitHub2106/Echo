SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkFile_Get') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkFile_Get
GO
CREATE PROCEDURE dbo.stp_DailyWorkFile_Get
    @prmDailyWorkFileID INT
AS

/*

Story 6949: one Daily Work file, whole (notes too), with where its bytes are and its story's title.

TEST
----

    EXEC dbo.stp_DailyWorkFile_Get 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).

*/

SET NOCOUNT ON

SELECT  f.DailyWorkFileID, f.DailyWorkEntryID, f.FileTitle, f.OriginalFileName, f.StoredFolder, f.StoredFileName, f.ContentType,
        f.FileSizeBytes, f.FileNotes, f.CurrentVersionNumber, f.UploadedBy, f.CreatedBy, f.CreatedDate, f.ModifiedBy, f.ModifiedDate,
        ISNULL(NULLIF(LTRIM(RTRIM(e.Title)), N''), N'W-' + CAST(e.DailyWorkEntryID AS NVARCHAR(12))) AS EntryTitle
FROM    dbo.DailyWorkFile f
        INNER JOIN dbo.DailyWorkEntry e ON e.DailyWorkEntryID = f.DailyWorkEntryID
WHERE   f.DailyWorkFileID = @prmDailyWorkFileID

GO
