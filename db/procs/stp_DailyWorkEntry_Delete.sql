SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkEntry_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkEntry_Delete
GO
CREATE PROCEDURE dbo.stp_DailyWorkEntry_Delete
    @prmDailyWorkEntryID INT,
    @prmUser             NVARCHAR(100) = NULL
AS

/*

Story 6852 (Daily Work): delete one story. Since Leonardo Story 7101 the delete is SOFT (Tony: "Can we change to a
soft delete instead of hard deletes?"): the story is marked IsDeleted with when and by whom, and every row under it
(contacts, links, notes, checklist, files and their bytes, links to other stories) stays, so Restore brings it all
back (stp_DailyWorkEntry_Restore). A deleted story is hidden from the lists, the story page and linking.
Returns Deleted (1, or 0 when the story was already deleted or is gone).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkEntry_Delete @prmDailyWorkEntryID = 1, @prmUser = N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-11-25  Felix        New (Story 6852).
2026-12-03  Felix        Story 6934: its dated notes go too.
2026-12-04  Felix        Story 6936: its checklist goes too (notes first: they point at items).
2026-12-04  Felix        Story 6949: its files' rows go too (the service moves their bytes to the trash first).
2026-12-15  Felix        Leonardo Story 7099: its links to other stories go too (the other stories stay).
2026-12-15  Felix        Leonardo Story 7101: soft delete. Nothing is removed any more; @prmUser records who.

*/

SET NOCOUNT ON

UPDATE dbo.DailyWorkEntry
SET    IsDeleted = 1, DeletedOn = GETDATE(), DeletedBy = @prmUser, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
WHERE  DailyWorkEntryID = @prmDailyWorkEntryID AND IsDeleted = 0

SELECT @@ROWCOUNT AS Deleted

GO
