SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewRound_Save') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewRound_Save
GO
CREATE PROCEDURE dbo.stp_ReviewRound_Save
    @prmReviewRoundID INT,
    @prmRoundDate     DATE,
    @prmVerdictCode   VARCHAR(20),
    @prmSummary       NVARCHAR(MAX),
    @prmUser          NVARCHAR(100)
AS

/*

TEST
----

    BEGIN TRAN; EXEC stp_ReviewRound_Save 1, '20261209', 'changes', N'## Overall', N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): change a round's day, verdict and summary. A verdict moves the
                         review (changes -> changes requested; approved, with or without comments -> approved) unless
                         it is closed, and writes or rewrites the round's note on the linked Daily Work story.
                         Returns RowsAffected.

*/

SET NOCOUNT ON

DECLARE @v VARCHAR(20) = NULLIF(LOWER(LTRIM(RTRIM(ISNULL(@prmVerdictCode, '')))), '')
DECLARE @reviewID INT = (SELECT ReviewID FROM dbo.ReviewRound WHERE ReviewRoundID = @prmReviewRoundID)

IF @reviewID IS NULL BEGIN RAISERROR('That round is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF @prmRoundDate IS NULL BEGIN RAISERROR('A round needs its day. Nothing was saved.', 16, 1) RETURN END
IF @v IS NOT NULL AND @v NOT IN ('changes', 'approved-comments', 'approved')
BEGIN RAISERROR('A verdict is changes requested, approved with comments or approved. Nothing was saved.', 16, 1) RETURN END

DECLARE @n INT
SET XACT_ABORT ON
BEGIN TRY
    BEGIN TRANSACTION
    UPDATE dbo.ReviewRound
    SET    RoundDate = @prmRoundDate, VerdictCode = @v, Summary = NULLIF(LTRIM(RTRIM(ISNULL(@prmSummary, N''))), N''),
           ModifiedBy = @prmUser, ModifiedDate = GETDATE()
    WHERE  ReviewRoundID = @prmReviewRoundID
    SET @n = @@ROWCOUNT

    IF @v IS NOT NULL
        UPDATE dbo.Review
        SET    StatusCode = CASE WHEN @v = 'changes' THEN 'changes' ELSE 'approved' END,
               ModifiedBy = @prmUser, ModifiedDate = GETDATE()
        WHERE  ReviewID = @reviewID AND StatusCode <> 'closed'
               -- only the newest round speaks for the review
          AND  NOT EXISTS (SELECT 1 FROM dbo.ReviewRound x WHERE x.ReviewID = @reviewID
                           AND x.RoundNumber > (SELECT RoundNumber FROM dbo.ReviewRound WHERE ReviewRoundID = @prmReviewRoundID))

    EXEC dbo.stp_ReviewRound_WriteStoryNote @prmReviewRoundID, @prmUser
    COMMIT TRANSACTION
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION
    DECLARE @msg NVARCHAR(2000) = ERROR_MESSAGE()
    RAISERROR(@msg, 16, 1)
    RETURN
END CATCH

SELECT @n AS RowsAffected

GO
