SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkNote_Insert') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkNote_Insert
GO
/*

Trigger trg_DailyWorkNote_Insert on dbo.DailyWorkNote.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-03  Felix        Story 6934 (Daily Work dated notes): audit row into DailyWorkNote_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkNote_Insert ON dbo.DailyWorkNote AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkNote_LOG (IsInsertion, DailyWorkNoteID, DailyWorkEntryID, NoteDate, NoteText, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 1, DailyWorkNoteID, DailyWorkEntryID, NoteDate, NoteText, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Inserted; END;

GO
