SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_UpdateRun_Delete') IS NOT NULL DROP TRIGGER dbo.trg_UpdateRun_Delete
GO
/*

Trigger trg_UpdateRun_Delete on dbo.UpdateRun.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-09  Felix        Leonardo Story 7045 (Echo, Story 5653): audit row into UpdateRun_LOG.

*/

CREATE TRIGGER dbo.trg_UpdateRun_Delete ON dbo.UpdateRun AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.UpdateRun_LOG (IsInsertion, DeletedDate, UpdateRunID, ReleaseTag, ReleaseVersion, FromVersion, OutcomeCode, OutcomeMessage, StartedByCode, RequestedDate, ProcessStartDate, FinishedDate, WholeMs, StepsMs, ComputerName, CreatedDate)
    SELECT 0, GETDATE(), UpdateRunID, ReleaseTag, ReleaseVersion, FromVersion, OutcomeCode, OutcomeMessage, StartedByCode, RequestedDate, ProcessStartDate, FinishedDate, WholeMs, StepsMs, ComputerName, CreatedDate FROM Deleted; END;

GO