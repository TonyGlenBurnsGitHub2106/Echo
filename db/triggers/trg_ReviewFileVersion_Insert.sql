SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_ReviewFileVersion_Insert') IS NOT NULL DROP TRIGGER dbo.trg_ReviewFileVersion_Insert
GO
/*

Trigger trg_ReviewFileVersion_Insert on dbo.ReviewFileVersion.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into ReviewFileVersion_LOG.
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from trg_DailyWorkFileVersion_Insert onto Review's own tables).

*/

CREATE TRIGGER dbo.trg_ReviewFileVersion_Insert ON dbo.ReviewFileVersion AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.ReviewFileVersion_LOG (IsInsertion, ReviewFileVersionID, ReviewFileID, VersionNumber, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, ChangeNote, UploadedBy, UploadedDate, CreatedDate)
    SELECT 1, ReviewFileVersionID, ReviewFileID, VersionNumber, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, ChangeNote, UploadedBy, UploadedDate, CreatedDate FROM Inserted; END;

GO
