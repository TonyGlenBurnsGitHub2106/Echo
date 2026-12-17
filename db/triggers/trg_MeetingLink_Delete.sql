SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_MeetingLink_Delete') IS NOT NULL DROP TRIGGER dbo.trg_MeetingLink_Delete
GO
/*

Trigger trg_MeetingLink_Delete on dbo.MeetingLink.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-17  Felix        Leonardo Story 7115 (Echo, Story 5653): audit row into MeetingLink_LOG.

*/

CREATE TRIGGER dbo.trg_MeetingLink_Delete ON dbo.MeetingLink AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.MeetingLink_LOG (IsInsertion, DeletedDate, MeetingLinkID, MeetingID, LinkUrl, LinkName, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, GETDATE(), MeetingLinkID, MeetingID, LinkUrl, LinkName, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Deleted; END;

GO
