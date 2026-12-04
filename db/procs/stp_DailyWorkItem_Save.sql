SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkItem_Save') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkItem_Save
GO
CREATE PROCEDURE dbo.stp_DailyWorkItem_Save
    @prmItemID       INT,                    -- 0 = a new item
    @prmEntryID      INT,                    -- the story
    @prmParentItemID INT           = NULL,   -- a new item's parent (NULL = top of the checklist); ignored on an edit
    @prmTitle        NVARCHAR(300),
    @prmDueDate      DATE          = NULL,
    @prmDay          DATE          = NULL,   -- the page's today, for a parent that reopens
    @prmUser         NVARCHAR(100) = NULL
AS

/*

Story 6936 (Daily Work checklists): add or change one checklist item on a story -- a title and,
if wanted, a due day. Validates everything before the first write; a new item goes at the bottom of
its siblings. A new sub-item under a done item opens that item again (it follows its sub-items).
Refuses the same title added to the same place within two minutes (a double tap). Returns
DailyWorkItemID.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkItem_Save @prmItemID = 0, @prmEntryID = 1, @prmTitle = N'Check the totals'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6936).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @title NVARCHAR(300) = LTRIM(RTRIM(REPLACE(REPLACE(ISNULL(@prmTitle, N''), NCHAR(13), N' '), NCHAR(10), N' ')))
DECLARE @id INT = ISNULL(@prmItemID, 0)

IF @title = N''
BEGIN
    RAISERROR('Give the item a title. Nothing was saved.', 16, 1)
    RETURN
END
IF NOT EXISTS (SELECT 1 FROM dbo.DailyWorkEntry WHERE DailyWorkEntryID = @prmEntryID)
BEGIN
    RAISERROR('That story is no longer in Echo. Nothing was saved.', 16, 1)
    RETURN
END
IF @id > 0 AND NOT EXISTS (SELECT 1 FROM dbo.DailyWorkItem WHERE DailyWorkItemID = @id AND DailyWorkEntryID = @prmEntryID)
BEGIN
    RAISERROR('That checklist item is no longer on this story. Nothing was saved.', 16, 1)
    RETURN
END
IF @id = 0 AND @prmParentItemID IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.DailyWorkItem WHERE DailyWorkItemID = @prmParentItemID AND DailyWorkEntryID = @prmEntryID)
BEGIN
    RAISERROR('The item to put it under is no longer on this story. Nothing was saved.', 16, 1)
    RETURN
END
IF @id = 0 AND (SELECT COUNT(*) FROM dbo.DailyWorkItem WHERE DailyWorkEntryID = @prmEntryID) >= 500
BEGIN
    RAISERROR('A story can hold up to 500 checklist items. Nothing was saved.', 16, 1)
    RETURN
END
IF @id = 0 AND EXISTS (SELECT 1 FROM dbo.DailyWorkItem
                       WHERE DailyWorkEntryID = @prmEntryID
                         AND ISNULL(ParentItemID, 0) = ISNULL(@prmParentItemID, 0)
                         AND ItemTitle = @title
                         AND CreatedDate >= DATEADD(MINUTE, -2, GETDATE()))
BEGIN
    RAISERROR('That item was just added. Nothing was saved.', 16, 1)
    RETURN
END

DECLARE @day DATE = ISNULL(@prmDay, CAST(GETDATE() AS DATE))

BEGIN TRAN
    IF @id = 0
    BEGIN
        INSERT INTO dbo.DailyWorkItem (DailyWorkEntryID, ParentItemID, ItemTitle, DueDate, SortOrder, CreatedBy)
        SELECT @prmEntryID, @prmParentItemID, @title, @prmDueDate,
               ISNULL(MAX(SortOrder), 0) + 10, @prmUser
        FROM   dbo.DailyWorkItem
        WHERE  DailyWorkEntryID = @prmEntryID AND ISNULL(ParentItemID, 0) = ISNULL(@prmParentItemID, 0)
        SET @id = SCOPE_IDENTITY()
        EXEC dbo.stp_DailyWorkItem_RollUp @prmItemID = @prmParentItemID, @prmDay = @day, @prmUser = @prmUser
    END
    ELSE
        UPDATE dbo.DailyWorkItem
        SET    ItemTitle = @title, DueDate = @prmDueDate, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
        WHERE  DailyWorkItemID = @id
          AND  (ItemTitle COLLATE Latin1_General_BIN2 <> @title COLLATE Latin1_General_BIN2
                OR ISNULL(DueDate, '19000101') <> ISNULL(@prmDueDate, '19000101'))

    UPDATE dbo.DailyWorkEntry SET ModifiedBy = @prmUser, ModifiedDate = GETDATE() WHERE DailyWorkEntryID = @prmEntryID
COMMIT

SELECT @id AS DailyWorkItemID

GO
