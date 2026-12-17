SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_Meeting_SetRating') IS NOT NULL DROP PROCEDURE dbo.stp_Meeting_SetRating
GO
CREATE PROCEDURE dbo.stp_Meeting_SetRating
    @prmMeetingID INT,
    @prmRating    INT = NULL,
    @prmUser      NVARCHAR(100) = NULL
AS

/*

Set a meeting's value, 1 to 5 stars, or NULL for no rating: the stars on a row of the Meetings tab, one tap.
Returns RowsAffected (0 when the meeting is deleted or gone).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_Meeting_SetRating 1, 4, N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7114 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

IF @prmRating IS NOT NULL AND (@prmRating < 1 OR @prmRating > 5)
BEGIN RAISERROR('A rating is 1 to 5 stars. Nothing was saved.', 16, 1) RETURN END

UPDATE dbo.Meeting
SET    Rating = @prmRating, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
WHERE  MeetingID = @prmMeetingID AND IsDeleted = 0

SELECT @@ROWCOUNT AS RowsAffected

GO
