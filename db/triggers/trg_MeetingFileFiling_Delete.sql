SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_MeetingFileFiling_Delete') IS NOT NULL DROP TRIGGER dbo.trg_MeetingFileFiling_Delete
GO
/*

Trigger trg_MeetingFileFiling_Delete on dbo.MeetingFileFiling.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into MeetingFileFiling_LOG.
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from trg_DailyWorkFileFiling_Delete onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from trg_ReviewFileFiling_Delete onto Meeting's own tables).

*/

CREATE TRIGGER dbo.trg_MeetingFileFiling_Delete ON dbo.MeetingFileFiling AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.MeetingFileFiling_LOG (IsInsertion, DeletedDate, MeetingFileFilingID, MeetingFileID, MeetingFileCategoryID, DocumentDate, IsImportant, FiledDate, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, GETDATE(), MeetingFileFilingID, MeetingFileID, MeetingFileCategoryID, DocumentDate, IsImportant, FiledDate, CreatedDate, ModifiedBy, ModifiedDate FROM Deleted; END;

GO
