SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewFinding_SetStatus') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewFinding_SetStatus
GO
CREATE PROCEDURE dbo.stp_ReviewFinding_SetStatus
    @prmReviewFindingID INT,
    @prmStatusCode      VARCHAR(20),
    @prmUser            NVARCHAR(100)
AS

/*

TEST
----

    BEGIN TRAN; EXEC stp_ReviewFinding_SetStatus 1, 'fixed', N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): one tap on a finding's status: open, fixed, won't fix or
                         disputed. A carried row is refused (its copy in the next round is the live one). Rewrites the
                         round's Daily Work note. Returns RowsAffected.

*/

SET NOCOUNT ON

DECLARE @st VARCHAR(20) = LOWER(LTRIM(RTRIM(ISNULL(@prmStatusCode, ''))))
DECLARE @was VARCHAR(20), @round INT, @reviewID INT
SELECT @was = StatusCode, @round = ReviewRoundID, @reviewID = ReviewID FROM dbo.ReviewFinding WHERE ReviewFindingID = @prmReviewFindingID

IF @was IS NULL BEGIN RAISERROR('That finding is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF @was = 'carried' BEGIN RAISERROR('That finding was carried into the next round. Change it there. Nothing was saved.', 16, 1) RETURN END
IF @st NOT IN ('open', 'fixed', 'wontfix', 'disputed')
BEGIN RAISERROR('A finding is open, fixed, won''t fix or disputed. Nothing was saved.', 16, 1) RETURN END

DECLARE @n INT
SET XACT_ABORT ON
BEGIN TRANSACTION
    UPDATE dbo.ReviewFinding SET StatusCode = @st, ModifiedBy = @prmUser, ModifiedDate = GETDATE() WHERE ReviewFindingID = @prmReviewFindingID
    SET @n = @@ROWCOUNT
    UPDATE dbo.Review SET ModifiedBy = @prmUser, ModifiedDate = GETDATE() WHERE ReviewID = @reviewID
    EXEC dbo.stp_ReviewRound_WriteStoryNote @round, @prmUser
COMMIT TRANSACTION

SELECT @n AS RowsAffected

GO
