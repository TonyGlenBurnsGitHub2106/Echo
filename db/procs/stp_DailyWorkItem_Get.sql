SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkItem_Get') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkItem_Get
GO
CREATE PROCEDURE dbo.stp_DailyWorkItem_Get
    @prmItemID INT
AS

/*

Story 6949 (Daily Work items): one checklist item, whole (its full detail), for its View and Edit.
Its notes come with the story (stp_DailyWorkNote_List carries DailyWorkItemID).

TEST
----

    EXEC dbo.stp_DailyWorkItem_Get @prmItemID = 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949).

*/

SET NOCOUNT ON

SELECT i.DailyWorkItemID, i.DailyWorkEntryID, i.ParentItemID, i.ItemTitle, i.StatusCode, i.DueDate,
       i.CompletedDate, i.SortOrder,
       (SELECT COUNT(*) FROM dbo.DailyWorkNote n
        WHERE n.DailyWorkItemID = i.DailyWorkItemID AND n.DailyWorkNoteID <> ISNULL(i.DoneNoteID, 0)) AS NoteCount,
       i.CreatedBy, i.CreatedDate, i.ModifiedBy, i.ModifiedDate,
       i.ItemDetail AS DetailPreview, CAST(0 AS BIT) AS DetailCut,
       i.Priority, i.AssigneeContactID, c.ContactName AS AssigneeName, i.ReviewedCode, i.QaCode, i.AutomatedCode
FROM   dbo.DailyWorkItem i
LEFT JOIN dbo.Contact c ON c.ContactID = i.AssigneeContactID
WHERE  i.DailyWorkItemID = @prmItemID

GO
