SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkNoteFile_Link') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkNoteFile_Link
GO
CREATE PROCEDURE dbo.stp_DailyWorkNoteFile_Link
    @prmDailyWorkNoteID INT,
    @prmDailyWorkFileID INT,
    @prmCreatedBy       NVARCHAR(100) = NULL
AS
/*
Story 7002: link one of a story's files to one of the same story's notes. Tony (2026-12-07): "If I link to a note, it
should automatically also link to the story, under a notes link category." The file already belongs to the story
(DailyWorkFile.DailyWorkEntryID); when it is still in Staging (no category) it is filed under "Notes" (made when
missing). A file already filed elsewhere keeps its category. Validates everything before the first write; refuses a
repeat link. Returns the link row (NoteID, FileID, the file's category).

TEST
----
    BEGIN TRAN; EXEC dbo.stp_DailyWorkNoteFile_Link 1, 1, N'felix'; ROLLBACK

VERSION HISTORY
Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-07  Felix        New (Story 7002, Echo Story 5653: link files to a Daily Work note).
*/
SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @noteEntry INT, @fileEntry INT, @cat INT
SELECT @noteEntry = DailyWorkEntryID FROM dbo.DailyWorkNote WHERE DailyWorkNoteID = @prmDailyWorkNoteID
SELECT @fileEntry = DailyWorkEntryID FROM dbo.DailyWorkFile WHERE DailyWorkFileID = @prmDailyWorkFileID

IF @noteEntry IS NULL BEGIN RAISERROR('That note no longer exists. Nothing was saved.', 16, 1) RETURN END
IF @fileEntry IS NULL BEGIN RAISERROR('That file no longer exists. Nothing was saved.', 16, 1) RETURN END
IF @noteEntry <> @fileEntry BEGIN RAISERROR('That file belongs to another story. Nothing was saved.', 16, 1) RETURN END
IF EXISTS (SELECT 1 FROM dbo.DailyWorkNoteFile WHERE DailyWorkNoteID = @prmDailyWorkNoteID AND DailyWorkFileID = @prmDailyWorkFileID)
BEGIN RAISERROR('That file is already linked to this note. Nothing was saved.', 16, 1) RETURN END

BEGIN TRAN
    INSERT INTO dbo.DailyWorkNoteFile (DailyWorkNoteID, DailyWorkFileID, CreatedBy)
    VALUES (@prmDailyWorkNoteID, @prmDailyWorkFileID, @prmCreatedBy)

    -- Still in Staging: file it under "Notes" on the story.
    IF NOT EXISTS (SELECT 1 FROM dbo.DailyWorkFileFiling WHERE DailyWorkFileID = @prmDailyWorkFileID AND DailyWorkFileCategoryID IS NOT NULL)
    BEGIN
        SELECT @cat = DailyWorkFileCategoryID FROM dbo.DailyWorkFileCategory WHERE CategoryName = N'Notes'
        IF @cat IS NULL
        BEGIN
            INSERT INTO dbo.DailyWorkFileCategory (CategoryName, SortOrder)
            VALUES (N'Notes', (SELECT ISNULL(MAX(SortOrder), 0) + 10 FROM dbo.DailyWorkFileCategory))
            SET @cat = SCOPE_IDENTITY()
        END
        IF EXISTS (SELECT 1 FROM dbo.DailyWorkFileFiling WHERE DailyWorkFileID = @prmDailyWorkFileID)
            UPDATE dbo.DailyWorkFileFiling
            SET    DailyWorkFileCategoryID = @cat, FiledDate = GETDATE(), ModifiedDate = GETDATE(), ModifiedBy = @prmCreatedBy
            WHERE  DailyWorkFileID = @prmDailyWorkFileID
        ELSE
            INSERT INTO dbo.DailyWorkFileFiling (DailyWorkFileID, DailyWorkFileCategoryID, IsImportant, FiledDate, ModifiedBy)
            VALUES (@prmDailyWorkFileID, @cat, 0, GETDATE(), @prmCreatedBy)
    END
COMMIT

SELECT nf.DailyWorkNoteID AS NoteID, nf.DailyWorkFileID AS FileID, c.CategoryName
FROM   dbo.DailyWorkNoteFile nf
LEFT JOIN dbo.DailyWorkFileFiling fl ON fl.DailyWorkFileID = nf.DailyWorkFileID
LEFT JOIN dbo.DailyWorkFileCategory c ON c.DailyWorkFileCategoryID = fl.DailyWorkFileCategoryID
WHERE  nf.DailyWorkNoteID = @prmDailyWorkNoteID AND nf.DailyWorkFileID = @prmDailyWorkFileID
GO
