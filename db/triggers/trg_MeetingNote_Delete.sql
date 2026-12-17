SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_MeetingNote_Delete') IS NOT NULL DROP TRIGGER dbo.trg_MeetingNote_Delete
GO
/*

Trigger trg_MeetingNote_Delete on dbo.MeetingNote.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-17  Felix        Leonardo Story 7115 (Echo, Story 5653): audit row into MeetingNote_LOG.

*/

CREATE TRIGGER dbo.trg_MeetingNote_Delete ON dbo.MeetingNote AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.MeetingNote_LOG (IsInsertion, DeletedDate, MeetingNoteID, MeetingID, NoteDate, NoteLabel, NoteText, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate, FromDailyWorkNoteID)
    SELECT 0, GETDATE(), MeetingNoteID, MeetingID, NoteDate, NoteLabel, NoteText, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate, FromDailyWorkNoteID FROM Deleted; END;

GO
