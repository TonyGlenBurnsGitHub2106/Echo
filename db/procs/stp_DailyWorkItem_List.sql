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
2026-12-04  Felix        Story 6949: detail preview, priority, assignee, the three checks.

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
       i.CreatedBy, i.CreatedDate, i.ModifiedBy, i.ModifiedDate,
       CAST(LEFT(i.ItemDetail, 300) AS NVARCHAR(300)) AS DetailPreview,
       CAST(CASE WHEN LEN(ISNULL(i.ItemDetail, N'')) > 300 THEN 1 ELSE 0 END AS BIT) AS DetailCut,
       i.Priority, i.AssigneeContactID, c.ContactName AS AssigneeName, i.ReviewedCode, i.QaCode, i.AutomatedCode
FROM   dbo.DailyWorkItem i
JOIN   @ids x ON x.ID = i.DailyWorkEntryID
LEFT JOIN dbo.Contact c ON c.ContactID = i.AssigneeContactID
ORDER BY i.DailyWorkEntryID, i.SortOrder, i.DailyWorkItemID

GO
