SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkItem_SetCompletedDate') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkItem_SetCompletedDate
GO
CREATE PROCEDURE dbo.stp_DailyWorkItem_SetCompletedDate
    @prmItemID INT,
    @prmDay    DATE,
    @prmUser   NVARCHAR(100) = NULL
AS

/*

Story 6954 (Daily Work): change the day a closed item (done or skipped) was closed. Tony: "I need to be able to
edit the closed date on an item and a sub item, as I may do the paperwork late and need to adjust the date."
Moves CompletedDate to that day (keeping its time of day) and, for a done item, its "Done: <item>" note too, so
the What I did reports show the tick on the day it really happened. Returns EntryID.

TEST

    BEGIN TRAN; EXEC dbo.stp_DailyWorkItem_SetCompletedDate @prmItemID = 1, @prmDay = '20261203'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
2026-12-05  Felix        New (Story 6954).
2026-12-06  Felix        Story 6981: the messages say "action item" (Leonardo has its own Checklists).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @status VARCHAR(10), @entry INT, @note INT, @done DATETIME
SELECT @status = StatusCode, @entry = DailyWorkEntryID, @note = DoneNoteID, @done = CompletedDate
FROM   dbo.DailyWorkItem WHERE DailyWorkItemID = @prmItemID

IF @entry IS NULL
BEGIN RAISERROR('That action item is not in Echo. Nothing was saved.', 16, 1) RETURN END
IF @status NOT IN ('done', 'skipped')
BEGIN RAISERROR('Only a done or skipped item has a closed date. Nothing was saved.', 16, 1) RETURN END
IF @prmDay IS NULL
BEGIN RAISERROR('Give the day it was closed. Nothing was saved.', 16, 1) RETURN END
IF @prmDay > CAST(GETDATE() AS DATE)
BEGIN RAISERROR('The closed date cannot be in the future. Nothing was saved.', 16, 1) RETURN END

BEGIN TRAN

UPDATE dbo.DailyWorkItem
SET    CompletedDate = CAST(@prmDay AS DATETIME) + CAST(CAST(ISNULL(@done, GETDATE()) AS TIME) AS DATETIME),
       ModifiedBy    = @prmUser,
       ModifiedDate  = GETDATE()
WHERE  DailyWorkItemID = @prmItemID

IF @note IS NOT NULL
    UPDATE dbo.DailyWorkNote SET NoteDate = @prmDay WHERE DailyWorkNoteID = @note

COMMIT

SELECT @entry AS EntryID

GO
