SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_MeetingNote_Update') IS NOT NULL DROP TRIGGER dbo.trg_MeetingNote_Update
GO
/*

Trigger trg_MeetingNote_Update on dbo.MeetingNote.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-17  Felix        Leonardo Story 7115 (Echo, Story 5653): audit row into MeetingNote_LOG.

*/

CREATE TRIGGER dbo.trg_MeetingNote_Update ON dbo.MeetingNote AFTER UPDATE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.MeetingNote_LOG (IsInsertion, MeetingNoteID, MeetingID, NoteDate, NoteLabel, NoteText, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate, FromDailyWorkNoteID)
    SELECT 0, MeetingNoteID, MeetingID, NoteDate, NoteLabel, NoteText, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate, FromDailyWorkNoteID FROM Inserted; END;

GO
