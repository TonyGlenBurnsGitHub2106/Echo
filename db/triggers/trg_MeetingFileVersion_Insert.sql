SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_MeetingFileVersion_Insert') IS NOT NULL DROP TRIGGER dbo.trg_MeetingFileVersion_Insert
GO
/*

Trigger trg_MeetingFileVersion_Insert on dbo.MeetingFileVersion.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into MeetingFileVersion_LOG.
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from trg_DailyWorkFileVersion_Insert onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from trg_ReviewFileVersion_Insert onto Meeting's own tables).

*/

CREATE TRIGGER dbo.trg_MeetingFileVersion_Insert ON dbo.MeetingFileVersion AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.MeetingFileVersion_LOG (IsInsertion, MeetingFileVersionID, MeetingFileID, VersionNumber, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, ChangeNote, UploadedBy, UploadedDate, CreatedDate)
    SELECT 1, MeetingFileVersionID, MeetingFileID, VersionNumber, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes, ChangeNote, UploadedBy, UploadedDate, CreatedDate FROM Inserted; END;

GO
