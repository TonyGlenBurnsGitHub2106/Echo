SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_Review_Search') IS NOT NULL DROP PROCEDURE dbo.stp_Review_Search
GO
CREATE PROCEDURE dbo.stp_Review_Search
    @prmText      NVARCHAR(200) = NULL,
    @prmStatus    VARCHAR(20)   = NULL,   -- active (default: not closed) | open | changes | approved | closed | all
    @prmContactID INT           = NULL,   -- the person whose work it is, or the second reviewer
    @prmKindID    INT           = NULL,
    @prmReviewID  INT           = NULL,   -- one review (the review page reads its own row this way)
    @prmTop       INT           = 500,
    @prmEntryID   INT           = NULL    -- Story 7061: the reviews tied to one Daily Work story (W-n), every status
AS

/*

TEST
----

    EXEC stp_Review_Search @prmText = N'retry'
    EXEC stp_Review_Search @prmText = N'R-3'
    EXEC stp_Review_Search @prmReviewID = 1, @prmStatus = 'all'

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): find reviews. Every word must match somewhere: the title, the
                         subject key, the description, or any finding's where, what, why or answer. "R-12", "r12" or
                         "12" alone also finds review 12 first, past every other filter. Each row carries its counts
                         (rounds, findings, open findings, must fix still open), the last round and its verdict.
12/10/2026  Felix        Story 7061 (Echo): @prmEntryID lists the reviews tied to one Daily Work story, for the story's
                         Reviews tab. With it, the status filter is ignored (a story shows its closed reviews too).

*/

SET NOCOUNT ON

DECLARE @text NVARCHAR(200) = LTRIM(RTRIM(ISNULL(@prmText, N'')))
DECLARE @status VARCHAR(20) = LOWER(LTRIM(RTRIM(ISNULL(@prmStatus, 'active'))))
DECLARE @top INT = CASE WHEN ISNULL(@prmTop, 0) BETWEEN 1 AND 2000 THEN @prmTop ELSE 500 END

-- "R-12" / "r12" / "12" alone: that review.
DECLARE @numText NVARCHAR(200) = REPLACE(REPLACE(LOWER(@text), N'r-', N''), N'r', N'')
DECLARE @num INT = CASE WHEN @numText <> N'' AND @numText NOT LIKE N'%[^0-9]%' AND LEN(@numText) <= 9
                        AND (LOWER(@text) LIKE N'r%' OR @text NOT LIKE N'%[^0-9]%') THEN CAST(@numText AS INT) END

-- The words, each one must match.
DECLARE @words TABLE (w NVARCHAR(200))
IF @text <> N'' AND @num IS NULL
BEGIN
    DECLARE @rest NVARCHAR(400) = @text + N' ', @sp INT
    WHILE LEN(@rest) > 0
    BEGIN
        SET @sp = CHARINDEX(N' ', @rest)
        IF @sp > 1 INSERT INTO @words (w) VALUES (LEFT(@rest, @sp - 1))
        SET @rest = LTRIM(SUBSTRING(@rest, @sp + 1, 400))
    END
END

SELECT TOP (@top)
        r.ReviewID, r.Title, r.SubjectKey, r.SubjectUrl, r.ReviewKindID, k.KindName, k.KindCode,
        r.AuthorContactID, a.ContactName AS AuthorName, r.SecondReviewerContactID, s.ContactName AS SecondReviewerName,
        r.TeamID, t.TeamName, r.StatusCode, r.Description, r.DailyWorkEntryID,
        CASE WHEN w.DailyWorkEntryID IS NULL THEN NULL ELSE ISNULL(NULLIF(w.Title, N''), LEFT(w.WorkDone, 200)) END AS StoryTitle,
        r.ClosedDate, r.CreatedBy, r.CreatedDate, r.ModifiedBy, r.ModifiedDate,
        (SELECT COUNT(*) FROM dbo.ReviewRound x WHERE x.ReviewID = r.ReviewID) AS RoundCount,
        (SELECT COUNT(*) FROM dbo.ReviewFinding f WHERE f.ReviewID = r.ReviewID AND f.StatusCode <> 'carried') AS FindingCount,
        (SELECT COUNT(*) FROM dbo.ReviewFinding f WHERE f.ReviewID = r.ReviewID AND f.StatusCode IN ('open', 'disputed') AND f.SeverityCode <> 'praise') AS OpenFindings,
        (SELECT COUNT(*) FROM dbo.ReviewFinding f WHERE f.ReviewID = r.ReviewID AND f.StatusCode IN ('open', 'disputed') AND f.SeverityCode = 'must') AS OpenMust,
        lr.RoundNumber AS LastRoundNumber, lr.RoundDate AS LastRoundDate, lr.VerdictCode AS LastVerdict
FROM    dbo.Review r
JOIN    dbo.ReviewKind k ON k.ReviewKindID = r.ReviewKindID
LEFT JOIN dbo.Contact a ON a.ContactID = r.AuthorContactID
LEFT JOIN dbo.Contact s ON s.ContactID = r.SecondReviewerContactID
LEFT JOIN dbo.Team t ON t.TeamID = r.TeamID
LEFT JOIN dbo.DailyWorkEntry w ON w.DailyWorkEntryID = r.DailyWorkEntryID
OUTER APPLY (SELECT TOP 1 x.RoundNumber, x.RoundDate, x.VerdictCode FROM dbo.ReviewRound x
             WHERE x.ReviewID = r.ReviewID ORDER BY x.RoundNumber DESC) lr
WHERE   (@prmReviewID IS NULL OR r.ReviewID = @prmReviewID)
  AND   (@prmEntryID IS NULL OR r.DailyWorkEntryID = @prmEntryID)
  AND   (   (@num IS NOT NULL AND r.ReviewID = @num)
         OR (@num IS NULL
             AND (@prmEntryID IS NOT NULL OR @status = 'all' OR (@status = 'active' AND r.StatusCode <> 'closed') OR r.StatusCode = @status)
             AND (@prmContactID IS NULL OR r.AuthorContactID = @prmContactID OR r.SecondReviewerContactID = @prmContactID)
             AND (@prmKindID IS NULL OR r.ReviewKindID = @prmKindID)
             AND NOT EXISTS (
                 SELECT 1 FROM @words wd
                 WHERE  r.Title NOT LIKE N'%' + wd.w + N'%'
                   AND  ISNULL(r.SubjectKey, N'') NOT LIKE N'%' + wd.w + N'%'
                   AND  ISNULL(r.Description, N'') NOT LIKE N'%' + wd.w + N'%'
                   AND  NOT EXISTS (SELECT 1 FROM dbo.ReviewFinding f
                                    WHERE f.ReviewID = r.ReviewID
                                      AND (ISNULL(f.Location, N'') LIKE N'%' + wd.w + N'%'
                                           OR f.WhatText LIKE N'%' + wd.w + N'%'
                                           OR ISNULL(f.WhyText, N'') LIKE N'%' + wd.w + N'%'
                                           OR ISNULL(f.AnswerText, N'') LIKE N'%' + wd.w + N'%')))))
ORDER BY CASE WHEN r.StatusCode = 'closed' THEN 1 ELSE 0 END,
         ISNULL(r.ModifiedDate, r.CreatedDate) DESC, r.ReviewID DESC

GO
