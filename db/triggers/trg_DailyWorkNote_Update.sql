SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkNote_Update') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkNote_Update
GO
/*

Trigger trg_DailyWorkNote_Update on dbo.DailyWorkNote.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-03  Felix        Story 6934 (Daily Work dated notes): audit row into DailyWorkNote_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkNote_Update ON dbo.DailyWorkNote AFTER UPDATE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkNote_LOG (IsInsertion, DailyWorkNoteID, DailyWorkEntryID, NoteDate, NoteText, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, DailyWorkNoteID, DailyWorkEntryID, NoteDate, NoteText, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Inserted; END;

GO
