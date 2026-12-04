SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkFileCategory_Insert') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkFileCategory_Insert
GO
/*

Trigger trg_DailyWorkFileCategory_Insert on dbo.DailyWorkFileCategory.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into DailyWorkFileCategory_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkFileCategory_Insert ON dbo.DailyWorkFileCategory AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkFileCategory_LOG (IsInsertion, DailyWorkFileCategoryID, CategoryName, ColorHex, SortOrder, CreatedDate, ModifiedDate)
    SELECT 1, DailyWorkFileCategoryID, CategoryName, ColorHex, SortOrder, CreatedDate, ModifiedDate FROM Inserted; END;

GO
