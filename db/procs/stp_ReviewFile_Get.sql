SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewFile_Get') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewFile_Get
GO
CREATE PROCEDURE dbo.stp_ReviewFile_Get
    @prmReviewFileID INT
AS

/*

Story 6949: one review file, whole (notes too), with where its bytes are and its review's title.

TEST
----

    EXEC dbo.stp_ReviewFile_Get 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFile_Get onto Review's own tables).

*/

SET NOCOUNT ON

SELECT  f.ReviewFileID, f.ReviewID, f.FileTitle, f.OriginalFileName, f.StoredFolder, f.StoredFileName, f.ContentType,
        f.FileSizeBytes, f.FileNotes, f.CurrentVersionNumber, f.UploadedBy, f.CreatedBy, f.CreatedDate, f.ModifiedBy, f.ModifiedDate,
        ISNULL(NULLIF(LTRIM(RTRIM(e.Title)), N''), N'R-' + CAST(e.ReviewID AS NVARCHAR(12))) AS EntryTitle
FROM    dbo.ReviewFile f
        INNER JOIN dbo.Review e ON e.ReviewID = f.ReviewID
WHERE   f.ReviewFileID = @prmReviewFileID

GO
