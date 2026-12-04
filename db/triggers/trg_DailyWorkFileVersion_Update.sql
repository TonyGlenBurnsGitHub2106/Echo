SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkFileVersion_Update') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkFileVersion_Update
GO
/*

Trigger trg_DailyWorkFileVersion_Update on dbo.DailyWorkFileVersion.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into DailyWorkFileVersion_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkFileVersion_Update ON dbo.DailyWorkFileVersion AFTER UPDATE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkFileVersion_LOG (IsInsertion, DailyWorkFileVersionID, DailyWorkFileID, VersionNumber, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, ChangeNote, UploadedBy, UploadedDate, CreatedDate)
    SELECT 0, DailyWorkFileVersionID, DailyWorkFileID, VersionNumber, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, ChangeNote, UploadedBy, UploadedDate, CreatedDate FROM Inserted; END;

GO
