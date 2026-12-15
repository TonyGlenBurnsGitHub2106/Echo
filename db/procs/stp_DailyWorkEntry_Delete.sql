SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkEntry_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkEntry_Delete
GO
CREATE PROCEDURE dbo.stp_DailyWorkEntry_Delete
    @prmDailyWorkEntryID INT
AS

/*

Story 6852 (Daily Work): delete one entry with its contact and link rows, in one transaction.
The contacts and the team themselves are kept. Every row removed is copied to its _LOG table by
the delete triggers. Returns Deleted (1, or 0 when the entry was already gone).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkEntry_Delete @prmDailyWorkEntryID = 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-11-25  Felix        New (Story 6852).
2026-12-03  Felix        Story 6934: its dated notes go too.
2026-12-04  Felix        Story 6936: its checklist goes too (notes first: they point at items).
2026-12-04  Felix        Story 6949: its files' rows go too (the service moves their bytes to the trash first).
2026-12-15  Felix        Leonardo Story 7099: its links to other stories go too (the other stories stay).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @n INT = 0

BEGIN TRAN
    DELETE FROM dbo.DailyWorkEntryContact WHERE DailyWorkEntryID = @prmDailyWorkEntryID
    DELETE FROM dbo.DailyWorkEntryLink    WHERE DailyWorkEntryID = @prmDailyWorkEntryID
    DELETE FROM dbo.DailyWorkNote         WHERE DailyWorkEntryID = @prmDailyWorkEntryID   -- Story 6934
    -- Story 6936: the checklist; children before parents (ParentItemID is a foreign key).
    UPDATE dbo.DailyWorkItem SET ParentItemID = NULL WHERE DailyWorkEntryID = @prmDailyWorkEntryID AND ParentItemID IS NOT NULL
    DELETE FROM dbo.DailyWorkItem         WHERE DailyWorkEntryID = @prmDailyWorkEntryID
    -- Story 6949: its files (filing and earlier versions first; the bytes are moved by the service)
    DELETE fl FROM dbo.DailyWorkFileFiling fl INNER JOIN dbo.DailyWorkFile f ON f.DailyWorkFileID = fl.DailyWorkFileID WHERE f.DailyWorkEntryID = @prmDailyWorkEntryID
    DELETE v FROM dbo.DailyWorkFileVersion v INNER JOIN dbo.DailyWorkFile f ON f.DailyWorkFileID = v.DailyWorkFileID WHERE f.DailyWorkEntryID = @prmDailyWorkEntryID
    DELETE FROM dbo.DailyWorkFile         WHERE DailyWorkEntryID = @prmDailyWorkEntryID
    -- Leonardo Story 7099: its links to other stories, from either side
    DELETE FROM dbo.DailyWorkEntryRelation WHERE DailyWorkEntryID = @prmDailyWorkEntryID OR RelatedEntryID = @prmDailyWorkEntryID
    DELETE FROM dbo.DailyWorkEntry        WHERE DailyWorkEntryID = @prmDailyWorkEntryID
    SET @n = @@ROWCOUNT
COMMIT

SELECT @n AS Deleted

GO
