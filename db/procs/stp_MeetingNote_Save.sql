SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingNote_Save') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingNote_Save
GO
CREATE PROCEDURE dbo.stp_MeetingNote_Save
    @prmMeetingNoteID INT,
    @prmMeetingID     INT,
    @prmNoteDate      DATE,
    @prmNoteLabel     NVARCHAR(200) = NULL,
    @prmNoteText      NVARCHAR(MAX) = NULL,
    @prmUser          NVARCHAR(100) = NULL
AS

/*

Add a note to a meeting (@prmMeetingNoteID = 0) or change one. A label alone is the note (as on a story, Story
7066). Refused before any write: a meeting that is gone or deleted, a note that is gone or on another meeting, no day,
nothing written, and the same words on the same day of the same meeting again (no double posting). Returns MeetingNoteID.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_MeetingNote_Save 0, 1, '20261217', N'Kickoff', N'Agreed the plan', N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7115 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

DECLARE @id    INT           = ISNULL(@prmMeetingNoteID, 0)
DECLARE @label NVARCHAR(200) = NULLIF(LTRIM(RTRIM(ISNULL(@prmNoteLabel, N''))), N'')
DECLARE @text  NVARCHAR(MAX) = NULLIF(LTRIM(RTRIM(ISNULL(@prmNoteText, N''))), N'')
IF @text IS NULL SET @text = @label

IF NOT EXISTS (SELECT 1 FROM dbo.Meeting WHERE MeetingID = @prmMeetingID AND IsDeleted = 0)
BEGIN RAISERROR('That meeting is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF @prmNoteDate IS NULL BEGIN RAISERROR('A note needs its day. Nothing was saved.', 16, 1) RETURN END
IF @text IS NULL BEGIN RAISERROR('Write the note, or give it a label. Nothing was saved.', 16, 1) RETURN END
IF @id <> 0 AND NOT EXISTS (SELECT 1 FROM dbo.MeetingNote WHERE MeetingNoteID = @id AND MeetingID = @prmMeetingID)
BEGIN RAISERROR('That note is no longer on this meeting. Nothing was saved.', 16, 1) RETURN END
IF EXISTS (SELECT 1 FROM dbo.MeetingNote WHERE MeetingID = @prmMeetingID AND NoteDate = @prmNoteDate
           AND MeetingNoteID <> @id AND NoteText = @text)
BEGIN RAISERROR('That note is already on this meeting for that day. Nothing was saved.', 16, 1) RETURN END

SET XACT_ABORT ON
BEGIN TRAN
    IF @id <> 0
        UPDATE dbo.MeetingNote
        SET    NoteDate = @prmNoteDate, NoteLabel = @label, NoteText = @text, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
        WHERE  MeetingNoteID = @id
    ELSE
    BEGIN
        INSERT INTO dbo.MeetingNote (MeetingID, NoteDate, NoteLabel, NoteText, CreatedBy)
        VALUES (@prmMeetingID, @prmNoteDate, @label, @text, @prmUser)
        SET @id = CAST(SCOPE_IDENTITY() AS INT)
    END
COMMIT

SELECT @id AS MeetingNoteID

GO
