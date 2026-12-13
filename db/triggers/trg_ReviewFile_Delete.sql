SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_ReviewFile_Delete') IS NOT NULL DROP TRIGGER dbo.trg_ReviewFile_Delete
GO
/*

Trigger trg_ReviewFile_Delete on dbo.ReviewFile.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into ReviewFile_LOG.
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from trg_DailyWorkFile_Delete onto Review's own tables).

*/

CREATE TRIGGER dbo.trg_ReviewFile_Delete ON dbo.ReviewFile AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.ReviewFile_LOG (IsInsertion, DeletedDate, ReviewFileID, ReviewID, FileTitle, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, FileNotes, CurrentVersionNumber, UploadedBy, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, GETDATE(), ReviewFileID, ReviewID, FileTitle, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, FileNotes, CurrentVersionNumber, UploadedBy, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Deleted; END;

GO
