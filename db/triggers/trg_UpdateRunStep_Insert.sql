SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_UpdateRunStep_Insert') IS NOT NULL DROP TRIGGER dbo.trg_UpdateRunStep_Insert
GO
/*

Trigger trg_UpdateRunStep_Insert on dbo.UpdateRunStep.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-09  Felix        Leonardo Story 7045 (Echo, Story 5653): audit row into UpdateRunStep_LOG.

*/

CREATE TRIGGER dbo.trg_UpdateRunStep_Insert ON dbo.UpdateRunStep AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.UpdateRunStep_LOG (IsInsertion, DeletedDate, UpdateRunStepID, UpdateRunID, StepNumber, StepName, StartedDate, StepMs, Detail, CreatedDate)
    SELECT 1, NULL, UpdateRunStepID, UpdateRunID, StepNumber, StepName, StartedDate, StepMs, Detail, CreatedDate FROM Inserted; END;

GO