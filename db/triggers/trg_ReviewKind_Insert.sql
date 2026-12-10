SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_ReviewKind_Insert') IS NOT NULL DROP TRIGGER dbo.trg_ReviewKind_Insert
GO
/*

Trigger trg_ReviewKind_Insert on dbo.ReviewKind.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-09  Felix        Story 7051 (Echo, Story 5653): audit row into ReviewKind_LOG.

*/

CREATE TRIGGER dbo.trg_ReviewKind_Insert ON dbo.ReviewKind AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.ReviewKind_LOG (IsInsertion, ReviewKindID, KindCode, KindName, RoundTemplate, SortOrder, IsActive, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 1, ReviewKindID, KindCode, KindName, RoundTemplate, SortOrder, IsActive, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Inserted; END;

GO
