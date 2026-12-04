SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkFileVersion_Delete') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkFileVersion_Delete
GO
/*

Trigger trg_DailyWorkFileVersion_Delete on dbo.DailyWorkFileVersion.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into DailyWorkFileVersion_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkFileVersion_Delete ON dbo.DailyWorkFileVersion AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkFileVersion_LOG (IsInsertion, DeletedDate, DailyWorkFileVersionID, DailyWorkFileID, VersionNumber, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, ChangeNote, UploadedBy, UploadedDate, CreatedDate)
    SELECT 0, GETDATE(), DailyWorkFileVersionID, DailyWorkFileID, VersionNumber, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, ChangeNote, UploadedBy, UploadedDate, CreatedDate FROM Deleted; END;

GO
