SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkEntryRelation_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkEntryRelation_Delete
GO
CREATE PROCEDURE dbo.stp_DailyWorkEntryRelation_Delete
    @prmDailyWorkEntryRelationID INT,
    @prmDailyWorkEntryID         INT            -- the story the page is on: the link must touch it
AS

/*

Leonardo Story 7099 (Daily Work): unlink two stories (the page asks first). Both stories stay; only the link goes,
from both of them. The link must belong to the story named, so a stale page cannot take off some other link.
Returns Deleted (1, or 0 when the link was already gone). The delete trigger copies the row to its _LOG.

TEST

    BEGIN TRAN; EXEC dbo.stp_DailyWorkEntryRelation_Delete 1, 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-15  Felix        New (Leonardo Story 7099).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DELETE FROM dbo.DailyWorkEntryRelation
WHERE  DailyWorkEntryRelationID = @prmDailyWorkEntryRelationID
  AND  (DailyWorkEntryID = @prmDailyWorkEntryID OR RelatedEntryID = @prmDailyWorkEntryID)

SELECT @@ROWCOUNT AS Deleted

GO
