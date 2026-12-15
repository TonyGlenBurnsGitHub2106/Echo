SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkEntryRelation_Delete') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkEntryRelation_Delete
GO
/*

Trigger trg_DailyWorkEntryRelation_Delete on dbo.DailyWorkEntryRelation.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-15  Felix        Leonardo Story 7099 (stories linked to stories): audit row into DailyWorkEntryRelation_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkEntryRelation_Delete ON dbo.DailyWorkEntryRelation AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkEntryRelation_LOG (IsInsertion, DeletedDate, DailyWorkEntryRelationID, DailyWorkEntryID, RelatedEntryID, CreatedBy, CreatedDate)
    SELECT 0, GETDATE(), DailyWorkEntryRelationID, DailyWorkEntryID, RelatedEntryID, CreatedBy, CreatedDate FROM Deleted; END;

GO
