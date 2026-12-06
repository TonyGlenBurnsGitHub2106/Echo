SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkItem_SetStatus') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkItem_SetStatus
GO
CREATE PROCEDURE dbo.stp_DailyWorkItem_SetStatus
    @prmItemID     INT,
    @prmStatusCode VARCHAR(10),          -- open | done | skipped
    @prmDay        DATE          = NULL, -- the day the work was done (the page's today); NULL = today here
    @prmUser       NVARCHAR(100) = NULL,
    @prmWithSubItems BIT         = 1      -- Story 6949: 0 = only this item (the status pill)
AS

/*

Story 6936 (Daily Work checklists): tick, untick or skip a checklist item. The item and every
sub-item under it take the status (ticking a parent checks all its sub-items, as Solutions' Check
all does); each item that becomes done writes its own "Done: <item>" note on the story for
@prmDay, so the Days view shows it as work done that day. Then the item's parents follow their
sub-items (stp_DailyWorkItem_RollUp). One transaction. Returns ItemCount (the items changed or
re-checked: the subtree) and EntryID.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkItem_SetStatus @prmItemID = 1, @prmStatusCode = 'done'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6936).
2026-12-04  Felix        Story 6949: five statuses; @prmWithSubItems = 0 sets the item alone.
2026-12-06  Felix        Story 6981: the messages say "action item" (Leonardo has its own Checklists).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

IF ISNULL(@prmStatusCode, '') NOT IN ('open', 'inprogress', 'blocked', 'done', 'skipped')
BEGIN
    RAISERROR('An action item is Not started, In progress, Blocked, Done or Skipped. Nothing was saved.', 16, 1)
    RETURN
END
DECLARE @entry INT, @parent INT
SELECT @entry = DailyWorkEntryID, @parent = ParentItemID FROM dbo.DailyWorkItem WHERE DailyWorkItemID = @prmItemID
IF @entry IS NULL
BEGIN
    RAISERROR('That action item is no longer in Echo. Nothing was saved.', 16, 1)
    RETURN
END
DECLARE @day DATE = ISNULL(@prmDay, CAST(GETDATE() AS DATE))

DECLARE @sub TABLE (ItemID INT PRIMARY KEY, Depth INT)
;WITH t AS (
    SELECT DailyWorkItemID, 0 AS Depth FROM dbo.DailyWorkItem WHERE DailyWorkItemID = @prmItemID
    UNION ALL
    SELECT c.DailyWorkItemID, t.Depth + 1 FROM dbo.DailyWorkItem c JOIN t ON c.ParentItemID = t.DailyWorkItemID
    WHERE  ISNULL(@prmWithSubItems, 1) = 1
)
INSERT INTO @sub (ItemID, Depth) SELECT DailyWorkItemID, Depth FROM t OPTION (MAXRECURSION 100)

DECLARE @id INT

BEGIN TRAN

    -- Deepest first, so the Done notes read in the order the work would be done.
    DECLARE c CURSOR LOCAL FAST_FORWARD FOR
        SELECT s.ItemID FROM @sub s JOIN dbo.DailyWorkItem i ON i.DailyWorkItemID = s.ItemID
        WHERE i.StatusCode <> @prmStatusCode
        ORDER BY s.Depth DESC, i.SortOrder, i.DailyWorkItemID
    OPEN c
    FETCH NEXT FROM c INTO @id
    WHILE @@FETCH_STATUS = 0
    BEGIN
        EXEC dbo.stp_DailyWorkItem_ApplyStatus @prmItemID = @id, @prmStatusCode = @prmStatusCode, @prmDay = @day, @prmUser = @prmUser
        FETCH NEXT FROM c INTO @id
    END
    CLOSE c
    DEALLOCATE c

    EXEC dbo.stp_DailyWorkItem_RollUp @prmItemID = @parent, @prmDay = @day, @prmUser = @prmUser

    UPDATE dbo.DailyWorkEntry SET ModifiedBy = @prmUser, ModifiedDate = GETDATE() WHERE DailyWorkEntryID = @entry

COMMIT

SELECT (SELECT COUNT(*) FROM @sub) AS ItemCount, @entry AS EntryID

GO
