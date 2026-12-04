SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkFileCategory_List') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkFileCategory_List
GO
CREATE PROCEDURE dbo.stp_DailyWorkFileCategory_List
AS

/*

Story 6949: Daily Work's own file categories, in display order, with how many files use each.

TEST
----

    EXEC dbo.stp_DailyWorkFileCategory_List

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).

*/

SET NOCOUNT ON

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
