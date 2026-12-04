SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkFileCategory_Delete') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkFileCategory_Delete
GO
/*

Trigger trg_DailyWorkFileCategory_Delete on dbo.DailyWorkFileCategory.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into DailyWorkFileCategory_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkFileCategory_Delete ON dbo.DailyWorkFileCategory AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkFileCategory_LOG (IsInsertion, DeletedDate, DailyWorkFileCategoryID, CategoryName, ColorHex, SortOrder, CreatedDate, ModifiedDate)
    SELECT 0, GETDATE(), DailyWorkFileCategoryID, CategoryName, ColorHex, SortOrder, CreatedDate, ModifiedDate FROM Deleted; END;

GO
