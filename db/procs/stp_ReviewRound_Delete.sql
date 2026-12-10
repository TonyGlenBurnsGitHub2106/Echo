SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewRound_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewRound_Delete
GO
CREATE PROCEDURE dbo.stp_ReviewRound_Delete
    @prmReviewRoundID INT,
    @prmUser          NVARCHAR(100)
AS

/*

TEST
----

    BEGIN TRAN; EXEC stp_ReviewRound_Delete 2, N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): delete a review's LAST round (an earlier one would leave a gap
                         in the cycle) with its findings. The findings it carried in go back to what they said before
                         (PriorStatusCode) in the round before. Its note on the Daily Work story goes too, so the reports
                         do not count work that is gone. Returns RowsAffected.

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @reviewID INT, @no INT, @noteID INT
SELECT @reviewID = ReviewID, @no = RoundNumber, @noteID = DailyWorkNoteID FROM dbo.ReviewRound WHERE ReviewRoundID = @prmReviewRoundID
IF @reviewID IS NULL BEGIN SELECT 0 AS RowsAffected RETURN END
IF EXISTS (SELECT 1 FROM dbo.ReviewRound WHERE ReviewID = @reviewID AND RoundNumber > @no)
BEGIN RAISERROR('Only the last round can be deleted. Nothing was deleted.', 16, 1) RETURN END

DECLARE @n INT
BEGIN TRANSACTION
    UPDATE p
    SET    p.StatusCode = ISNULL(p.PriorStatusCode, 'open'), p.PriorStatusCode = NULL, p.ModifiedBy = @prmUser, p.ModifiedDate = GETDATE()
    FROM   dbo.ReviewFinding p
    JOIN   dbo.ReviewFinding c ON c.CarriedFromFindingID = p.ReviewFindingID
    WHERE  c.ReviewRoundID = @prmReviewRoundID AND p.StatusCode = 'carried'

    DELETE FROM dbo.ReviewFinding WHERE ReviewRoundID = @prmReviewRoundID
    DELETE FROM dbo.ReviewRound WHERE ReviewRoundID = @prmReviewRoundID
    SET @n = @@ROWCOUNT
    IF @noteID IS NOT NULL
    BEGIN
        DELETE FROM dbo.DailyWorkNoteFile WHERE DailyWorkNoteID = @noteID
        DELETE FROM dbo.DailyWorkNote WHERE DailyWorkNoteID = @noteID
    END
    UPDATE dbo.Review SET ModifiedBy = @prmUser, ModifiedDate = GETDATE() WHERE ReviewID = @reviewID
COMMIT TRANSACTION

SELECT @n AS RowsAffected

GO
