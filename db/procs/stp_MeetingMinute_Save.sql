SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingMinute_Save') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingMinute_Save
GO
CREATE PROCEDURE dbo.stp_MeetingMinute_Save
    @prmMeetingMinuteID INT,
    @prmMeetingID       INT,
    @prmKindCode        VARCHAR(10),
    @prmMinuteText      NVARCHAR(2000),
    @prmContactID       INT           = NULL,
    @prmDueDate         DATE          = NULL,
    @prmIsDone          BIT           = 0,
    @prmUser            NVARCHAR(100) = NULL
AS

/*

Add a line to a meeting's minutes (@prmMeetingMinuteID = 0, it goes at the end) or change one. Kind: note, decision
or action. The contact is optional (who said it, or who owns the action). Only an action has a due day and a done mark;
on a note or a decision they are cleared. Refused before any write: a gone meeting, a gone line, a bad kind, no words, a
contact not in Echo, and the same words of the same kind on the meeting again. Returns MeetingMinuteID.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_MeetingMinute_Save 0, 1, 'action', N'Send the report', 3, '20261220', 0, N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7115 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

DECLARE @id   INT            = ISNULL(@prmMeetingMinuteID, 0)
DECLARE @kind VARCHAR(10)    = LOWER(LTRIM(RTRIM(ISNULL(@prmKindCode, 'note'))))
DECLARE @text NVARCHAR(2000) = NULLIF(LTRIM(RTRIM(ISNULL(@prmMinuteText, N''))), N'')
DECLARE @due  DATE           = CASE WHEN @kind = 'action' THEN @prmDueDate END
DECLARE @done BIT            = CASE WHEN @kind = 'action' THEN ISNULL(@prmIsDone, 0) ELSE 0 END

IF NOT EXISTS (SELECT 1 FROM dbo.Meeting WHERE MeetingID = @prmMeetingID AND IsDeleted = 0)
BEGIN RAISERROR('That meeting is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF @kind NOT IN ('note', 'decision', 'action') BEGIN RAISERROR('A minute is a note, a decision or an action item. Nothing was saved.', 16, 1) RETURN END
IF @text IS NULL BEGIN RAISERROR('Write what was said, decided or to be done. Nothing was saved.', 16, 1) RETURN END
IF @id <> 0 AND NOT EXISTS (SELECT 1 FROM dbo.MeetingMinute WHERE MeetingMinuteID = @id AND MeetingID = @prmMeetingID)
BEGIN RAISERROR('That line is no longer in these minutes. Nothing was saved.', 16, 1) RETURN END
IF @prmContactID IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.Contact WHERE ContactID = @prmContactID)
BEGIN RAISERROR('That contact is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF EXISTS (SELECT 1 FROM dbo.MeetingMinute WHERE MeetingID = @prmMeetingID AND MeetingMinuteID <> @id AND KindCode = @kind AND MinuteText = @text)
BEGIN RAISERROR('That line is already in these minutes. Nothing was saved.', 16, 1) RETURN END

SET XACT_ABORT ON
BEGIN TRAN
    IF @id <> 0
        UPDATE dbo.MeetingMinute
        SET    KindCode = @kind, MinuteText = @text, ContactID = @prmContactID, DueDate = @due, IsDone = @done,
               ModifiedBy = @prmUser, ModifiedDate = GETDATE()
        WHERE  MeetingMinuteID = @id
    ELSE
    BEGIN
        INSERT INTO dbo.MeetingMinute (MeetingID, KindCode, MinuteText, ContactID, DueDate, IsDone, SortOrder, CreatedBy)
        VALUES (@prmMeetingID, @kind, @text, @prmContactID, @due, @done,
                ISNULL((SELECT MAX(SortOrder) FROM dbo.MeetingMinute WITH (UPDLOCK, HOLDLOCK) WHERE MeetingID = @prmMeetingID), 0) + 10, @prmUser)
        SET @id = CAST(SCOPE_IDENTITY() AS INT)
    END
COMMIT

SELECT @id AS MeetingMinuteID

GO
