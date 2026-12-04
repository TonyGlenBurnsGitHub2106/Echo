SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkItem_RollUp') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkItem_RollUp
GO
CREATE PROCEDURE dbo.stp_DailyWorkItem_RollUp
    @prmItemID INT,              -- the first item to re-check (it and then each of its ancestors); NULL = none
    @prmDay    DATE,
    @prmUser   NVARCHAR(100) = NULL
AS

/*

Story 6936 (Daily Work checklists): an item with sub-items follows them, as a Solutions item does
(Echo 1.8.0). All sub-items done or skipped -> the item is done (skipped when every one was skipped);
one open -> the item is open again. An item with no sub-items is left alone. Walks up to the top.
Silent (no result set); called inside the callers' transactions. The STORY is never resolved here:
Tony resolves it himself ("Show it ready, I resolve").

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkItem_RollUp @prmItemID = 1, @prmDay = '20261204'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6936).
2026-12-04  Felix        Story 6949: closed = done or skipped; a closed parent whose sub-item opens goes to
                         In progress (as Solutions does); an open parent keeps its own status.

*/

SET NOCOUNT ON

DECLARE @id INT = @prmItemID, @total INT, @open INT, @skipped INT, @target VARCHAR(10), @guard INT = 0

WHILE @id IS NOT NULL AND @guard < 100
BEGIN
    SET @guard = @guard + 1
    SELECT @total = COUNT(*),
           @open = SUM(CASE WHEN StatusCode NOT IN ('done', 'skipped') THEN 1 ELSE 0 END),
           @skipped = SUM(CASE WHEN StatusCode = 'skipped' THEN 1 ELSE 0 END)
    FROM   dbo.DailyWorkItem WHERE ParentItemID = @id

    IF @total > 0
    BEGIN
        DECLARE @now VARCHAR(10) = (SELECT StatusCode FROM dbo.DailyWorkItem WHERE DailyWorkItemID = @id)
        SET @target = CASE WHEN @open > 0 THEN CASE WHEN @now IN ('done', 'skipped') THEN 'inprogress' ELSE @now END
                           WHEN @skipped = @total THEN 'skipped' ELSE 'done' END
        EXEC dbo.stp_DailyWorkItem_ApplyStatus @prmItemID = @id, @prmStatusCode = @target, @prmDay = @prmDay, @prmUser = @prmUser
    END

    SET @id = (SELECT ParentItemID FROM dbo.DailyWorkItem WHERE DailyWorkItemID = @id)
END

GO
