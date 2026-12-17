SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_Meeting_Save') IS NOT NULL DROP PROCEDURE dbo.stp_Meeting_Save
GO
CREATE PROCEDURE dbo.stp_Meeting_Save
    @prmMeetingID        INT,
    @prmTitle            NVARCHAR(200),
    @prmMeetingDate      DATE,
    @prmStartTime        VARCHAR(5)    = NULL,
    @prmMeetingTypeID    INT           = NULL,
    @prmTeamID           INT           = NULL,
    @prmRating           INT           = NULL,
    @prmIsCancelled      BIT           = 0,
    @prmCancelledReason  NVARCHAR(500) = NULL,
    @prmNotes            NVARCHAR(MAX) = NULL,
    @prmDailyWorkEntryID INT           = NULL,
    @prmUser             NVARCHAR(100) = NULL
AS

/*

Add a meeting (@prmMeetingID = 0) or change one: the Meetings tab's one Add / Edit form. Everything is checked before
the first write; a refusal says "Nothing was saved." A meeting is done on its day unless it was cancelled, and a
cancelled meeting needs its reason (Tony: "unless I say it was cancelled, which will have to be provided"). The same
title on the same day at the same time is refused (no double posting). Returns MeetingID.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_Meeting_Save 0, N'Sprint planning', '20261217', '09:30', NULL, NULL, 4, 0, NULL, N'Agenda', NULL, N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7114 (Echo, Story 5653): new.
12/17/2026  Felix        Leonardo Story 7115: notes live in MeetingNote now. @prmNotes on a NEW meeting becomes its first
                         dated note (the meeting's day); on a change it is ignored. Meeting.Notes is never written.
12/17/2026  Felix        Leonardo Story 7118: cancelling a meeting clears its attendance.

*/

SET NOCOUNT ON

DECLARE @id     INT           = ISNULL(@prmMeetingID, 0)
DECLARE @title  NVARCHAR(200) = LTRIM(RTRIM(ISNULL(@prmTitle, N'')))
DECLARE @time   VARCHAR(5)    = NULLIF(LTRIM(RTRIM(ISNULL(@prmStartTime, ''))), '')
DECLARE @cancel BIT           = ISNULL(@prmIsCancelled, 0)
DECLARE @reason NVARCHAR(500) = NULLIF(LTRIM(RTRIM(ISNULL(@prmCancelledReason, N''))), N'')
DECLARE @notes  NVARCHAR(MAX) = NULLIF(LTRIM(RTRIM(ISNULL(@prmNotes, N''))), N'')

IF @title = N'' BEGIN RAISERROR('A meeting needs a title. Nothing was saved.', 16, 1) RETURN END
IF @prmMeetingDate IS NULL BEGIN RAISERROR('A meeting needs its day. Nothing was saved.', 16, 1) RETURN END
IF @time IS NOT NULL AND (@time NOT LIKE '[0-2][0-9]:[0-5][0-9]' OR LEFT(@time, 2) > '23')
BEGIN RAISERROR('The start time must look like 09:30. Nothing was saved.', 16, 1) RETURN END
IF @prmRating IS NOT NULL AND (@prmRating < 1 OR @prmRating > 5)
BEGIN RAISERROR('A rating is 1 to 5 stars. Nothing was saved.', 16, 1) RETURN END
IF @cancel = 1 AND @reason IS NULL
BEGIN RAISERROR('Say why the meeting was cancelled. Nothing was saved.', 16, 1) RETURN END
IF @cancel = 0 SET @reason = NULL
IF @id <> 0 AND NOT EXISTS (SELECT 1 FROM dbo.Meeting WHERE MeetingID = @id AND IsDeleted = 0)
BEGIN RAISERROR('That meeting is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF @prmMeetingTypeID IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.MeetingType WHERE MeetingTypeID = @prmMeetingTypeID)
BEGIN RAISERROR('That kind of meeting is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF @prmTeamID IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.Team WHERE TeamID = @prmTeamID)
BEGIN RAISERROR('That team is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF @prmDailyWorkEntryID IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.DailyWorkEntry WHERE DailyWorkEntryID = @prmDailyWorkEntryID AND IsDeleted = 0)
BEGIN RAISERROR('That story is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF EXISTS (SELECT 1 FROM dbo.Meeting
           WHERE  IsDeleted = 0 AND MeetingID <> @id AND LOWER(Title) = LOWER(@title)
             AND  MeetingDate = @prmMeetingDate AND ISNULL(StartTime, '') = ISNULL(@time, ''))
BEGIN
    DECLARE @dup NVARCHAR(400) = N'There is already a meeting "' + @title + N'" that day at that time. Nothing was saved.'
    RAISERROR(@dup, 16, 1) RETURN
END

SET XACT_ABORT ON
BEGIN TRY
    BEGIN TRANSACTION
    IF @id <> 0
        UPDATE dbo.Meeting
        SET    Title = @title, MeetingDate = @prmMeetingDate, StartTime = @time, MeetingTypeID = @prmMeetingTypeID,
               TeamID = @prmTeamID, Rating = @prmRating, IsCancelled = @cancel, CancelledReason = @reason,
               DailyWorkEntryID = @prmDailyWorkEntryID,
               AttendanceCode = CASE WHEN @cancel = 1 THEN NULL ELSE AttendanceCode END,   -- Story 7118: a cancelled meeting has no attendance
               ModifiedBy = @prmUser, ModifiedDate = GETDATE()
        WHERE  MeetingID = @id
    ELSE
    BEGIN
        INSERT INTO dbo.Meeting (Title, MeetingDate, StartTime, MeetingTypeID, TeamID, Rating, IsCancelled,
                                 CancelledReason, DailyWorkEntryID, CreatedBy)
        VALUES (@title, @prmMeetingDate, @time, @prmMeetingTypeID, @prmTeamID, @prmRating, @cancel,
                @reason, @prmDailyWorkEntryID, @prmUser)
        SET @id = CAST(SCOPE_IDENTITY() AS INT)
        IF @notes IS NOT NULL   -- Story 7115: the first note
            INSERT INTO dbo.MeetingNote (MeetingID, NoteDate, NoteText, CreatedBy) VALUES (@id, @prmMeetingDate, @notes, @prmUser)
    END
    COMMIT TRANSACTION
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION
    DECLARE @msg NVARCHAR(2000) = ERROR_MESSAGE()
    RAISERROR(@msg, 16, 1)
    RETURN
END CATCH

SELECT @id AS MeetingID

GO
