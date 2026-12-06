SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkNote_Add') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkNote_Add
GO
CREATE PROCEDURE dbo.stp_DailyWorkNote_Add
    @prmDailyWorkEntryID INT,
    @prmNoteDate         DATE,
    @prmNoteText         NVARCHAR(MAX),
    @prmUser             NVARCHAR(100) = NULL,
    @prmDailyWorkItemID  INT           = NULL,  -- Story 6936: a note written on a checklist item
    @prmNoteLabel        NVARCHAR(200) = NULL   -- Story 6949: its rolled-up line (blank = the first line shows)
AS

/*

Story 6935 (Daily Work): add ONE dated note to a story, from the Note modal, without saving the
rest of the story. (stp_DailyWorkEntry_Save still replaces the whole set when the story form is
saved.) Validates everything before the write; refuses the same text on the same day of the same
story, so a double tap cannot post it twice. Returns DailyWorkNoteID.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkNote_Add @prmDailyWorkEntryID = 1, @prmNoteDate = '20261204', @prmNoteText = N'Test'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6935).
2026-12-04  Felix        Story 6936: @prmDailyWorkItemID, a note on one of the story's checklist items.
2026-12-04  Felix        Story 6949: @prmNoteLabel.
2026-12-06  Felix        Story 6981: the messages say "action item" (Leonardo has its own Checklists).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @text NVARCHAR(MAX) = LTRIM(RTRIM(ISNULL(@prmNoteText, N'')))
DECLARE @label NVARCHAR(200) = NULLIF(LTRIM(RTRIM(ISNULL(@prmNoteLabel, N''))), N'')

IF @text = N''
BEGIN
    RAISERROR('Write the note first. Nothing was saved.', 16, 1)
    RETURN
END
IF @prmNoteDate IS NULL
BEGIN
    RAISERROR('A note needs its day. Nothing was saved.', 16, 1)
    RETURN
END
IF NOT EXISTS (SELECT 1 FROM dbo.DailyWorkEntry WHERE DailyWorkEntryID = @prmDailyWorkEntryID)
BEGIN
    RAISERROR('That story is no longer in Echo. Nothing was saved.', 16, 1)
    RETURN
END
IF @prmDailyWorkItemID IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.DailyWorkItem WHERE DailyWorkItemID = @prmDailyWorkItemID AND DailyWorkEntryID = @prmDailyWorkEntryID)
BEGIN
    RAISERROR('That action item is no longer on this story. Nothing was saved.', 16, 1)
    RETURN
END
IF EXISTS (SELECT 1 FROM dbo.DailyWorkNote
           WHERE  DailyWorkEntryID = @prmDailyWorkEntryID
             AND  NoteDate = @prmNoteDate
             AND  NoteText COLLATE Latin1_General_BIN2 = @text COLLATE Latin1_General_BIN2)
BEGIN
    RAISERROR('That note is already on this story for that day. Nothing was saved.', 16, 1)
    RETURN
END

DECLARE @id INT

BEGIN TRAN

    INSERT INTO dbo.DailyWorkNote (DailyWorkEntryID, NoteDate, NoteText, CreatedBy, DailyWorkItemID, NoteLabel)
    VALUES (@prmDailyWorkEntryID, @prmNoteDate, @text, @prmUser, @prmDailyWorkItemID, @label)
    SET @id = SCOPE_IDENTITY()

    UPDATE dbo.DailyWorkEntry
    SET    ModifiedBy = @prmUser, ModifiedDate = GETDATE()
    WHERE  DailyWorkEntryID = @prmDailyWorkEntryID

COMMIT

SELECT @id AS DailyWorkNoteID

GO
