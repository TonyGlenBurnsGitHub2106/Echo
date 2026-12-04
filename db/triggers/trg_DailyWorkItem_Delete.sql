SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkItem_Delete') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkItem_Delete
GO
/*

Trigger trg_DailyWorkItem_Delete on dbo.DailyWorkItem.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6936 (Daily Work checklists): audit row into DailyWorkItem_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkItem_Delete ON dbo.DailyWorkItem AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkItem_LOG (IsInsertion, DeletedDate, DailyWorkItemID, DailyWorkEntryID, ParentItemID, ItemTitle, StatusCode, DueDate, CompletedDate, DoneNoteID, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, GETDATE(), DailyWorkItemID, DailyWorkEntryID, ParentItemID, ItemTitle, StatusCode, DueDate, CompletedDate, DoneNoteID, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Deleted; END;

GO
