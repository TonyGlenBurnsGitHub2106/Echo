SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingFileFiling_Set') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingFileFiling_Set
GO
CREATE PROCEDURE dbo.stp_MeetingFileFiling_Set
    @prmMeetingID     INT,
    @prmMeetingFileID      INT,
    @prmMeetingFileCategoryID INT       = NULL,   -- NULL or 0 = Staging
    @prmDocumentDate         DATE          = NULL,
    @prmIsImportant          BIT           = 0,
    @prmModifiedBy           NVARCHAR(100) = NULL
AS

/*

Story 6949: set everything the meeting's Files tab organizes about one file -- its category (NULL / 0 = Staging),
its document date and Important. The file must belong to @prmMeetingID. One row per file (unique index),
so a repeat updates, never doubles. Returns the filing row, or no row when the file is not on that meeting.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_MeetingFileFiling_Set 1, 1, 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFileFiling_Set onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from stp_ReviewFileFiling_Set onto Meeting's own tables).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @cat INT = NULLIF(ISNULL(@prmMeetingFileCategoryID, 0), 0)

IF NOT EXISTS (SELECT 1 FROM dbo.MeetingFile WHERE MeetingFileID = @prmMeetingFileID AND MeetingID = @prmMeetingID)
BEGIN
    SELECT TOP 0 MeetingFileID, MeetingFileCategoryID AS FileCategoryID, DocumentDate, IsImportant, FiledDate FROM dbo.MeetingFileFiling
    RETURN
END
IF @cat IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.MeetingFileCategory WHERE MeetingFileCategoryID = @cat)
BEGIN RAISERROR('That category does not exist. Nothing was saved.', 16, 1) RETURN END

BEGIN TRAN
    IF EXISTS (SELECT 1 FROM dbo.MeetingFileFiling WHERE MeetingFileID = @prmMeetingFileID)
        UPDATE dbo.MeetingFileFiling
        SET    FiledDate = CASE WHEN @cat IS NULL THEN NULL
                                WHEN ISNULL(MeetingFileCategoryID, 0) <> @cat THEN GETDATE()
                                ELSE FiledDate END,
               MeetingFileCategoryID = @cat,
               DocumentDate = @prmDocumentDate,
               IsImportant  = ISNULL(@prmIsImportant, 0),
               ModifiedDate = GETDATE(),
               ModifiedBy   = @prmModifiedBy
        WHERE  MeetingFileID = @prmMeetingFileID
    ELSE
        INSERT INTO dbo.MeetingFileFiling (MeetingFileID, MeetingFileCategoryID, DocumentDate, IsImportant, FiledDate, ModifiedBy)
        VALUES (@prmMeetingFileID, @cat, @prmDocumentDate, ISNULL(@prmIsImportant, 0),
                CASE WHEN @cat IS NULL THEN NULL ELSE GETDATE() END, @prmModifiedBy)
COMMIT

SELECT MeetingFileID, MeetingFileCategoryID AS FileCategoryID, DocumentDate, IsImportant, FiledDate
FROM   dbo.MeetingFileFiling
WHERE  MeetingFileID = @prmMeetingFileID

GO
