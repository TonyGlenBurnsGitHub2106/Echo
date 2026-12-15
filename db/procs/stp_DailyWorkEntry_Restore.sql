SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkEntry_Restore') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkEntry_Restore
GO
CREATE PROCEDURE dbo.stp_DailyWorkEntry_Restore
    @prmDailyWorkEntryID INT,
    @prmUser             NVARCHAR(100) = NULL
AS

/*

Leonardo Story 7101 (Daily Work): bring back a deleted story. Delete is soft now (Tony: "Can we change to a soft
delete instead of hard deletes?"), so every note, item, file and link is still there and comes back with it.
Returns Restored (1, or 0 when the story is not deleted or is gone).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkEntry_Restore @prmDailyWorkEntryID = 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-15  Felix        New (Leonardo Story 7101).

*/

SET NOCOUNT ON

UPDATE dbo.DailyWorkEntry
SET    IsDeleted = 0, DeletedOn = NULL, DeletedBy = NULL, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
WHERE  DailyWorkEntryID = @prmDailyWorkEntryID AND IsDeleted = 1

SELECT @@ROWCOUNT AS Restored

GO
