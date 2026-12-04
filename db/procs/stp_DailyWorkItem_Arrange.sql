SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkItem_Arrange') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkItem_Arrange
GO
CREATE PROCEDURE dbo.stp_DailyWorkItem_Arrange
    @prmEntryID      INT,
    @prmParentItemID INT           = NULL,     -- whose sub-items (NULL = the top of the checklist)
    @prmItemIDs      VARCHAR(4000),            -- the items in their new order, comma separated
    @prmUser         NVARCHAR(100) = NULL
AS

/*

Story 6936 (Daily Work checklists): put one level of a story's checklist in a new order (Arrange).
Only items that really sit at that level move; anything else in the list is ignored. Returns
Arranged (how many moved).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkItem_Arrange @prmEntryID = 1, @prmItemIDs = '3,1,2'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6936).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @order TABLE (Seq INT IDENTITY(1,1), ItemID INT)
-- Parsed here, in order (dbo.Split promises no order).
DECLARE @rest VARCHAR(4000) = ISNULL(@prmItemIDs, '') + ',', @at INT, @one VARCHAR(4000)
WHILE LEN(@rest) > 0
BEGIN
    SET @at = CHARINDEX(',', @rest)
    SET @one = LTRIM(RTRIM(LEFT(@rest, @at - 1)))
    IF @one <> '' AND @one NOT LIKE '%[^0-9]%' AND LEN(@one) <= 9 INSERT INTO @order (ItemID) VALUES (CAST(@one AS INT))
    SET @rest = SUBSTRING(@rest, @at + 1, 4000)
END

DECLARE @n INT
BEGIN TRAN
    UPDATE i SET SortOrder = o.Seq * 10, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
    FROM   dbo.DailyWorkItem i
    JOIN   (SELECT ItemID, MIN(Seq) AS Seq FROM @order GROUP BY ItemID) o ON o.ItemID = i.DailyWorkItemID
    WHERE  i.DailyWorkEntryID = @prmEntryID
      AND  ISNULL(i.ParentItemID, 0) = ISNULL(@prmParentItemID, 0)
      AND  i.SortOrder <> o.Seq * 10
    SET @n = @@ROWCOUNT
COMMIT

SELECT @n AS Arranged

GO
