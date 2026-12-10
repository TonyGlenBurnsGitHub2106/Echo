SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_Review_SetStatus') IS NOT NULL DROP PROCEDURE dbo.stp_Review_SetStatus
GO
CREATE PROCEDURE dbo.stp_Review_SetStatus
    @prmReviewID   INT,
    @prmStatusCode VARCHAR(20),
    @prmUser       NVARCHAR(100)
AS

/*

TEST
----

    BEGIN TRAN; EXEC stp_Review_SetStatus 1, 'closed', N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): set a review's status by hand: open, changes (requested),
                         approved or closed. Closing stamps ClosedDate; reopening clears it. Returns RowsAffected.

*/

SET NOCOUNT ON

DECLARE @st VARCHAR(20) = LOWER(LTRIM(RTRIM(ISNULL(@prmStatusCode, ''))))
IF @st NOT IN ('open', 'changes', 'approved', 'closed')
BEGIN RAISERROR('A review is open, changes requested, approved or closed. Nothing was saved.', 16, 1) RETURN END
IF NOT EXISTS (SELECT 1 FROM dbo.Review WHERE ReviewID = @prmReviewID)
BEGIN RAISERROR('That review is no longer in Echo. Nothing was saved.', 16, 1) RETURN END

UPDATE dbo.Review
SET    StatusCode = @st,
       ClosedDate = CASE WHEN @st = 'closed' THEN ISNULL(ClosedDate, GETDATE()) ELSE NULL END,
       ModifiedBy = @prmUser, ModifiedDate = GETDATE()
WHERE  ReviewID = @prmReviewID

SELECT @@ROWCOUNT AS RowsAffected

GO
