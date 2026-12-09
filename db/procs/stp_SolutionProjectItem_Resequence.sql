SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_SolutionProjectItem_Resequence') IS NOT NULL DROP PROCEDURE dbo.stp_SolutionProjectItem_Resequence
GO
CREATE PROCEDURE dbo.stp_SolutionProjectItem_Resequence
    @prmSolutionProjectID INT,          -- the project whose items are put in order
    @prmParentItemID      INT,          -- 0 / NULL = the project's top-level items, else that item's sub-items
    @prmModifiedBy        VARCHAR(20)
AS

/*

TEST
----

    EXEC stp_SolutionProjectItem_Resequence 1, 0, 'felix'

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7033 (Echo only): Resequence, as Daily Work has it (Story 7006). One level of siblings
                         -- a project's top-level items, or one item's sub-items -- is renumbered 1..n with the items
                         that are not done first and the closed ones (done, skipped, any closed status) last. Each
                         group keeps its own order. Deeper levels are not touched. Only rows whose place changes are
                         written. Refuses a parent that is not in the project. Returns ItemsMoved.

*/

SET NOCOUNT ON
SET XACT_ABORT ON

IF ISNULL(@prmParentItemID, 0) <= 0 SET @prmParentItemID = NULL

IF NOT EXISTS (SELECT 1 FROM dbo.SolutionProject WHERE SolutionProjectID = @prmSolutionProjectID) BEGIN
    RAISERROR('The project was not found. Nothing was changed.', 16, 1) RETURN
END
IF @prmParentItemID IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.SolutionProjectItem WHERE SolutionProjectItemID = @prmParentItemID AND SolutionProjectID = @prmSolutionProjectID) BEGIN
    RAISERROR('The item is not in that project. Nothing was changed.', 16, 1) RETURN
END

DECLARE @order TABLE (ItemID INT PRIMARY KEY, NewSort INT, OldSort INT)
INSERT INTO @order (ItemID, NewSort, OldSort)
SELECT i.SolutionProjectItemID,
       ROW_NUMBER() OVER (ORDER BY CASE WHEN ISNULL(st.IsClosed, 0) = 1 THEN 1 ELSE 0 END, i.SortOrder, i.SolutionProjectItemID),
       i.SortOrder
FROM   dbo.SolutionProjectItem i
LEFT JOIN dbo.SolutionStatus st ON st.SolutionStatusID = i.SolutionStatusID
WHERE  i.SolutionProjectID = @prmSolutionProjectID
AND    ISNULL(i.ParentItemID, 0) = ISNULL(@prmParentItemID, 0)

DECLARE @moved INT = 0

BEGIN TRANSACTION
    UPDATE i
    SET    i.SortOrder = o.NewSort, i.ModifiedDate = GETDATE(), i.ModifiedBy = LOWER(@prmModifiedBy)
    FROM   dbo.SolutionProjectItem i JOIN @order o ON o.ItemID = i.SolutionProjectItemID
    WHERE  ISNULL(o.OldSort, -1) <> o.NewSort
    SET @moved = @@ROWCOUNT
COMMIT TRANSACTION

SELECT @moved AS ItemsMoved

GO
