SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingMinute_SetDone') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingMinute_SetDone
GO
CREATE PROCEDURE dbo.stp_MeetingMinute_SetDone
    @prmMeetingMinuteID INT,
    @prmIsDone          BIT,
    @prmUser            NVARCHAR(100) = NULL
AS

/*

Tick an action item of the minutes done, or not done. Only an action has a done mark. Returns RowsAffected (0 = gone or not an action).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_MeetingMinute_SetDone 1, 1, N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7115 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

UPDATE dbo.MeetingMinute
SET    IsDone = ISNULL(@prmIsDone, 0), ModifiedBy = @prmUser, ModifiedDate = GETDATE()
WHERE  MeetingMinuteID = @prmMeetingMinuteID AND KindCode = 'action'
SELECT @@ROWCOUNT AS RowsAffected

GO
