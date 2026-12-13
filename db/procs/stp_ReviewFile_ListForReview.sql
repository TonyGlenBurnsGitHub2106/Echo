SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewFile_ListForReview') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewFile_ListForReview
GO
CREATE PROCEDURE dbo.stp_ReviewFile_ListForReview
    @prmReviewID INT
AS

/*

Story 6949: every file of one review, newest first, whole (the print of the Files tab, and the bytes to
move to the trash when the review is deleted).

TEST
----

    EXEC dbo.stp_ReviewFile_ListForReview 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFile_ListForEntry onto Review's own tables).

*/

SET NOCOUNT ON

SELECT  f.ReviewFileID, f.ReviewID, f.FileTitle, f.OriginalFileName, f.StoredFolder, f.StoredFileName, f.ContentType,
        f.FileSizeBytes, f.FileNotes, f.CurrentVersionNumber, f.UploadedBy, f.CreatedBy, f.CreatedDate, f.ModifiedBy, f.ModifiedDate,
        ISNULL(NULLIF(LTRIM(RTRIM(e.Title)), N''), N'R-' + CAST(e.ReviewID AS NVARCHAR(12))) AS EntryTitle,
        fl.ReviewFileCategoryID AS FileCategoryID, c.CategoryName, fl.DocumentDate, ISNULL(fl.IsImportant, CAST(0 AS BIT)) AS IsImportant
FROM    dbo.ReviewFile f
        INNER JOIN dbo.Review e        ON e.ReviewID = f.ReviewID
        LEFT JOIN dbo.ReviewFileFiling fl   ON fl.ReviewFileID = f.ReviewFileID
        LEFT JOIN dbo.ReviewFileCategory c  ON c.ReviewFileCategoryID = fl.ReviewFileCategoryID
WHERE   f.ReviewID = @prmReviewID
ORDER BY f.CreatedDate DESC, f.ReviewFileID DESC

GO
