SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkFileCategory_Reorder') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkFileCategory_Reorder
GO
CREATE PROCEDURE dbo.stp_DailyWorkFileCategory_Reorder
    @prmDailyWorkFileCategoryIDs VARCHAR(8000)
AS

/*

Story 6949: put Daily Work's file categories in the order given (a comma list of ids, first shown first; the
rest keep their order after them). Returns the list (the stp_DailyWorkFileCategory_List shape).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkFileCategory_Reorder '3,1,2'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).

*/

SET NOCOUNT ON

DECLARE @order TABLE (Position INT IDENTITY(1,1), CatID INT)
INSERT INTO @order (CatID)
SELECT CAST(LTRIM(RTRIM(items)) AS INT)
FROM   dbo.Split(@prmDailyWorkFileCategoryIDs, ',')
WHERE  LTRIM(RTRIM(items)) NOT LIKE '%[^0-9]%' AND LTRIM(RTRIM(items)) <> ''

DECLARE @listed INT = (SELECT COUNT(*) FROM @order)

UPDATE c
SET    SortOrder = o.Position * 10, ModifiedDate = GETDATE()
FROM   dbo.DailyWorkFileCategory c
       INNER JOIN (SELECT CatID, MIN(Position) AS Position FROM @order GROUP BY CatID) o ON o.CatID = c.DailyWorkFileCategoryID

;WITH rest AS (
    SELECT c.DailyWorkFileCategoryID, ROW_NUMBER() OVER (ORDER BY c.SortOrder, c.CategoryName) AS rn
    FROM   dbo.DailyWorkFileCategory c
    WHERE  NOT EXISTS (SELECT 1 FROM @order o WHERE o.CatID = c.DailyWorkFileCategoryID)
)
UPDATE c
SET    SortOrder = (@listed + r.rn) * 10, ModifiedDate = GETDATE()
FROM   dbo.DailyWorkFileCategory c
       INNER JOIN rest r ON r.DailyWorkFileCategoryID = c.DailyWorkFileCategoryID

SELECT  c.DailyWorkFileCategoryID AS FileCategoryID,
        c.CategoryName,
        ISNULL(c.ColorHex, '')  AS ColorHex,
        c.SortOrder,
        ISNULL(u.UseCount, 0)   AS UseCount
FROM    dbo.DailyWorkFileCategory c
        LEFT JOIN (SELECT DailyWorkFileCategoryID, COUNT(*) AS UseCount
                   FROM   dbo.DailyWorkFileFiling
                   WHERE  DailyWorkFileCategoryID IS NOT NULL
                   GROUP BY DailyWorkFileCategoryID) u ON u.DailyWorkFileCategoryID = c.DailyWorkFileCategoryID
ORDER BY c.SortOrder, c.CategoryName

GO
