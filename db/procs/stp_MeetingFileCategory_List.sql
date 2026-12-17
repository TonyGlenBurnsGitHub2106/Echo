SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingFileCategory_List') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingFileCategory_List
GO
CREATE PROCEDURE dbo.stp_MeetingFileCategory_List
AS

/*

Story 6949: Meetings' own file categories, in display order, with how many files use each.

TEST
----

    EXEC dbo.stp_MeetingFileCategory_List

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFileCategory_List onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from stp_ReviewFileCategory_List onto Meeting's own tables).

*/

SET NOCOUNT ON

SELECT  c.MeetingFileCategoryID AS FileCategoryID,
        c.CategoryName,
        ISNULL(c.ColorHex, '')  AS ColorHex,
        c.SortOrder,
        ISNULL(u.UseCount, 0)   AS UseCount
FROM    dbo.MeetingFileCategory c
        LEFT JOIN (SELECT MeetingFileCategoryID, COUNT(*) AS UseCount
                   FROM   dbo.MeetingFileFiling
                   WHERE  MeetingFileCategoryID IS NOT NULL
                   GROUP BY MeetingFileCategoryID) u ON u.MeetingFileCategoryID = c.MeetingFileCategoryID
ORDER BY c.SortOrder, c.CategoryName

GO
