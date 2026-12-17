SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingMinute_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingMinute_Delete
GO
CREATE PROCEDURE dbo.stp_MeetingMinute_Delete
    @prmMeetingMinuteID INT
AS

/*

Take one line out of a meeting's minutes (kept in MeetingMinute_LOG). Returns Deleted.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_MeetingMinute_Delete 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7115 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

DELETE FROM dbo.MeetingMinute WHERE MeetingMinuteID = @prmMeetingMinuteID
SELECT @@ROWCOUNT AS Deleted

GO
