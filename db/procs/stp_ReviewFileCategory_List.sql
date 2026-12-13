SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewFileCategory_List') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewFileCategory_List
GO
CREATE PROCEDURE dbo.stp_ReviewFileCategory_List
AS

/*

Story 6949: Reviews' own file categories, in display order, with how many files use each.

TEST
----

    EXEC dbo.stp_ReviewFileCategory_List

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFileCategory_List onto Review's own tables).

*/

SET NOCOUNT ON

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
