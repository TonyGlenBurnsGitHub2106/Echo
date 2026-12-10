SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_Review_Related') IS NOT NULL DROP PROCEDURE dbo.stp_Review_Related
GO
CREATE PROCEDURE dbo.stp_Review_Related
    @prmReviewID INT
AS

/*

TEST
----

    EXEC stp_Review_Related 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): reviews related to one review, each with why it is related:
                         the same subject key (the same ticket or PR), the same person's work, or a finding in the same
                         area (the same where). Strongest reason first, newest first. At most 50.

*/

SET NOCOUNT ON

DECLARE @key NVARCHAR(100), @author INT
SELECT @key = SubjectKey, @author = AuthorContactID FROM dbo.Review WHERE ReviewID = @prmReviewID

DECLARE @hits TABLE (ReviewID INT, Rank INT, Reason NVARCHAR(200))

IF @key IS NOT NULL
    INSERT INTO @hits SELECT ReviewID, 1, N'Same subject: ' + @key FROM dbo.Review
    WHERE  ReviewID <> @prmReviewID AND SubjectKey = @key

IF @author IS NOT NULL
    INSERT INTO @hits SELECT ReviewID, 2, N'Same person''s work' FROM dbo.Review
    WHERE  ReviewID <> @prmReviewID AND AuthorContactID = @author

INSERT INTO @hits
SELECT DISTINCT f2.ReviewID, 3, N'Same area: ' + LEFT(f1.Location, 150)
FROM   dbo.ReviewFinding f1
JOIN   dbo.ReviewFinding f2 ON f2.ReviewID <> f1.ReviewID AND f2.Location = f1.Location
WHERE  f1.ReviewID = @prmReviewID AND NULLIF(LTRIM(RTRIM(f1.Location)), N'') IS NOT NULL

SELECT TOP 50
        r.ReviewID, r.Title, r.SubjectKey, r.StatusCode, a.ContactName AS AuthorName, k.KindName,
        r.CreatedDate, h.Reason
FROM    (SELECT ReviewID, MIN(Rank) AS Rank,
                (SELECT TOP 1 Reason FROM @hits h2 WHERE h2.ReviewID = h1.ReviewID ORDER BY h2.Rank) AS Reason
         FROM @hits h1 GROUP BY ReviewID) h
JOIN    dbo.Review r ON r.ReviewID = h.ReviewID
JOIN    dbo.ReviewKind k ON k.ReviewKindID = r.ReviewKindID
LEFT JOIN dbo.Contact a ON a.ContactID = r.AuthorContactID
ORDER BY h.Rank, r.CreatedDate DESC

GO
