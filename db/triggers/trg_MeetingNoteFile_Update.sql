SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_MeetingNoteFile_Update') IS NOT NULL DROP TRIGGER dbo.trg_MeetingNoteFile_Update
GO
/*

Trigger trg_MeetingNoteFile_Update on dbo.MeetingNoteFile.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-17  Felix        Leonardo Story 7115 (Echo, Story 5653): audit row into MeetingNoteFile_LOG.

*/

CREATE TRIGGER dbo.trg_MeetingNoteFile_Update ON dbo.MeetingNoteFile AFTER UPDATE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.MeetingNoteFile_LOG (IsInsertion, MeetingNoteFileID, MeetingNoteID, MeetingFileID, CreatedBy, CreatedDate)
    SELECT 0, MeetingNoteFileID, MeetingNoteID, MeetingFileID, CreatedBy, CreatedDate FROM Inserted; END;

GO
