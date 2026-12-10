SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewFinding_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewFinding_Delete
GO
CREATE PROCEDURE dbo.stp_ReviewFinding_Delete
    @prmReviewFindingID INT,
    @prmUser            NVARCHAR(100)
AS

/*

TEST
----

    BEGIN TRAN; EXEC stp_ReviewFinding_Delete 1, N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): delete one finding (the page asks first; the row stays in
                         ReviewFinding_LOG). A carried row is refused: delete its live copy in the later round, and the
                         carried row goes back to what it said. Rewrites the round's Daily Work note.
                         Returns RowsAffected.

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @was VARCHAR(20), @round INT, @from INT
SELECT @was = StatusCode, @round = ReviewRoundID, @from = CarriedFromFindingID FROM dbo.ReviewFinding WHERE ReviewFindingID = @prmReviewFindingID
IF @was IS NULL BEGIN SELECT 0 AS RowsAffected RETURN END
IF @was = 'carried' BEGIN RAISERROR('That finding was carried into the next round. Delete it there. Nothing was deleted.', 16, 1) RETURN END

DECLARE @n INT
BEGIN TRANSACTION
    DELETE FROM dbo.ReviewFinding WHERE ReviewFindingID = @prmReviewFindingID
    SET @n = @@ROWCOUNT
    IF @from IS NOT NULL
        UPDATE dbo.ReviewFinding
        SET    StatusCode = ISNULL(PriorStatusCode, 'open'), PriorStatusCode = NULL, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
        WHERE  ReviewFindingID = @from AND StatusCode = 'carried'
    EXEC dbo.stp_ReviewRound_WriteStoryNote @round, @prmUser
COMMIT TRANSACTION

SELECT @n AS RowsAffected

GO
