SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkItem_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkItem_Delete
GO
CREATE PROCEDURE dbo.stp_DailyWorkItem_Delete
    @prmItemID INT,
    @prmDay    DATE          = NULL,
    @prmUser   NVARCHAR(100) = NULL
AS

/*

Story 6936 (Daily Work checklists): delete a checklist item and every sub-item under it. Their Done
notes go with them (that work is no longer on the list); notes written on them stay on the story as
the story's own notes. The parent then follows the sub-items it has left. Returns Deleted (the number
of items removed; 0 when it was already gone).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkItem_Delete @prmItemID = 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6936).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @entry INT, @parent INT
SELECT @entry = DailyWorkEntryID, @parent = ParentItemID FROM dbo.DailyWorkItem WHERE DailyWorkItemID = @prmItemID
IF @entry IS NULL
BEGIN
    SELECT 0 AS Deleted
    RETURN
END

DECLARE @sub TABLE (ItemID INT PRIMARY KEY)
;WITH t AS (
    SELECT DailyWorkItemID FROM dbo.DailyWorkItem WHERE DailyWorkItemID = @prmItemID
    UNION ALL
    SELECT c.DailyWorkItemID FROM dbo.DailyWorkItem c JOIN t ON c.ParentItemID = t.DailyWorkItemID
)
INSERT INTO @sub (ItemID) SELECT DailyWorkItemID FROM t OPTION (MAXRECURSION 100)

DECLARE @n INT

BEGIN TRAN
    DECLARE @done TABLE (NoteID INT PRIMARY KEY)
    INSERT INTO @done (NoteID)
    SELECT i.DoneNoteID FROM dbo.DailyWorkItem i JOIN @sub s ON s.ItemID = i.DailyWorkItemID WHERE i.DoneNoteID IS NOT NULL

    UPDATE i SET DoneNoteID = NULL, ParentItemID = NULL
    FROM   dbo.DailyWorkItem i JOIN @sub s ON s.ItemID = i.DailyWorkItemID

    DELETE n FROM dbo.DailyWorkNote n JOIN @done d ON d.NoteID = n.DailyWorkNoteID
    UPDATE n SET DailyWorkItemID = NULL, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
    FROM   dbo.DailyWorkNote n JOIN @sub s ON s.ItemID = n.DailyWorkItemID

    DELETE i FROM dbo.DailyWorkItem i JOIN @sub s ON s.ItemID = i.DailyWorkItemID
    SET @n = @@ROWCOUNT

    DECLARE @day DATE = ISNULL(@prmDay, CAST(GETDATE() AS DATE))
    EXEC dbo.stp_DailyWorkItem_RollUp @prmItemID = @parent, @prmDay = @day, @prmUser = @prmUser

    UPDATE dbo.DailyWorkEntry SET ModifiedBy = @prmUser, ModifiedDate = GETDATE() WHERE DailyWorkEntryID = @entry
COMMIT

SELECT @n AS Deleted

GO
