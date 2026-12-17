SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingFile_Save') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingFile_Save
GO
CREATE PROCEDURE dbo.stp_MeetingFile_Save
    @prmMeetingFileID   INT,
    @prmMeetingID  INT            = NULL,
    @prmFileTitle         NVARCHAR(300)  = NULL,
    @prmOriginalFileName  NVARCHAR(300)  = NULL,
    @prmStoredFolder      NVARCHAR(400)  = NULL,
    @prmStoredFileName    NVARCHAR(400)  = NULL,
    @prmContentType       NVARCHAR(200)  = NULL,
    @prmFileSizeBytes     BIGINT         = 0,
    @prmFileNotes         NVARCHAR(MAX)  = NULL,   -- Story 6957: no cap (was 1000)
    @prmBy                NVARCHAR(100)  = NULL
AS

/*

Story 6949: add a file to a meeting (@prmMeetingFileID <= 0: the bytes are already written by the
service, in @prmStoredFolder under @prmStoredFileName), or change a file's title and notes (> 0). A blank title
takes the file name. Returns MeetingFileID (0 = no such file to change).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_MeetingFile_Save 0, 1, N'Spec', N'spec.pdf', N'C:\EchoFiles\DailyWork', N'1/ab12cd34-spec.pdf', N'application/pdf', 1200, NULL, 'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFile_Save onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from stp_ReviewFile_Save onto Meeting's own tables).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @id    INT = ISNULL(@prmMeetingFileID, 0)
DECLARE @title NVARCHAR(300) = NULLIF(LTRIM(RTRIM(ISNULL(@prmFileTitle, N''))), N'')

IF @id <= 0
BEGIN
    IF NOT EXISTS (SELECT 1 FROM dbo.Meeting WHERE MeetingID = @prmMeetingID)
    BEGIN RAISERROR('That meeting is not in Echo. Nothing was saved.', 16, 1) RETURN END
    IF LTRIM(RTRIM(ISNULL(@prmStoredFileName, N''))) = N'' OR LTRIM(RTRIM(ISNULL(@prmStoredFolder, N''))) = N''
    BEGIN RAISERROR('The file has no stored copy. Nothing was saved.', 16, 1) RETURN END
    INSERT INTO dbo.MeetingFile (MeetingID, FileTitle, OriginalFileName, StoredFolder, StoredFileName, ContentType,
                                   FileSizeBytes, FileNotes, UploadedBy, CreatedBy)
    VALUES (@prmMeetingID, ISNULL(@title, @prmOriginalFileName), @prmOriginalFileName, @prmStoredFolder, @prmStoredFileName,
            @prmContentType, ISNULL(@prmFileSizeBytes, 0), NULLIF(LTRIM(RTRIM(ISNULL(@prmFileNotes, N''))), N''), @prmBy, @prmBy)
    SET @id = SCOPE_IDENTITY()
END
ELSE
BEGIN
    IF @title IS NULL BEGIN RAISERROR('A file needs a title. Nothing was saved.', 16, 1) RETURN END
    UPDATE dbo.MeetingFile
    SET    FileTitle = @title, FileNotes = NULLIF(LTRIM(RTRIM(ISNULL(@prmFileNotes, N''))), N''),
           ModifiedBy = @prmBy, ModifiedDate = GETDATE()
    WHERE  MeetingFileID = @id
    IF @@ROWCOUNT = 0 SET @id = 0
END

SELECT @id AS MeetingFileID

GO
