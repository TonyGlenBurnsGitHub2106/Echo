SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_MeetingLink_Update') IS NOT NULL DROP TRIGGER dbo.trg_MeetingLink_Update
GO
/*

Trigger trg_MeetingLink_Update on dbo.MeetingLink.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-17  Felix        Leonardo Story 7115 (Echo, Story 5653): audit row into MeetingLink_LOG.

*/

CREATE TRIGGER dbo.trg_MeetingLink_Update ON dbo.MeetingLink AFTER UPDATE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.MeetingLink_LOG (IsInsertion, MeetingLinkID, MeetingID, LinkUrl, LinkName, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, MeetingLinkID, MeetingID, LinkUrl, LinkName, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Inserted; END;

GO
