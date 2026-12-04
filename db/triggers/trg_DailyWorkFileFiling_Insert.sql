SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkFileFiling_Insert') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkFileFiling_Insert
GO
/*

Trigger trg_DailyWorkFileFiling_Insert on dbo.DailyWorkFileFiling.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into DailyWorkFileFiling_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkFileFiling_Insert ON dbo.DailyWorkFileFiling AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkFileFiling_LOG (IsInsertion, DailyWorkFileFilingID, DailyWorkFileID, DailyWorkFileCategoryID, DocumentDate, IsImportant, FiledDate, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 1, DailyWorkFileFilingID, DailyWorkFileID, DailyWorkFileCategoryID, DocumentDate, IsImportant, FiledDate, CreatedDate, ModifiedBy, ModifiedDate FROM Inserted; END;

GO
