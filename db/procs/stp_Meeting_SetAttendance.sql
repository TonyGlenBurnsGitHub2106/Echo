SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_Meeting_SetAttendance') IS NOT NULL DROP PROCEDURE dbo.stp_Meeting_SetAttendance
GO
CREATE PROCEDURE dbo.stp_Meeting_SetAttendance
    @prmMeetingID      INT,
    @prmAttendanceCode VARCHAR(10)   = NULL,
    @prmUser           NVARCHAR(100) = NULL
AS

/*

Did I attend? Tony (Leonardo Story 7118): "a meeting resolved link or something, which means I attended the meeting. I
also need a declined something, meaning I did not attend it after all. Only resolved meetings or open meetings would show
on reports. If open, you would assume I did attend."

  'attended'  I was there (its day must have come)
  'declined'  I did not go after all: the meeting counts as nothing, like a cancelled one (a future one may be declined)
  NULL        open again (taken as attended once its day comes)

Refused: a meeting that is gone or deleted, a cancelled meeting (it did not happen), a bad code, and Attended before the
meeting's day. Returns RowsAffected.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_Meeting_SetAttendance 1, 'declined', N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7118 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

DECLARE @code VARCHAR(10) = NULLIF(LOWER(LTRIM(RTRIM(ISNULL(@prmAttendanceCode, '')))), '')
DECLARE @day DATE, @cancelled BIT

SELECT @day = MeetingDate, @cancelled = IsCancelled FROM dbo.Meeting WHERE MeetingID = @prmMeetingID AND IsDeleted = 0

IF @day IS NULL BEGIN RAISERROR('That meeting is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF @code IS NOT NULL AND @code NOT IN ('attended', 'declined')
BEGIN RAISERROR('Attended, Declined, or neither. Nothing was saved.', 16, 1) RETURN END
IF @code IS NOT NULL AND @cancelled = 1
BEGIN RAISERROR('That meeting was cancelled, so nobody attended or declined it. Nothing was saved.', 16, 1) RETURN END
IF @code = 'attended' AND @day > CAST(GETDATE() AS DATE)
BEGIN RAISERROR('That meeting has not happened yet. Nothing was saved.', 16, 1) RETURN END

UPDATE dbo.Meeting
SET    AttendanceCode = @code, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
WHERE  MeetingID = @prmMeetingID AND IsDeleted = 0

SELECT @@ROWCOUNT AS RowsAffected

GO
