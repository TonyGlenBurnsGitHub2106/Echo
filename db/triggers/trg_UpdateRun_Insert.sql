SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_UpdateRun_Insert') IS NOT NULL DROP TRIGGER dbo.trg_UpdateRun_Insert
GO
/*

Trigger trg_UpdateRun_Insert on dbo.UpdateRun.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-09  Felix        Leonardo Story 7045 (Echo, Story 5653): audit row into UpdateRun_LOG.

*/

CREATE TRIGGER dbo.trg_UpdateRun_Insert ON dbo.UpdateRun AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.UpdateRun_LOG (IsInsertion, DeletedDate, UpdateRunID, ReleaseTag, ReleaseVersion, FromVersion, OutcomeCode, OutcomeMessage, StartedByCode, RequestedDate, ProcessStartDate, FinishedDate, WholeMs, StepsMs, ComputerName, CreatedDate)
    SELECT 1, NULL, UpdateRunID, ReleaseTag, ReleaseVersion, FromVersion, OutcomeCode, OutcomeMessage, StartedByCode, RequestedDate, ProcessStartDate, FinishedDate, WholeMs, StepsMs, ComputerName, CreatedDate FROM Inserted; END;

GO