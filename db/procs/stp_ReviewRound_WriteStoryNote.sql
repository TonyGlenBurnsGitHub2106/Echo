SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewRound_WriteStoryNote') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewRound_WriteStoryNote
GO
CREATE PROCEDURE dbo.stp_ReviewRound_WriteStoryNote
    @prmReviewRoundID INT,
    @prmUser          NVARCHAR(100)
AS

/*

A helper, called inside its callers' transactions. It returns NO result set.

TEST
----

    BEGIN TRAN; EXEC stp_ReviewRound_WriteStoryNote 1, N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): a round with a verdict, on a review linked to a Daily Work story,
                         leaves one note on that story dated the round's day ("Review R-12, round 2: Changes requested
                         ..."), so Days and the Daily Work reports count the review as work. The round remembers its note
                         (DailyWorkNoteID): a later change rewrites that note instead of adding another. A note deleted
                         on the story is written again. No story, or no verdict yet: nothing is written.

*/

SET NOCOUNT ON

DECLARE @reviewID INT, @no INT, @day DATE, @verdict VARCHAR(20), @noteID INT, @story INT, @title NVARCHAR(200)
SELECT @reviewID = x.ReviewID, @no = x.RoundNumber, @day = x.RoundDate, @verdict = x.VerdictCode, @noteID = x.DailyWorkNoteID,
       @story = r.DailyWorkEntryID, @title = r.Title
FROM   dbo.ReviewRound x JOIN dbo.Review r ON r.ReviewID = x.ReviewID
WHERE  x.ReviewRoundID = @prmReviewRoundID

IF @reviewID IS NULL OR @story IS NULL OR @verdict IS NULL RETURN

DECLARE @must INT, @should INT, @nit INT, @question INT, @praise INT, @open INT
SELECT @must = SUM(CASE WHEN SeverityCode = 'must' THEN 1 ELSE 0 END),
       @should = SUM(CASE WHEN SeverityCode = 'should' THEN 1 ELSE 0 END),
       @nit = SUM(CASE WHEN SeverityCode = 'nit' THEN 1 ELSE 0 END),
       @question = SUM(CASE WHEN SeverityCode = 'question' THEN 1 ELSE 0 END),
       @praise = SUM(CASE WHEN SeverityCode = 'praise' THEN 1 ELSE 0 END),
       @open = SUM(CASE WHEN StatusCode IN ('open', 'disputed') AND SeverityCode <> 'praise' THEN 1 ELSE 0 END)
FROM   dbo.ReviewFinding WHERE ReviewRoundID = @prmReviewRoundID

DECLARE @label NVARCHAR(200) = N'Review R-' + CAST(@reviewID AS NVARCHAR(10)) + N', round ' + CAST(@no AS NVARCHAR(10))
DECLARE @parts NVARCHAR(400) = N''
IF ISNULL(@must, 0) > 0 SET @parts = @parts + N', ' + CAST(@must AS NVARCHAR(10)) + N' must fix'
IF ISNULL(@should, 0) > 0 SET @parts = @parts + N', ' + CAST(@should AS NVARCHAR(10)) + N' should'
IF ISNULL(@nit, 0) > 0 SET @parts = @parts + N', ' + CAST(@nit AS NVARCHAR(10)) + N' nit'
IF ISNULL(@question, 0) > 0 SET @parts = @parts + N', ' + CAST(@question AS NVARCHAR(10)) + N' question'
IF ISNULL(@praise, 0) > 0 SET @parts = @parts + N', ' + CAST(@praise AS NVARCHAR(10)) + N' praise'
DECLARE @text NVARCHAR(MAX) = @label + N' (' + @title + N'): '
    + CASE @verdict WHEN 'changes' THEN N'Changes requested.' WHEN 'approved-comments' THEN N'Approved with comments.' ELSE N'Approved.' END
    + CASE WHEN @parts = N'' THEN N' No findings.' ELSE N' Findings: ' + STUFF(@parts, 1, 2, N'') + N'.' END
    + CASE WHEN ISNULL(@open, 0) > 0 THEN N' Still open: ' + CAST(@open AS NVARCHAR(10)) + N'.' ELSE N'' END

IF @noteID IS NOT NULL AND EXISTS (SELECT 1 FROM dbo.DailyWorkNote WHERE DailyWorkNoteID = @noteID AND DailyWorkEntryID = @story)
BEGIN
    UPDATE dbo.DailyWorkNote
    SET    NoteText = @text, NoteDate = @day, NoteLabel = @label, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
    WHERE  DailyWorkNoteID = @noteID
END
ELSE
BEGIN
    INSERT INTO dbo.DailyWorkNote (DailyWorkEntryID, NoteDate, NoteText, CreatedBy, NoteLabel)
    VALUES (@story, @day, @text, @prmUser, @label)
    SET @noteID = CAST(SCOPE_IDENTITY() AS INT)
    UPDATE dbo.ReviewRound SET DailyWorkNoteID = @noteID WHERE ReviewRoundID = @prmReviewRoundID
END

UPDATE dbo.DailyWorkEntry SET ModifiedBy = @prmUser, ModifiedDate = GETDATE() WHERE DailyWorkEntryID = @story

GO
