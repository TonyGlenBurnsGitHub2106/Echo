SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_MeetingType_Update') IS NOT NULL DROP TRIGGER dbo.trg_MeetingType_Update
GO
/*

Trigger trg_MeetingType_Update on dbo.MeetingType.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-17  Felix        Leonardo Story 7114 (Echo, Story 5653): audit row into MeetingType_LOG.

*/

CREATE TRIGGER dbo.trg_MeetingType_Update ON dbo.MeetingType AFTER UPDATE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.MeetingType_LOG (IsInsertion, MeetingTypeID, TypeName, IsActive, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, MeetingTypeID, TypeName, IsActive, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Inserted; END;

GO
