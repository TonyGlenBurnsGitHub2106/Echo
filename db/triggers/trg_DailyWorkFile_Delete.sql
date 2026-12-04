SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkFile_Delete') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkFile_Delete
GO
/*

Trigger trg_DailyWorkFile_Delete on dbo.DailyWorkFile.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into DailyWorkFile_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkFile_Delete ON dbo.DailyWorkFile AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkFile_LOG (IsInsertion, DeletedDate, DailyWorkFileID, DailyWorkEntryID, FileTitle, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, FileNotes, CurrentVersionNumber, UploadedBy, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, GETDATE(), DailyWorkFileID, DailyWorkEntryID, FileTitle, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, FileNotes, CurrentVersionNumber, UploadedBy, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Deleted; END;

GO
