SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_ReviewFile_Insert') IS NOT NULL DROP TRIGGER dbo.trg_ReviewFile_Insert
GO
/*

Trigger trg_ReviewFile_Insert on dbo.ReviewFile.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into ReviewFile_LOG.
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from trg_DailyWorkFile_Insert onto Review's own tables).

*/

CREATE TRIGGER dbo.trg_ReviewFile_Insert ON dbo.ReviewFile AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.ReviewFile_LOG (IsInsertion, ReviewFileID, ReviewID, FileTitle, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, FileNotes, CurrentVersionNumber, UploadedBy, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 1, ReviewFileID, ReviewID, FileTitle, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, FileNotes, CurrentVersionNumber, UploadedBy, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Inserted; END;

GO
