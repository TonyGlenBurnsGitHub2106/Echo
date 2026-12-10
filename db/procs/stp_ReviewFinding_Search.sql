SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewFinding_Search') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewFinding_Search
GO
CREATE PROCEDURE dbo.stp_ReviewFinding_Search
    @prmText      NVARCHAR(200) = NULL,
    @prmStatus    VARCHAR(20)   = NULL,   -- live (default: every finding but the carried rows) | open (open or disputed) | open, fixed ... | all
    @prmSeverity  VARCHAR(20)   = NULL,
    @prmContactID INT           = NULL,   -- the person whose work was reviewed
    @prmTop       INT           = 500
AS

/*

TEST
----

    EXEC stp_ReviewFinding_Search @prmText = N'retry'
    EXEC stp_ReviewFinding_Search @prmStatus = 'open'

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): "Why did I ask for X?" Findings across every review, each
                         with its review, round, day and person. Every word must match the where, what, why or answer.
                         A finding carried from round to round shows once: its newest copy (the carried rows are its
                         history). Newest first.

*/

SET NOCOUNT ON

DECLARE @text NVARCHAR(200) = LTRIM(RTRIM(ISNULL(@prmText, N'')))
DECLARE @status VARCHAR(20) = LOWER(LTRIM(RTRIM(ISNULL(@prmStatus, 'live'))))
DECLARE @sev VARCHAR(20) = NULLIF(LOWER(LTRIM(RTRIM(ISNULL(@prmSeverity, '')))), '')
DECLARE @top INT = CASE WHEN ISNULL(@prmTop, 0) BETWEEN 1 AND 2000 THEN @prmTop ELSE 500 END

DECLARE @words TABLE (w NVARCHAR(200))
IF @text <> N''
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
        f.ReviewFindingID, f.ReviewID, r.Title AS ReviewTitle, r.SubjectKey, r.StatusCode AS ReviewStatus,
        f.ReviewRoundID, x.RoundNumber, x.RoundDate, x.VerdictCode,
        ISNULL(f.OriginFindingID, f.ReviewFindingID) AS OriginFindingID,
        (SELECT MIN(x0.RoundNumber) FROM dbo.ReviewFinding f0 JOIN dbo.ReviewRound x0 ON x0.ReviewRoundID = f0.ReviewRoundID
         WHERE f0.ReviewFindingID = ISNULL(f.OriginFindingID, f.ReviewFindingID)) AS FirstRoundNumber,
        f.SeverityCode, f.Location, f.WhatText, f.WhyText, f.AnswerText, f.StatusCode,
        r.AuthorContactID, a.ContactName AS AuthorName, k.KindName, f.CreatedDate, f.ModifiedDate
FROM    dbo.ReviewFinding f
JOIN    dbo.ReviewRound x ON x.ReviewRoundID = f.ReviewRoundID
JOIN    dbo.Review r ON r.ReviewID = f.ReviewID
JOIN    dbo.ReviewKind k ON k.ReviewKindID = r.ReviewKindID
LEFT JOIN dbo.Contact a ON a.ContactID = r.AuthorContactID
WHERE   (@status = 'all' OR f.StatusCode <> 'carried')
  AND   (@status IN ('all', 'live') OR (@status = 'open' AND f.StatusCode IN ('open', 'disputed') AND f.SeverityCode <> 'praise') OR f.StatusCode = @status)
  AND   (@sev IS NULL OR f.SeverityCode = @sev)
  AND   (@prmContactID IS NULL OR r.AuthorContactID = @prmContactID)
  AND   NOT EXISTS (SELECT 1 FROM @words wd
                    WHERE ISNULL(f.Location, N'') NOT LIKE N'%' + wd.w + N'%'
                      AND f.WhatText NOT LIKE N'%' + wd.w + N'%'
                      AND ISNULL(f.WhyText, N'') NOT LIKE N'%' + wd.w + N'%'
                      AND ISNULL(f.AnswerText, N'') NOT LIKE N'%' + wd.w + N'%'
                      AND r.Title NOT LIKE N'%' + wd.w + N'%'
                      AND ISNULL(r.SubjectKey, N'') NOT LIKE N'%' + wd.w + N'%')
ORDER BY x.RoundDate DESC, f.ReviewID DESC,
         CASE f.SeverityCode WHEN 'must' THEN 1 WHEN 'should' THEN 2 WHEN 'question' THEN 3 WHEN 'nit' THEN 4 ELSE 5 END,
         f.SortOrder

GO
