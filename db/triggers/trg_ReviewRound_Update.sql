SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_ReviewRound_Update') IS NOT NULL DROP TRIGGER dbo.trg_ReviewRound_Update
GO
/*

Trigger trg_ReviewRound_Update on dbo.ReviewRound.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-09  Felix        Story 7051 (Echo, Story 5653): audit row into ReviewRound_LOG.

*/

CREATE TRIGGER dbo.trg_ReviewRound_Update ON dbo.ReviewRound AFTER UPDATE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.ReviewRound_LOG (IsInsertion, ReviewRoundID, ReviewID, RoundNumber, RoundDate, VerdictCode, Summary, DailyWorkNoteID, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, ReviewRoundID, ReviewID, RoundNumber, RoundDate, VerdictCode, Summary, DailyWorkNoteID, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Inserted; END;

GO
