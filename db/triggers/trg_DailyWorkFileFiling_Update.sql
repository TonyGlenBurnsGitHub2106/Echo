SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkFileFiling_Update') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkFileFiling_Update
GO
/*

Trigger trg_DailyWorkFileFiling_Update on dbo.DailyWorkFileFiling.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into DailyWorkFileFiling_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkFileFiling_Update ON dbo.DailyWorkFileFiling AFTER UPDATE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkFileFiling_LOG (IsInsertion, DailyWorkFileFilingID, DailyWorkFileID, DailyWorkFileCategoryID, DocumentDate, IsImportant, FiledDate, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, DailyWorkFileFilingID, DailyWorkFileID, DailyWorkFileCategoryID, DocumentDate, IsImportant, FiledDate, CreatedDate, ModifiedBy, ModifiedDate FROM Inserted; END;

GO
