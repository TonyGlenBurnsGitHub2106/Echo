SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewFileCategory_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewFileCategory_Delete
GO
CREATE PROCEDURE dbo.stp_ReviewFileCategory_Delete
    @prmReviewFileCategoryID INT
AS

/*

Story 6949: delete one review file category. Every file filed under it goes back to Staging; no file is lost.
Returns FilesReturned.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_ReviewFileCategory_Delete 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFileCategory_Delete onto Review's own tables).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @returned INT = 0
BEGIN TRAN
    UPDATE dbo.ReviewFileFiling
    SET    ReviewFileCategoryID = NULL, FiledDate = NULL, ModifiedDate = GETDATE()
    WHERE  ReviewFileCategoryID = @prmReviewFileCategoryID
    SET @returned = @@ROWCOUNT
    DELETE FROM dbo.ReviewFileCategory WHERE ReviewFileCategoryID = @prmReviewFileCategoryID
COMMIT

SELECT @returned AS FilesReturned

GO
