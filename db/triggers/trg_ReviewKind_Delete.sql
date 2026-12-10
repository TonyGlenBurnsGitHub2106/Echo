SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_ReviewKind_Delete') IS NOT NULL DROP TRIGGER dbo.trg_ReviewKind_Delete
GO
/*

Trigger trg_ReviewKind_Delete on dbo.ReviewKind.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-09  Felix        Story 7051 (Echo, Story 5653): audit row into ReviewKind_LOG.

*/

CREATE TRIGGER dbo.trg_ReviewKind_Delete ON dbo.ReviewKind AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.ReviewKind_LOG (IsInsertion, DeletedDate, ReviewKindID, KindCode, KindName, RoundTemplate, SortOrder, IsActive, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, GETDATE(), ReviewKindID, KindCode, KindName, RoundTemplate, SortOrder, IsActive, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Deleted; END;

GO
