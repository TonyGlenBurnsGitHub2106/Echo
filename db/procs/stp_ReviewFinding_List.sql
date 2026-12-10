SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewFinding_List') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewFinding_List
GO
CREATE PROCEDURE dbo.stp_ReviewFinding_List
    @prmReviewID INT
AS

/*

TEST
----

    EXEC stp_ReviewFinding_List 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): every finding of a review, every round, carried copies
                         included (the page draws the cycle from OriginFindingID). Round order, then severity (must
                         first), then the order they were written.

*/

SET NOCOUNT ON

SELECT  f.ReviewFindingID, f.ReviewID, f.ReviewRoundID, x.RoundNumber, f.CarriedFromFindingID,
        ISNULL(f.OriginFindingID, f.ReviewFindingID) AS OriginFindingID, f.SeverityCode, f.Location, f.WhatText, f.WhyText,
        f.AnswerText, f.StatusCode, f.PriorStatusCode, f.SortOrder, f.CreatedBy, f.CreatedDate, f.ModifiedBy, f.ModifiedDate
FROM    dbo.ReviewFinding f
JOIN    dbo.ReviewRound x ON x.ReviewRoundID = f.ReviewRoundID
WHERE   f.ReviewID = @prmReviewID
ORDER BY x.RoundNumber,
         CASE f.SeverityCode WHEN 'must' THEN 1 WHEN 'should' THEN 2 WHEN 'question' THEN 3 WHEN 'nit' THEN 4 ELSE 5 END,
         f.SortOrder, f.ReviewFindingID

GO
