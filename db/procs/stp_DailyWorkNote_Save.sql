SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkNote_Save') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkNote_Save
GO
CREATE PROCEDURE dbo.stp_DailyWorkNote_Save
    @prmDailyWorkNoteID INT,
    @prmNoteDate        DATE,
    @prmNoteText        NVARCHAR(MAX),
    @prmUser            NVARCHAR(100) = NULL,
    @prmNoteLabel       NVARCHAR(200) = NULL   -- its rolled-up line; blank = none (the first line shows)
AS

/*

Story 6949 (Daily Work): change ONE note's day and text, from the note's own Edit sheet.
Tony (2026-12-04): "I don't see a way to add/edit/delete notes. I see how to add them."
Validates everything before the write. Returns the number of rows changed (0 = not found).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkNote_Save @prmDailyWorkNoteID = 1, @prmNoteDate = '20261204', @prmNoteText = N'Test'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949).
2026-12-04  Felix        Story 6949: @prmNoteLabel (Tony: "Notes need a label").

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @text NVARCHAR(MAX) = LTRIM(RTRIM(ISNULL(@prmNoteText, N'')))
DECLARE @label NVARCHAR(200) = NULLIF(LTRIM(RTRIM(ISNULL(@prmNoteLabel, N''))), N'')
DECLARE @entry INT = (SELECT DailyWorkEntryID FROM dbo.DailyWorkNote WHERE DailyWorkNoteID = @prmDailyWorkNoteID)

IF @entry IS NULL
BEGIN
    SELECT 0 AS Changed
    RETURN
END
IF @text = N''
BEGIN
    RAISERROR('Write the note first. To remove it, use Delete. Nothing was saved.', 16, 1)
    RETURN
END
IF @prmNoteDate IS NULL
BEGIN
    RAISERROR('A note needs its day. Nothing was saved.', 16, 1)
    RETURN
END
IF EXISTS (SELECT 1 FROM dbo.DailyWorkNote
           WHERE  DailyWorkEntryID = @entry
             AND  DailyWorkNoteID <> @prmDailyWorkNoteID
             AND  NoteDate = @prmNoteDate
             AND  NoteText COLLATE Latin1_General_BIN2 = @text COLLATE Latin1_General_BIN2)
BEGIN
    RAISERROR('That note is already on this story for that day. Nothing was saved.', 16, 1)
    RETURN
END

BEGIN TRAN

    UPDATE dbo.DailyWorkNote
    SET    NoteDate = @prmNoteDate, NoteText = @text, NoteLabel = @label, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
    WHERE  DailyWorkNoteID = @prmDailyWorkNoteID

    UPDATE dbo.DailyWorkEntry
    SET    ModifiedBy = @prmUser, ModifiedDate = GETDATE()
    WHERE  DailyWorkEntryID = @entry

COMMIT

SELECT 1 AS Changed

GO
