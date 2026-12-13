SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewFileFiling_SetImportant') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewFileFiling_SetImportant
GO
CREATE PROCEDURE dbo.stp_ReviewFileFiling_SetImportant
    @prmReviewID INT,
    @prmReviewFileID  INT,
    @prmIsImportant      BIT,
    @prmModifiedBy       NVARCHAR(100) = NULL
AS

/*

Story 6949: flag or unflag one review file Important, keeping its category and document date. The file must
be on @prmReviewID. Returns RowsAffected (0 = not that review's file).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_ReviewFileFiling_SetImportant 1, 1, 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFileFiling_SetImportant onto Review's own tables).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

IF NOT EXISTS (SELECT 1 FROM dbo.ReviewFile WHERE ReviewFileID = @prmReviewFileID AND ReviewID = @prmReviewID)
BEGIN SELECT 0 AS RowsAffected RETURN END

BEGIN TRAN
    IF EXISTS (SELECT 1 FROM dbo.ReviewFileFiling WHERE ReviewFileID = @prmReviewFileID)
        UPDATE dbo.ReviewFileFiling
        SET    IsImportant = ISNULL(@prmIsImportant, 0), ModifiedDate = GETDATE(), ModifiedBy = @prmModifiedBy
        WHERE  ReviewFileID = @prmReviewFileID
    ELSE
        INSERT INTO dbo.ReviewFileFiling (ReviewFileID, IsImportant, ModifiedBy)
        VALUES (@prmReviewFileID, ISNULL(@prmIsImportant, 0), @prmModifiedBy)
COMMIT

SELECT 1 AS RowsAffected

GO
