SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_MeetingFileCategory_Delete') IS NOT NULL DROP TRIGGER dbo.trg_MeetingFileCategory_Delete
GO
/*

Trigger trg_MeetingFileCategory_Delete on dbo.MeetingFileCategory.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into MeetingFileCategory_LOG.
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from trg_DailyWorkFileCategory_Delete onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from trg_ReviewFileCategory_Delete onto Meeting's own tables).

*/

CREATE TRIGGER dbo.trg_MeetingFileCategory_Delete ON dbo.MeetingFileCategory AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.MeetingFileCategory_LOG (IsInsertion, DeletedDate, MeetingFileCategoryID, CategoryName, ColorHex, SortOrder, CreatedDate, ModifiedDate)
    SELECT 0, GETDATE(), MeetingFileCategoryID, CategoryName, ColorHex, SortOrder, CreatedDate, ModifiedDate FROM Deleted; END;

GO
