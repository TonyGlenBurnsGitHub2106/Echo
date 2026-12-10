SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewLink_List') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewLink_List
GO
CREATE PROCEDURE dbo.stp_ReviewLink_List
    @prmReviewID INT
AS

/*

TEST
----

    EXEC stp_ReviewLink_List 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): a review's links (the PR, the ticket, a build, a doc), oldest first.

*/

SET NOCOUNT ON

SELECT  ReviewLinkID, ReviewID, Url, LinkName, CreatedBy, CreatedDate
FROM    dbo.ReviewLink
WHERE   ReviewID = @prmReviewID
ORDER BY ReviewLinkID

GO
