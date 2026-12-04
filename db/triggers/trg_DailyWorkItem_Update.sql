SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkItem_Update') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkItem_Update
GO
/*

Trigger trg_DailyWorkItem_Update on dbo.DailyWorkItem.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6936 (Daily Work checklists): audit row into DailyWorkItem_LOG.
2026-12-04  Felix        Story 6949: detail, priority, assignee and the three checks.

*/

CREATE TRIGGER dbo.trg_DailyWorkItem_Update ON dbo.DailyWorkItem AFTER UPDATE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkItem_LOG (IsInsertion, DailyWorkItemID, DailyWorkEntryID, ParentItemID, ItemTitle, StatusCode, DueDate, CompletedDate, DoneNoteID, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate, ItemDetail, Priority, AssigneeContactID, ReviewedCode, QaCode, AutomatedCode)
    SELECT 0, DailyWorkItemID, DailyWorkEntryID, ParentItemID, ItemTitle, StatusCode, DueDate, CompletedDate, DoneNoteID, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate, ItemDetail, Priority, AssigneeContactID, ReviewedCode, QaCode, AutomatedCode FROM Inserted; END;

GO
