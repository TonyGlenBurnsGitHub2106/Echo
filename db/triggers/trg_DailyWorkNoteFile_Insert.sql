SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkNoteFile_Insert') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkNoteFile_Insert
GO
/*

Trigger trg_DailyWorkNoteFile_Insert on dbo.DailyWorkNoteFile.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-07  Felix        Story 7002 (Echo, Story 5653): audit row into DailyWorkNoteFile_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkNoteFile_Insert ON dbo.DailyWorkNoteFile AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkNoteFile_LOG (IsInsertion, DeletedDate, DailyWorkNoteFileID, DailyWorkNoteID, DailyWorkFileID, CreatedBy, CreatedDate)
    SELECT 1, NULL, DailyWorkNoteFileID, DailyWorkNoteID, DailyWorkFileID, CreatedBy, CreatedDate FROM Inserted; END;

GO
