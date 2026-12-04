SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkItem_List') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkItem_List
GO
CREATE PROCEDURE dbo.stp_DailyWorkItem_List
    @prmEntryIDs VARCHAR(8000)   -- the stories, comma separated
AS

/*

Story 6936 (Daily Work checklists): the checklist items of the stories on the list, in order
(story, then the level, then SortOrder); the page builds the tree from ParentItemID. NoteCount is
the notes written on the item (its own Done note is not counted).

TEST
----

    EXEC dbo.stp_DailyWorkItem_List @prmEntryIDs = '1,2,3'

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6936).

*/

SET NOCOUNT ON

DECLARE @ids TABLE (ID INT PRIMARY KEY)
INSERT INTO @ids (ID)
SELECT DISTINCT CAST(LTRIM(RTRIM(items)) AS INT)
FROM   dbo.Split(ISNULL(@prmEntryIDs, ''), ',')
WHERE  LTRIM(RTRIM(items)) <> '' AND LTRIM(RTRIM(items)) NOT LIKE '%[^0-9]%' AND LEN(LTRIM(RTRIM(items))) <= 9

SELECT i.DailyWorkItemID, i.DailyWorkEntryID, i.ParentItemID, i.ItemTitle, i.StatusCode, i.DueDate,
       i.CompletedDate, i.SortOrder,
       (SELECT COUNT(*) FROM dbo.DailyWorkNote n
        WHERE n.DailyWorkItemID = i.DailyWorkItemID AND n.DailyWorkNoteID <> ISNULL(i.DoneNoteID, 0)) AS NoteCount,
       i.CreatedBy, i.CreatedDate, i.ModifiedBy, i.ModifiedDate
FROM   dbo.DailyWorkItem i
JOIN   @ids x ON x.ID = i.DailyWorkEntryID
ORDER BY i.DailyWorkEntryID, i.SortOrder, i.DailyWorkItemID

GO
