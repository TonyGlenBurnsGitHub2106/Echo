SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_ReviewLink_Insert') IS NOT NULL DROP TRIGGER dbo.trg_ReviewLink_Insert
GO
/*

Trigger trg_ReviewLink_Insert on dbo.ReviewLink.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-09  Felix        Story 7051 (Echo, Story 5653): audit row into ReviewLink_LOG.

*/

CREATE TRIGGER dbo.trg_ReviewLink_Insert ON dbo.ReviewLink AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.ReviewLink_LOG (IsInsertion, ReviewLinkID, ReviewID, Url, LinkName, CreatedBy, CreatedDate)
    SELECT 1, ReviewLinkID, ReviewID, Url, LinkName, CreatedBy, CreatedDate FROM Inserted; END;

GO
