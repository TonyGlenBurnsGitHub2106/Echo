SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewFinding_Save') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewFinding_Save
GO
CREATE PROCEDURE dbo.stp_ReviewFinding_Save
    @prmReviewFindingID INT,
    @prmReviewRoundID   INT,
    @prmSeverityCode    VARCHAR(20),
    @prmLocation        NVARCHAR(400),
    @prmWhatText        NVARCHAR(MAX),
    @prmWhyText         NVARCHAR(MAX),
    @prmAnswerText      NVARCHAR(MAX),
    @prmStatusCode      VARCHAR(20),
    @prmUser            NVARCHAR(100)
AS

/*

TEST
----

    BEGIN TRAN; EXEC stp_ReviewFinding_Save 0, 1, 'must', N'Retry.java:42', N'Cap the retries', N'An endless loop took the batch down in March', NULL, 'open', N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): add a finding to a round (0 = new) or change one. One form for
                         both. What is required; Why is required for must fix and should (Old Tony explains himself).
                         Refuses the same What twice in one round (a double tap). A carried row cannot be edited: its
                         copy in the next round is the live one. Rewrites the round's Daily Work note. Returns its id.

*/

SET NOCOUNT ON

DECLARE @id    INT           = ISNULL(@prmReviewFindingID, 0)
DECLARE @sev   VARCHAR(20)   = LOWER(LTRIM(RTRIM(ISNULL(@prmSeverityCode, ''))))
DECLARE @st    VARCHAR(20)   = ISNULL(NULLIF(LOWER(LTRIM(RTRIM(ISNULL(@prmStatusCode, '')))), ''), 'open')
DECLARE @loc   NVARCHAR(400) = NULLIF(LTRIM(RTRIM(ISNULL(@prmLocation, N''))), N'')
DECLARE @what  NVARCHAR(MAX) = LTRIM(RTRIM(ISNULL(@prmWhatText, N'')))
DECLARE @why   NVARCHAR(MAX) = NULLIF(LTRIM(RTRIM(ISNULL(@prmWhyText, N''))), N'')
DECLARE @ans   NVARCHAR(MAX) = NULLIF(LTRIM(RTRIM(ISNULL(@prmAnswerText, N''))), N'')
DECLARE @round INT = @prmReviewRoundID

IF @id <> 0
BEGIN
    DECLARE @was VARCHAR(20)
    SELECT @round = ReviewRoundID, @was = StatusCode FROM dbo.ReviewFinding WHERE ReviewFindingID = @id
    IF @was IS NULL BEGIN RAISERROR('That finding is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
    IF @was = 'carried' BEGIN RAISERROR('That finding was carried into the next round. Change it there. Nothing was saved.', 16, 1) RETURN END
END

DECLARE @reviewID INT = (SELECT ReviewID FROM dbo.ReviewRound WHERE ReviewRoundID = @round)
IF @reviewID IS NULL BEGIN RAISERROR('That round is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF @sev NOT IN ('must', 'should', 'nit', 'question', 'praise')
BEGIN RAISERROR('Pick how much it matters: must fix, should, nit, question or praise. Nothing was saved.', 16, 1) RETURN END
IF @st NOT IN ('open', 'fixed', 'wontfix', 'disputed')
BEGIN RAISERROR('A finding is open, fixed, won''t fix or disputed. Nothing was saved.', 16, 1) RETURN END
IF @what = N'' BEGIN RAISERROR('Say what to change. Nothing was saved.', 16, 1) RETURN END
IF @why IS NULL AND @sev IN ('must', 'should')
BEGIN RAISERROR('Say why. A must fix or a should always carries its reason. Nothing was saved.', 16, 1) RETURN END
IF EXISTS (SELECT 1 FROM dbo.ReviewFinding WHERE ReviewRoundID = @round AND ReviewFindingID <> @id
           AND WhatText COLLATE Latin1_General_BIN2 = @what COLLATE Latin1_General_BIN2)
BEGIN RAISERROR('That finding is already in this round. Nothing was saved.', 16, 1) RETURN END

SET XACT_ABORT ON
BEGIN TRY
    BEGIN TRANSACTION
    IF @id <> 0
        UPDATE dbo.ReviewFinding
        SET    SeverityCode = @sev, Location = @loc, WhatText = @what, WhyText = @why, AnswerText = @ans, StatusCode = @st,
               ModifiedBy = @prmUser, ModifiedDate = GETDATE()
        WHERE  ReviewFindingID = @id
    ELSE
    BEGIN
        INSERT INTO dbo.ReviewFinding (ReviewID, ReviewRoundID, SeverityCode, Location, WhatText, WhyText, AnswerText, StatusCode,
                                       SortOrder, CreatedBy)
        VALUES (@reviewID, @round, @sev, @loc, @what, @why, @ans, @st,
                ISNULL((SELECT MAX(SortOrder) FROM dbo.ReviewFinding WITH (UPDLOCK, HOLDLOCK) WHERE ReviewRoundID = @round), 0) + 10,
                @prmUser)
        SET @id = CAST(SCOPE_IDENTITY() AS INT)
        UPDATE dbo.ReviewFinding SET OriginFindingID = @id WHERE ReviewFindingID = @id
    END
    UPDATE dbo.Review SET ModifiedBy = @prmUser, ModifiedDate = GETDATE() WHERE ReviewID = @reviewID
    EXEC dbo.stp_ReviewRound_WriteStoryNote @round, @prmUser
    COMMIT TRANSACTION
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION
    DECLARE @msg NVARCHAR(2000) = ERROR_MESSAGE()
    RAISERROR(@msg, 16, 1)
    RETURN
END CATCH

SELECT @id AS ReviewFindingID

GO
