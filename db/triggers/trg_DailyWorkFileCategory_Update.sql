SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkFileCategory_Update') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkFileCategory_Update
GO
/*

Trigger trg_DailyWorkFileCategory_Update on dbo.DailyWorkFileCategory.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into DailyWorkFileCategory_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkFileCategory_Update ON dbo.DailyWorkFileCategory AFTER UPDATE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkFileCategory_LOG (IsInsertion, DailyWorkFileCategoryID, CategoryName, ColorHex, SortOrder, CreatedDate, ModifiedDate)
    SELECT 0, DailyWorkFileCategoryID, CategoryName, ColorHex, SortOrder, CreatedDate, ModifiedDate FROM Inserted; END;

GO
