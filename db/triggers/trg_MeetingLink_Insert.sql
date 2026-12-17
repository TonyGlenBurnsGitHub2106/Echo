SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_MeetingLink_Insert') IS NOT NULL DROP TRIGGER dbo.trg_MeetingLink_Insert
GO
/*

Trigger trg_MeetingLink_Insert on dbo.MeetingLink.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-17  Felix        Leonardo Story 7115 (Echo, Story 5653): audit row into MeetingLink_LOG.

*/

CREATE TRIGGER dbo.trg_MeetingLink_Insert ON dbo.MeetingLink AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.MeetingLink_LOG (IsInsertion, MeetingLinkID, MeetingID, LinkUrl, LinkName, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 1, MeetingLinkID, MeetingID, LinkUrl, LinkName, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Inserted; END;

GO
