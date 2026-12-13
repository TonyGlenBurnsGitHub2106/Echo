SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewFileCategory_Reorder') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewFileCategory_Reorder
GO
CREATE PROCEDURE dbo.stp_ReviewFileCategory_Reorder
    @prmReviewFileCategoryIDs VARCHAR(8000)
AS

/*

Story 6949: put Reviews' file categories in the order given (a comma list of ids, first shown first; the
rest keep their order after them). Returns the list (the stp_ReviewFileCategory_List shape).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_ReviewFileCategory_Reorder '3,1,2'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFileCategory_Reorder onto Review's own tables).

*/

SET NOCOUNT ON

DECLARE @order TABLE (Position INT IDENTITY(1,1), CatID INT)
INSERT INTO @order (CatID)
SELECT CAST(LTRIM(RTRIM(items)) AS INT)
FROM   dbo.Split(@prmReviewFileCategoryIDs, ',')
WHERE  LTRIM(RTRIM(items)) NOT LIKE '%[^0-9]%' AND LTRIM(RTRIM(items)) <> ''

DECLARE @listed INT = (SELECT COUNT(*) FROM @order)

UPDATE c
SET    SortOrder = o.Position * 10, ModifiedDate = GETDATE()
FROM   dbo.ReviewFileCategory c
       INNER JOIN (SELECT CatID, MIN(Position) AS Position FROM @order GROUP BY CatID) o ON o.CatID = c.ReviewFileCategoryID

;WITH rest AS (
    SELECT c.ReviewFileCategoryID, ROW_NUMBER() OVER (ORDER BY c.SortOrder, c.CategoryName) AS rn
    FROM   dbo.ReviewFileCategory c
    WHERE  NOT EXISTS (SELECT 1 FROM @order o WHERE o.CatID = c.ReviewFileCategoryID)
)
UPDATE c
SET    SortOrder = (@listed + r.rn) * 10, ModifiedDate = GETDATE()
FROM   dbo.ReviewFileCategory c
       INNER JOIN rest r ON r.ReviewFileCategoryID = c.ReviewFileCategoryID

SELECT  c.ReviewFileCategoryID AS FileCategoryID,
        c.CategoryName,
        ISNULL(c.ColorHex, '')  AS ColorHex,
        c.SortOrder,
        ISNULL(u.UseCount, 0)   AS UseCount
FROM    dbo.ReviewFileCategory c
        LEFT JOIN (SELECT ReviewFileCategoryID, COUNT(*) AS UseCount
                   FROM   dbo.ReviewFileFiling
                   WHERE  ReviewFileCategoryID IS NOT NULL
                   GROUP BY ReviewFileCategoryID) u ON u.ReviewFileCategoryID = c.ReviewFileCategoryID
ORDER BY c.SortOrder, c.CategoryName

GO
