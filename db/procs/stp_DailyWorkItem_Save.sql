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
    @prmUser         NVARCHAR(100) = NULL,
    @prmDetail       NVARCHAR(MAX) = NULL,   -- Story 6949: NULL = leave it alone, '' = clear it
    @prmPriority     INT           = NULL,   -- 1 highest .. 5 lowest; NULL = leave it (a new item: 3)
    @prmAssigneeContactID INT      = NULL,   -- a person; NULL = leave it, 0 = nobody
    @prmAtTop        BIT           = 0       -- Story 6949: a new item goes first among its siblings (else last)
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
2026-12-04  Felix        Story 6949: @prmDetail, @prmPriority, @prmAssigneeContactID (NULL = leave alone).
2026-12-04  Felix        Story 6949: @prmAtTop (Tony: "a remembered arrow ... added at the top of the list or the bottom").
2026-12-06  Felix        Story 6981: the messages say "action item" (Leonardo has its own Checklists).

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
    RAISERROR('That action item is no longer on this story. Nothing was saved.', 16, 1)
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
    RAISERROR('A story can hold up to 500 action items. Nothing was saved.', 16, 1)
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

IF @prmPriority IS NOT NULL AND @prmPriority NOT BETWEEN 1 AND 5
BEGIN
    RAISERROR('Priority is 1 (highest) to 5 (lowest). Nothing was saved.', 16, 1)
    RETURN
END
IF ISNULL(@prmAssigneeContactID, 0) > 0 AND NOT EXISTS (SELECT 1 FROM dbo.Contact WHERE ContactID = @prmAssigneeContactID)
BEGIN
    RAISERROR('That person is no longer in Echo. Nothing was saved.', 16, 1)
    RETURN
END
DECLARE @detail NVARCHAR(MAX) = CASE WHEN @prmDetail IS NULL THEN NULL ELSE NULLIF(LTRIM(RTRIM(@prmDetail)), N'') END

DECLARE @day DATE = ISNULL(@prmDay, CAST(GETDATE() AS DATE))

BEGIN TRAN
    IF @id = 0
    BEGIN
        INSERT INTO dbo.DailyWorkItem (DailyWorkEntryID, ParentItemID, ItemTitle, DueDate, SortOrder, CreatedBy,
                                       ItemDetail, Priority, AssigneeContactID)
        SELECT @prmEntryID, @prmParentItemID, @title, @prmDueDate,
               CASE WHEN @prmAtTop = 1 THEN ISNULL(MIN(SortOrder), 10) - 10 ELSE ISNULL(MAX(SortOrder), 0) + 10 END, @prmUser,
               @detail, ISNULL(@prmPriority, 3), NULLIF(@prmAssigneeContactID, 0)
        FROM   dbo.DailyWorkItem
        WHERE  DailyWorkEntryID = @prmEntryID AND ISNULL(ParentItemID, 0) = ISNULL(@prmParentItemID, 0)
        SET @id = SCOPE_IDENTITY()
        EXEC dbo.stp_DailyWorkItem_RollUp @prmItemID = @prmParentItemID, @prmDay = @day, @prmUser = @prmUser
    END
    ELSE
        UPDATE dbo.DailyWorkItem
        SET    ItemTitle = @title, DueDate = @prmDueDate,
               ItemDetail = CASE WHEN @prmDetail IS NULL THEN ItemDetail ELSE @detail END,
               Priority = ISNULL(@prmPriority, Priority),
               AssigneeContactID = CASE WHEN @prmAssigneeContactID IS NULL THEN AssigneeContactID ELSE NULLIF(@prmAssigneeContactID, 0) END,
               ModifiedBy = @prmUser, ModifiedDate = GETDATE()
        WHERE  DailyWorkItemID = @id

    UPDATE dbo.DailyWorkEntry SET ModifiedBy = @prmUser, ModifiedDate = GETDATE() WHERE DailyWorkEntryID = @prmEntryID
COMMIT

SELECT @id AS DailyWorkItemID

GO
