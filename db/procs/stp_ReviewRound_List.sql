SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewRound_List') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewRound_List
GO
CREATE PROCEDURE dbo.stp_ReviewRound_List
    @prmReviewID INT
AS

/*

TEST
----

    EXEC stp_ReviewRound_List 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): a review's rounds, cycle 1 first, with the count of findings
                         raised in each (carried ones included) and how many are still open there.

*/

SET NOCOUNT ON

SELECT  x.ReviewRoundID, x.ReviewID, x.RoundNumber, x.RoundDate, x.VerdictCode, x.Summary, x.DailyWorkNoteID,
        x.CreatedBy, x.CreatedDate, x.ModifiedBy, x.ModifiedDate,
        (SELECT COUNT(*) FROM dbo.ReviewFinding f WHERE f.ReviewRoundID = x.ReviewRoundID) AS FindingCount,
        (SELECT COUNT(*) FROM dbo.ReviewFinding f WHERE f.ReviewRoundID = x.ReviewRoundID AND f.StatusCode IN ('open', 'disputed') AND f.SeverityCode <> 'praise') AS OpenCount
FROM    dbo.ReviewRound x
WHERE   x.ReviewID = @prmReviewID
ORDER BY x.RoundNumber

GO
