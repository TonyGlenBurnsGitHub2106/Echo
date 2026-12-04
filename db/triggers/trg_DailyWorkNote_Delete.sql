SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkNote_Delete') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkNote_Delete
GO
/*

Trigger trg_DailyWorkNote_Delete on dbo.DailyWorkNote.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-03  Felix        Story 6934 (Daily Work dated notes): audit row into DailyWorkNote_LOG.
2026-12-04  Felix        Story 6936: carries DailyWorkItemID.
2026-12-04  Felix        Story 6949: carries NoteLabel.

*/

CREATE TRIGGER dbo.trg_DailyWorkNote_Delete ON dbo.DailyWorkNote AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkNote_LOG (IsInsertion, DeletedDate, DailyWorkNoteID, DailyWorkEntryID, NoteDate, NoteText, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate, DailyWorkItemID, NoteLabel)
    SELECT 0, GETDATE(), DailyWorkNoteID, DailyWorkEntryID, NoteDate, NoteText, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate, DailyWorkItemID, NoteLabel FROM Deleted; END;

GO
