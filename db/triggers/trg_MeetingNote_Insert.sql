SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_MeetingNote_Insert') IS NOT NULL DROP TRIGGER dbo.trg_MeetingNote_Insert
GO
/*

Trigger trg_MeetingNote_Insert on dbo.MeetingNote.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-17  Felix        Leonardo Story 7115 (Echo, Story 5653): audit row into MeetingNote_LOG.

*/

CREATE TRIGGER dbo.trg_MeetingNote_Insert ON dbo.MeetingNote AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.MeetingNote_LOG (IsInsertion, MeetingNoteID, MeetingID, NoteDate, NoteLabel, NoteText, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate, FromDailyWorkNoteID)
    SELECT 1, MeetingNoteID, MeetingID, NoteDate, NoteLabel, NoteText, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate, FromDailyWorkNoteID FROM Inserted; END;

GO
