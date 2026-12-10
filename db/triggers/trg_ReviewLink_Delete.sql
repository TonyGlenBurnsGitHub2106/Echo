SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_ReviewLink_Delete') IS NOT NULL DROP TRIGGER dbo.trg_ReviewLink_Delete
GO
/*

Trigger trg_ReviewLink_Delete on dbo.ReviewLink.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-09  Felix        Story 7051 (Echo, Story 5653): audit row into ReviewLink_LOG.

*/

CREATE TRIGGER dbo.trg_ReviewLink_Delete ON dbo.ReviewLink AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.ReviewLink_LOG (IsInsertion, DeletedDate, ReviewLinkID, ReviewID, Url, LinkName, CreatedBy, CreatedDate)
    SELECT 0, GETDATE(), ReviewLinkID, ReviewID, Url, LinkName, CreatedBy, CreatedDate FROM Deleted; END;

GO
