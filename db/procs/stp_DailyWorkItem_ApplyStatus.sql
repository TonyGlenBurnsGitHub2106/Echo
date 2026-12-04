SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkItem_ApplyStatus') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkItem_ApplyStatus
GO
CREATE PROCEDURE dbo.stp_DailyWorkItem_ApplyStatus
    @prmItemID     INT,
    @prmStatusCode VARCHAR(10),
    @prmDay        DATE,
    @prmUser       NVARCHAR(100) = NULL
AS

/*

Story 6936 (Daily Work checklists): set ONE item's status and keep its Done note in step. Silent (no
result set): it is called inside the callers' transactions by stp_DailyWorkItem_SetStatus and
stp_DailyWorkItem_RollUp, never by Java.

  -> done     writes "Done: <item>" as a note on the story, dated @prmDay, and remembers it (DoneNoteID)
  -> open     takes that note back and clears CompletedDate
  -> skipped  takes the note back (nothing was done) and stamps CompletedDate

Tony: "When I check them off, they should then link to daily work, as a task done that day."

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkItem_ApplyStatus @prmItemID = 1, @prmStatusCode = 'done', @prmDay = '20261204'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6936).
2026-12-04  Felix        Story 6949: five statuses (open, inprogress, blocked, done, skipped);
                         CompletedDate only for the two closed ones.

*/

SET NOCOUNT ON

DECLARE @old VARCHAR(10), @entry INT, @title NVARCHAR(300), @note INT
SELECT @old = StatusCode, @entry = DailyWorkEntryID, @title = ItemTitle, @note = DoneNoteID
FROM   dbo.DailyWorkItem WHERE DailyWorkItemID = @prmItemID

IF @old IS NULL OR @old = @prmStatusCode RETURN

IF @note IS NOT NULL
BEGIN
    UPDATE dbo.DailyWorkItem SET DoneNoteID = NULL WHERE DailyWorkItemID = @prmItemID
    DELETE FROM dbo.DailyWorkNote WHERE DailyWorkNoteID = @note
    SET @note = NULL
END

IF @prmStatusCode = 'done'
BEGIN
    INSERT INTO dbo.DailyWorkNote (DailyWorkEntryID, NoteDate, NoteText, CreatedBy, DailyWorkItemID)
    VALUES (@entry, ISNULL(@prmDay, CAST(GETDATE() AS DATE)), N'Done: ' + @title, @prmUser, @prmItemID)
    SET @note = SCOPE_IDENTITY()
END

UPDATE dbo.DailyWorkItem
SET    StatusCode    = @prmStatusCode,
       DoneNoteID    = @note,
       CompletedDate = CASE WHEN @prmStatusCode IN ('done', 'skipped') THEN GETDATE() ELSE NULL END,
       ModifiedBy    = @prmUser,
       ModifiedDate  = GETDATE()
WHERE  DailyWorkItemID = @prmItemID

GO
