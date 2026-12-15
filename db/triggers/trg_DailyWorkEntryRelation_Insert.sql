SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkEntryRelation_Insert') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkEntryRelation_Insert
GO
/*

Trigger trg_DailyWorkEntryRelation_Insert on dbo.DailyWorkEntryRelation.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-15  Felix        Leonardo Story 7099 (stories linked to stories): audit row into DailyWorkEntryRelation_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkEntryRelation_Insert ON dbo.DailyWorkEntryRelation AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkEntryRelation_LOG (IsInsertion, DailyWorkEntryRelationID, DailyWorkEntryID, RelatedEntryID, CreatedBy, CreatedDate)
    SELECT 1, DailyWorkEntryRelationID, DailyWorkEntryID, RelatedEntryID, CreatedBy, CreatedDate FROM Inserted; END;

GO
