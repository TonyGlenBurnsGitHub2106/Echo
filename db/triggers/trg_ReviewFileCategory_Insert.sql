SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_ReviewFileCategory_Insert') IS NOT NULL DROP TRIGGER dbo.trg_ReviewFileCategory_Insert
GO
/*

Trigger trg_ReviewFileCategory_Insert on dbo.ReviewFileCategory.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into ReviewFileCategory_LOG.
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from trg_DailyWorkFileCategory_Insert onto Review's own tables).

*/

CREATE TRIGGER dbo.trg_ReviewFileCategory_Insert ON dbo.ReviewFileCategory AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.ReviewFileCategory_LOG (IsInsertion, ReviewFileCategoryID, CategoryName, ColorHex, SortOrder, CreatedDate, ModifiedDate)
    SELECT 1, ReviewFileCategoryID, CategoryName, ColorHex, SortOrder, CreatedDate, ModifiedDate FROM Inserted; END;

GO
