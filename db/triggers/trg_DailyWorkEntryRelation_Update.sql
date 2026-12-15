SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkEntryRelation_Update') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkEntryRelation_Update
GO
/*

Trigger trg_DailyWorkEntryRelation_Update on dbo.DailyWorkEntryRelation.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-15  Felix        Leonardo Story 7099 (stories linked to stories): audit row into DailyWorkEntryRelation_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkEntryRelation_Update ON dbo.DailyWorkEntryRelation AFTER UPDATE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkEntryRelation_LOG (IsInsertion, DailyWorkEntryRelationID, DailyWorkEntryID, RelatedEntryID, CreatedBy, CreatedDate)
    SELECT 0, DailyWorkEntryRelationID, DailyWorkEntryID, RelatedEntryID, CreatedBy, CreatedDate FROM Inserted; END;

GO
