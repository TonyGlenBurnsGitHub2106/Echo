SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewRound_Start') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewRound_Start
GO
CREATE PROCEDURE dbo.stp_ReviewRound_Start
    @prmReviewID  INT,
    @prmRoundDate DATE,
    @prmSummary   NVARCHAR(MAX),
    @prmUser      NVARCHAR(100)
AS

/*

TEST
----

    BEGIN TRAN; EXEC stp_ReviewRound_Start 1, '20261209', N'## Overall', N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): start the next round (cycle) of a review. The last round's open
                         and disputed findings are carried in: each gets a copy in the new round (pointing back with
                         CarriedFromFindingID, the chain's first with OriginFindingID), and the old one is marked
                         carried (PriorStatusCode keeps what it said, so deleting the new round can put it back).
                         Refuses while the last round has no verdict, so a double tap cannot start two rounds.
                         A closed review is reopened. Praise is never carried and never counts as open: it needs no
                         answer. Returns the new round's id.

*/

SET NOCOUNT ON

IF NOT EXISTS (SELECT 1 FROM dbo.Review WHERE ReviewID = @prmReviewID)
BEGIN RAISERROR('That review is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF @prmRoundDate IS NULL
BEGIN RAISERROR('A round needs its day. Nothing was saved.', 16, 1) RETURN END

DECLARE @lastID INT, @lastNo INT, @lastVerdict VARCHAR(20)
SELECT TOP 1 @lastID = ReviewRoundID, @lastNo = RoundNumber, @lastVerdict = VerdictCode
FROM   dbo.ReviewRound WHERE ReviewID = @prmReviewID ORDER BY RoundNumber DESC

IF @lastID IS NOT NULL AND @lastVerdict IS NULL
BEGIN
    DECLARE @m NVARCHAR(300) = N'Round ' + CAST(@lastNo AS NVARCHAR(10)) + N' has no verdict yet. Give it one first. Nothing was saved.'
    RAISERROR(@m, 16, 1) RETURN
END

DECLARE @newID INT
SET XACT_ABORT ON
BEGIN TRY
    BEGIN TRANSACTION
    INSERT INTO dbo.ReviewRound (ReviewID, RoundNumber, RoundDate, Summary, CreatedBy)
    VALUES (@prmReviewID, ISNULL(@lastNo, 0) + 1, @prmRoundDate, NULLIF(LTRIM(RTRIM(ISNULL(@prmSummary, N''))), N''), @prmUser)
    SET @newID = CAST(SCOPE_IDENTITY() AS INT)

    IF @lastID IS NOT NULL
    BEGIN
        INSERT INTO dbo.ReviewFinding (ReviewID, ReviewRoundID, CarriedFromFindingID, OriginFindingID, SeverityCode, Location,
                                       WhatText, WhyText, AnswerText, StatusCode, SortOrder, CreatedBy)
        SELECT ReviewID, @newID, ReviewFindingID, ISNULL(OriginFindingID, ReviewFindingID), SeverityCode, Location,
               WhatText, WhyText, AnswerText, StatusCode, SortOrder, @prmUser
        FROM   dbo.ReviewFinding
        WHERE  ReviewRoundID = @lastID AND StatusCode IN ('open', 'disputed') AND SeverityCode <> 'praise'

        UPDATE dbo.ReviewFinding
        SET    PriorStatusCode = StatusCode, StatusCode = 'carried', ModifiedBy = @prmUser, ModifiedDate = GETDATE()
        WHERE  ReviewRoundID = @lastID AND StatusCode IN ('open', 'disputed') AND SeverityCode <> 'praise'
    END

    UPDATE dbo.Review
    SET    StatusCode = CASE WHEN StatusCode = 'closed' THEN 'open' ELSE StatusCode END,
           ClosedDate = NULL, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
    WHERE  ReviewID = @prmReviewID
    COMMIT TRANSACTION
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION
    DECLARE @msg NVARCHAR(2000) = ERROR_MESSAGE()
    RAISERROR(@msg, 16, 1)
    RETURN
END CATCH

SELECT @newID AS ReviewRoundID

GO
