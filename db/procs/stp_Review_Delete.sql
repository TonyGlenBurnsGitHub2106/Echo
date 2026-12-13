SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_Review_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_Review_Delete
GO
CREATE PROCEDURE dbo.stp_Review_Delete
    @prmReviewID INT
AS

/*

TEST
----

    BEGIN TRAN; EXEC stp_Review_Delete 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): delete a review with its rounds, findings and links (the page
                         asks twice first; every row stays in its _LOG table). Notes it left on a Daily Work story stay:
                         they are that story's record of the work. Returns RowsAffected (the review: 1 or 0).
12/13/2026  Felix        Story 7091: its files go too (filing and earlier versions first; ReviewController moves
                         the bytes to the trash folder after).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

IF NOT EXISTS (SELECT 1 FROM dbo.Review WHERE ReviewID = @prmReviewID)
BEGIN
    SELECT 0 AS RowsAffected
    RETURN
END

DECLARE @n INT
BEGIN TRANSACTION
    DELETE FROM dbo.ReviewFinding WHERE ReviewID = @prmReviewID
    DELETE FROM dbo.ReviewRound WHERE ReviewID = @prmReviewID
    DELETE FROM dbo.ReviewLink WHERE ReviewID = @prmReviewID
    -- Story 7091: its files (filing and earlier versions first; the bytes are moved by ReviewController)
    DELETE fl FROM dbo.ReviewFileFiling fl INNER JOIN dbo.ReviewFile f ON f.ReviewFileID = fl.ReviewFileID WHERE f.ReviewID = @prmReviewID
    DELETE v FROM dbo.ReviewFileVersion v INNER JOIN dbo.ReviewFile f ON f.ReviewFileID = v.ReviewFileID WHERE f.ReviewID = @prmReviewID
    DELETE FROM dbo.ReviewFile WHERE ReviewID = @prmReviewID
    DELETE FROM dbo.Review WHERE ReviewID = @prmReviewID
    SET @n = @@ROWCOUNT
COMMIT TRANSACTION

SELECT @n AS RowsAffected

GO
