SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingFileCategory_Reorder') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingFileCategory_Reorder
GO
CREATE PROCEDURE dbo.stp_MeetingFileCategory_Reorder
    @prmMeetingFileCategoryIDs VARCHAR(8000)
AS

/*

Story 6949: put Meetings' file categories in the order given (a comma list of ids, first shown first; the
rest keep their order after them). Returns the list (the stp_MeetingFileCategory_List shape).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_MeetingFileCategory_Reorder '3,1,2'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFileCategory_Reorder onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from stp_ReviewFileCategory_Reorder onto Meeting's own tables).

*/

SET NOCOUNT ON

DECLARE @order TABLE (Position INT IDENTITY(1,1), CatID INT)
INSERT INTO @order (CatID)
SELECT CAST(LTRIM(RTRIM(items)) AS INT)
FROM   dbo.Split(@prmMeetingFileCategoryIDs, ',')
WHERE  LTRIM(RTRIM(items)) NOT LIKE '%[^0-9]%' AND LTRIM(RTRIM(items)) <> ''

DECLARE @listed INT = (SELECT COUNT(*) FROM @order)

UPDATE c
SET    SortOrder = o.Position * 10, ModifiedDate = GETDATE()
FROM   dbo.MeetingFileCategory c
       INNER JOIN (SELECT CatID, MIN(Position) AS Position FROM @order GROUP BY CatID) o ON o.CatID = c.MeetingFileCategoryID

;WITH rest AS (
    SELECT c.MeetingFileCategoryID, ROW_NUMBER() OVER (ORDER BY c.SortOrder, c.CategoryName) AS rn
    FROM   dbo.MeetingFileCategory c
    WHERE  NOT EXISTS (SELECT 1 FROM @order o WHERE o.CatID = c.MeetingFileCategoryID)
)
UPDATE c
SET    SortOrder = (@listed + r.rn) * 10, ModifiedDate = GETDATE()
FROM   dbo.MeetingFileCategory c
       INNER JOIN rest r ON r.MeetingFileCategoryID = c.MeetingFileCategoryID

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
