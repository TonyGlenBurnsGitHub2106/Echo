SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_ReviewFileVersion_Delete') IS NOT NULL DROP TRIGGER dbo.trg_ReviewFileVersion_Delete
GO
/*

Trigger trg_ReviewFileVersion_Delete on dbo.ReviewFileVersion.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into ReviewFileVersion_LOG.
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from trg_DailyWorkFileVersion_Delete onto Review's own tables).

*/

CREATE TRIGGER dbo.trg_ReviewFileVersion_Delete ON dbo.ReviewFileVersion AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.ReviewFileVersion_LOG (IsInsertion, DeletedDate, ReviewFileVersionID, ReviewFileID, VersionNumber, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, ChangeNote, UploadedBy, UploadedDate, CreatedDate)
    SELECT 0, GETDATE(), ReviewFileVersionID, ReviewFileID, VersionNumber, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, ChangeNote, UploadedBy, UploadedDate, CreatedDate FROM Deleted; END;

GO
