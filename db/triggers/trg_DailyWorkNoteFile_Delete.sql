SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkNoteFile_Delete') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkNoteFile_Delete
GO
/*

Trigger trg_DailyWorkNoteFile_Delete on dbo.DailyWorkNoteFile.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-07  Felix        Story 7002 (Echo, Story 5653): audit row into DailyWorkNoteFile_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkNoteFile_Delete ON dbo.DailyWorkNoteFile AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkNoteFile_LOG (IsInsertion, DeletedDate, DailyWorkNoteFileID, DailyWorkNoteID, DailyWorkFileID, CreatedBy, CreatedDate)
    SELECT 0, GETDATE(), DailyWorkNoteFileID, DailyWorkNoteID, DailyWorkFileID, CreatedBy, CreatedDate FROM Deleted; END;

GO
