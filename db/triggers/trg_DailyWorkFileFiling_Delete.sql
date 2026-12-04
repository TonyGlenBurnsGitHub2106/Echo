SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkFileFiling_Delete') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkFileFiling_Delete
GO
/*

Trigger trg_DailyWorkFileFiling_Delete on dbo.DailyWorkFileFiling.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into DailyWorkFileFiling_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkFileFiling_Delete ON dbo.DailyWorkFileFiling AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkFileFiling_LOG (IsInsertion, DeletedDate, DailyWorkFileFilingID, DailyWorkFileID, DailyWorkFileCategoryID, DocumentDate, IsImportant, FiledDate, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, GETDATE(), DailyWorkFileFilingID, DailyWorkFileID, DailyWorkFileCategoryID, DocumentDate, IsImportant, FiledDate, CreatedDate, ModifiedBy, ModifiedDate FROM Deleted; END;

GO
