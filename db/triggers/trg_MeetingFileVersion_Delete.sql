SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_MeetingFileVersion_Delete') IS NOT NULL DROP TRIGGER dbo.trg_MeetingFileVersion_Delete
GO
/*

Trigger trg_MeetingFileVersion_Delete on dbo.MeetingFileVersion.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into MeetingFileVersion_LOG.
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from trg_DailyWorkFileVersion_Delete onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from trg_ReviewFileVersion_Delete onto Meeting's own tables).

*/

CREATE TRIGGER dbo.trg_MeetingFileVersion_Delete ON dbo.MeetingFileVersion AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.MeetingFileVersion_LOG (IsInsertion, DeletedDate, MeetingFileVersionID, MeetingFileID, VersionNumber, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, ChangeNote, UploadedBy, UploadedDate, CreatedDate)
    SELECT 0, GETDATE(), MeetingFileVersionID, MeetingFileID, VersionNumber, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, ChangeNote, UploadedBy, UploadedDate, CreatedDate FROM Deleted; END;

GO
