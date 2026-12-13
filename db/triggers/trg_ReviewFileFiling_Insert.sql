SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_ReviewFileFiling_Insert') IS NOT NULL DROP TRIGGER dbo.trg_ReviewFileFiling_Insert
GO
/*

Trigger trg_ReviewFileFiling_Insert on dbo.ReviewFileFiling.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work Files tab): audit row into ReviewFileFiling_LOG.
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from trg_DailyWorkFileFiling_Insert onto Review's own tables).

*/

CREATE TRIGGER dbo.trg_ReviewFileFiling_Insert ON dbo.ReviewFileFiling AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.ReviewFileFiling_LOG (IsInsertion, ReviewFileFilingID, ReviewFileID, ReviewFileCategoryID, DocumentDate, IsImportant, FiledDate, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 1, ReviewFileFilingID, ReviewFileID, ReviewFileCategoryID, DocumentDate, IsImportant, FiledDate, CreatedDate, ModifiedBy, ModifiedDate FROM Inserted; END;

GO
