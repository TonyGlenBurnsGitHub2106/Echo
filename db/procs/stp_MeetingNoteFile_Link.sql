SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingNoteFile_Link') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingNoteFile_Link
GO
CREATE PROCEDURE dbo.stp_MeetingNoteFile_Link
    @prmMeetingNoteID INT,
    @prmMeetingFileID INT,
    @prmCreatedBy       NVARCHAR(100) = NULL
AS
/*
Leonardo Story 7115 (from Story 7002): link one of a meeting's files to one of the same meeting's notes, as a story's notes do. Tony
(2026-12-07, of stories): "If I link to a note, it should automatically also link to the story, under a notes link category." The file already belongs to the meeting
(MeetingFile.MeetingID); when it is still in Staging (no category) it is filed under "Notes" (made when
missing). A file already filed elsewhere keeps its category. Validates everything before the first write; refuses a
repeat link. Returns the link row (NoteID, FileID, the file's category).

TEST
----
    BEGIN TRAN; EXEC dbo.stp_MeetingNoteFile_Link 1, 1, N'felix'; ROLLBACK

VERSION HISTORY
Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-07  Felix        New (Story 7002, Echo Story 5653: link files to a Daily Work note).
2026-12-17  Felix        Leonardo Story 7115: copied from stp_DailyWorkNoteFile_Link onto Meeting's tables.
*/
SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @noteEntry INT, @fileEntry INT, @cat INT
SELECT @noteEntry = MeetingID FROM dbo.MeetingNote WHERE MeetingNoteID = @prmMeetingNoteID
SELECT @fileEntry = MeetingID FROM dbo.MeetingFile WHERE MeetingFileID = @prmMeetingFileID

IF @noteEntry IS NULL BEGIN RAISERROR('That note no longer exists. Nothing was saved.', 16, 1) RETURN END
IF @fileEntry IS NULL BEGIN RAISERROR('That file no longer exists. Nothing was saved.', 16, 1) RETURN END
IF @noteEntry <> @fileEntry BEGIN RAISERROR('That file belongs to another meeting. Nothing was saved.', 16, 1) RETURN END
IF EXISTS (SELECT 1 FROM dbo.MeetingNoteFile WHERE MeetingNoteID = @prmMeetingNoteID AND MeetingFileID = @prmMeetingFileID)
BEGIN RAISERROR('That file is already linked to this note. Nothing was saved.', 16, 1) RETURN END

BEGIN TRAN
    INSERT INTO dbo.MeetingNoteFile (MeetingNoteID, MeetingFileID, CreatedBy)
    VALUES (@prmMeetingNoteID, @prmMeetingFileID, @prmCreatedBy)

    -- Still in Staging: file it under "Notes" on the meeting.
    IF NOT EXISTS (SELECT 1 FROM dbo.MeetingFileFiling WHERE MeetingFileID = @prmMeetingFileID AND MeetingFileCategoryID IS NOT NULL)
    BEGIN
        SELECT @cat = MeetingFileCategoryID FROM dbo.MeetingFileCategory WHERE CategoryName = N'Notes'
        IF @cat IS NULL
        BEGIN
            INSERT INTO dbo.MeetingFileCategory (CategoryName, SortOrder)
            VALUES (N'Notes', (SELECT ISNULL(MAX(SortOrder), 0) + 10 FROM dbo.MeetingFileCategory))
            SET @cat = SCOPE_IDENTITY()
        END
        IF EXISTS (SELECT 1 FROM dbo.MeetingFileFiling WHERE MeetingFileID = @prmMeetingFileID)
            UPDATE dbo.MeetingFileFiling
            SET    MeetingFileCategoryID = @cat, FiledDate = GETDATE(), ModifiedDate = GETDATE(), ModifiedBy = @prmCreatedBy
            WHERE  MeetingFileID = @prmMeetingFileID
        ELSE
            INSERT INTO dbo.MeetingFileFiling (MeetingFileID, MeetingFileCategoryID, IsImportant, FiledDate, ModifiedBy)
            VALUES (@prmMeetingFileID, @cat, 0, GETDATE(), @prmCreatedBy)
    END
COMMIT

SELECT nf.MeetingNoteID AS NoteID, nf.MeetingFileID AS FileID, c.CategoryName
FROM   dbo.MeetingNoteFile nf
LEFT JOIN dbo.MeetingFileFiling fl ON fl.MeetingFileID = nf.MeetingFileID
LEFT JOIN dbo.MeetingFileCategory c ON c.MeetingFileCategoryID = fl.MeetingFileCategoryID
WHERE  nf.MeetingNoteID = @prmMeetingNoteID AND nf.MeetingFileID = @prmMeetingFileID
GO
