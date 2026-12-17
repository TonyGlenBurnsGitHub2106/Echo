SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_MeetingFile_Update') IS NOT NULL DROP TRIGGER dbo.trg_MeetingFile_Update
GO
/*

Trigger trg_MeetingFile_Update on dbo.MeetingFile.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into MeetingFile_LOG.
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from trg_DailyWorkFile_Update onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from trg_ReviewFile_Update onto Meeting's own tables).

*/

CREATE TRIGGER dbo.trg_MeetingFile_Update ON dbo.MeetingFile AFTER UPDATE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.MeetingFile_LOG (IsInsertion, MeetingFileID, MeetingID, FileTitle, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, FileNotes, CurrentVersionNumber, UploadedBy, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, MeetingFileID, MeetingID, FileTitle, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, FileNotes, CurrentVersionNumber, UploadedBy, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Inserted; END;

GO
