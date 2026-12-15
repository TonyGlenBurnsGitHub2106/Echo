SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkEntry_Delete') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkEntry_Delete
GO
/*

Trigger trg_DailyWorkEntry_Delete on dbo.DailyWorkEntry.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-11-25  Felix        Story 6852 (Daily Work): audit row into DailyWorkEntry_LOG.
2026-12-03  Felix        Story 6933: carries Title.
2026-12-04  Felix        Story 6936: carries ResolvedDate and Resolution.
2026-12-04  Felix        Story 6947: carries TodoRank.$12026-12-15  Felix        Leonardo Story 7101: carries StatusCode, IsDeleted, DeletedOn, DeletedBy.
*/

CREATE TRIGGER dbo.trg_DailyWorkEntry_Delete ON dbo.DailyWorkEntry AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkEntry_LOG (IsInsertion, DeletedDate, DailyWorkEntryID, WorkDate, WorkDone, StoryRef, TeamID, DailyWorkKindID, MinutesSpent, IsFollowUp, Notes, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate, Title, ResolvedDate, Resolution, TodoRank, AssigneeContactID, StatusCode, IsDeleted, DeletedOn, DeletedBy)
    SELECT 0, GETDATE(), DailyWorkEntryID, WorkDate, WorkDone, StoryRef, TeamID, DailyWorkKindID, MinutesSpent, IsFollowUp, Notes, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate, Title, ResolvedDate, Resolution, TodoRank, AssigneeContactID, StatusCode, IsDeleted, DeletedOn, DeletedBy FROM Deleted; END;

GO
