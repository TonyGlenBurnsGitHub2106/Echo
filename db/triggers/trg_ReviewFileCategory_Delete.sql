SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_ReviewFileCategory_Delete') IS NOT NULL DROP TRIGGER dbo.trg_ReviewFileCategory_Delete
GO
/*

Trigger trg_ReviewFileCategory_Delete on dbo.ReviewFileCategory.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into ReviewFileCategory_LOG.
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from trg_DailyWorkFileCategory_Delete onto Review's own tables).

*/

CREATE TRIGGER dbo.trg_ReviewFileCategory_Delete ON dbo.ReviewFileCategory AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.ReviewFileCategory_LOG (IsInsertion, DeletedDate, ReviewFileCategoryID, CategoryName, ColorHex, SortOrder, CreatedDate, ModifiedDate)
    SELECT 0, GETDATE(), ReviewFileCategoryID, CategoryName, ColorHex, SortOrder, CreatedDate, ModifiedDate FROM Deleted; END;

GO
