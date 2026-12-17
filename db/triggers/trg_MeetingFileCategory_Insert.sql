SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_MeetingFileCategory_Insert') IS NOT NULL DROP TRIGGER dbo.trg_MeetingFileCategory_Insert
GO
/*

Trigger trg_MeetingFileCategory_Insert on dbo.MeetingFileCategory.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into MeetingFileCategory_LOG.
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from trg_DailyWorkFileCategory_Insert onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from trg_ReviewFileCategory_Insert onto Meeting's own tables).

*/

CREATE TRIGGER dbo.trg_MeetingFileCategory_Insert ON dbo.MeetingFileCategory AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.MeetingFileCategory_LOG (IsInsertion, MeetingFileCategoryID, CategoryName, ColorHex, SortOrder, CreatedDate, ModifiedDate)
    SELECT 1, MeetingFileCategoryID, CategoryName, ColorHex, SortOrder, CreatedDate, ModifiedDate FROM Inserted; END;

GO
