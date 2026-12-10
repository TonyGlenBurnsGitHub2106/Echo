SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewLink_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewLink_Delete
GO
CREATE PROCEDURE dbo.stp_ReviewLink_Delete
    @prmReviewLinkID INT
AS

/*

TEST
----

    BEGIN TRAN; EXEC stp_ReviewLink_Delete 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): take a link off a review (the page asks first; the row stays in
                         ReviewLink_LOG). Returns RowsAffected.

*/

SET NOCOUNT ON

DELETE FROM dbo.ReviewLink WHERE ReviewLinkID = @prmReviewLinkID
SELECT @@ROWCOUNT AS RowsAffected

GO
