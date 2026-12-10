SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_ReviewRound_Delete') IS NOT NULL DROP TRIGGER dbo.trg_ReviewRound_Delete
GO
/*

Trigger trg_ReviewRound_Delete on dbo.ReviewRound.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-09  Felix        Story 7051 (Echo, Story 5653): audit row into ReviewRound_LOG.

*/

CREATE TRIGGER dbo.trg_ReviewRound_Delete ON dbo.ReviewRound AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.ReviewRound_LOG (IsInsertion, DeletedDate, ReviewRoundID, ReviewID, RoundNumber, RoundDate, VerdictCode, Summary, DailyWorkNoteID, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, GETDATE(), ReviewRoundID, ReviewID, RoundNumber, RoundDate, VerdictCode, Summary, DailyWorkNoteID, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Deleted; END;

GO
