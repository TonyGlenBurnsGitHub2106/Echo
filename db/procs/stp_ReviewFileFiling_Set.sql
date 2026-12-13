SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewFileFiling_Set') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewFileFiling_Set
GO
CREATE PROCEDURE dbo.stp_ReviewFileFiling_Set
    @prmReviewID     INT,
    @prmReviewFileID      INT,
    @prmReviewFileCategoryID INT       = NULL,   -- NULL or 0 = Staging
    @prmDocumentDate         DATE          = NULL,
    @prmIsImportant          BIT           = 0,
    @prmModifiedBy           NVARCHAR(100) = NULL
AS

/*

Story 6949: set everything the review's Files tab organizes about one file -- its category (NULL / 0 = Staging),
its document date and Important. The file must belong to @prmReviewID. One row per file (unique index),
so a repeat updates, never doubles. Returns the filing row, or no row when the file is not on that review.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_ReviewFileFiling_Set 1, 1, 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFileFiling_Set onto Review's own tables).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @cat INT = NULLIF(ISNULL(@prmReviewFileCategoryID, 0), 0)

IF NOT EXISTS (SELECT 1 FROM dbo.ReviewFile WHERE ReviewFileID = @prmReviewFileID AND ReviewID = @prmReviewID)
BEGIN
    SELECT TOP 0 ReviewFileID, ReviewFileCategoryID AS FileCategoryID, DocumentDate, IsImportant, FiledDate FROM dbo.ReviewFileFiling
    RETURN
END
IF @cat IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.ReviewFileCategory WHERE ReviewFileCategoryID = @cat)
BEGIN RAISERROR('That category does not exist. Nothing was saved.', 16, 1) RETURN END

BEGIN TRAN
    IF EXISTS (SELECT 1 FROM dbo.ReviewFileFiling WHERE ReviewFileID = @prmReviewFileID)
        UPDATE dbo.ReviewFileFiling
        SET    FiledDate = CASE WHEN @cat IS NULL THEN NULL
                                WHEN ISNULL(ReviewFileCategoryID, 0) <> @cat THEN GETDATE()
                                ELSE FiledDate END,
               ReviewFileCategoryID = @cat,
               DocumentDate = @prmDocumentDate,
               IsImportant  = ISNULL(@prmIsImportant, 0),
               ModifiedDate = GETDATE(),
               ModifiedBy   = @prmModifiedBy
        WHERE  ReviewFileID = @prmReviewFileID
    ELSE
        INSERT INTO dbo.ReviewFileFiling (ReviewFileID, ReviewFileCategoryID, DocumentDate, IsImportant, FiledDate, ModifiedBy)
        VALUES (@prmReviewFileID, @cat, @prmDocumentDate, ISNULL(@prmIsImportant, 0),
                CASE WHEN @cat IS NULL THEN NULL ELSE GETDATE() END, @prmModifiedBy)
COMMIT

SELECT ReviewFileID, ReviewFileCategoryID AS FileCategoryID, DocumentDate, IsImportant, FiledDate
FROM   dbo.ReviewFileFiling
WHERE  ReviewFileID = @prmReviewFileID

GO
