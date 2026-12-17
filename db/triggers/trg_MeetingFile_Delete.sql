SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_MeetingFile_Delete') IS NOT NULL DROP TRIGGER dbo.trg_MeetingFile_Delete
GO
/*

Trigger trg_MeetingFile_Delete on dbo.MeetingFile.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into MeetingFile_LOG.
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from trg_DailyWorkFile_Delete onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from trg_ReviewFile_Delete onto Meeting's own tables).

*/

CREATE TRIGGER dbo.trg_MeetingFile_Delete ON dbo.MeetingFile AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.MeetingFile_LOG (IsInsertion, DeletedDate, MeetingFileID, MeetingID, FileTitle, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, FileNotes, CurrentVersionNumber, UploadedBy, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, GETDATE(), MeetingFileID, MeetingID, FileTitle, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, FileNotes, CurrentVersionNumber, UploadedBy, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Deleted; END;

GO
