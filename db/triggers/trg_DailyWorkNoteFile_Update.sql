SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkNoteFile_Update') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkNoteFile_Update
GO
/*

Trigger trg_DailyWorkNoteFile_Update on dbo.DailyWorkNoteFile.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-07  Felix        Story 7002 (Echo, Story 5653): audit row into DailyWorkNoteFile_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkNoteFile_Update ON dbo.DailyWorkNoteFile AFTER UPDATE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkNoteFile_LOG (IsInsertion, DeletedDate, DailyWorkNoteFileID, DailyWorkNoteID, DailyWorkFileID, CreatedBy, CreatedDate)
    SELECT 0, NULL, DailyWorkNoteFileID, DailyWorkNoteID, DailyWorkFileID, CreatedBy, CreatedDate FROM Inserted; END;

GO
