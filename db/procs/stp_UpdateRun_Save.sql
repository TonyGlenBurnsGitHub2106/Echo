SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_UpdateRun_Save') IS NOT NULL DROP PROCEDURE dbo.stp_UpdateRun_Save
GO
CREATE PROCEDURE dbo.stp_UpdateRun_Save
    @prmReleaseTag       NVARCHAR(100)  = NULL,
    @prmReleaseVersion   NVARCHAR(40)   = NULL,
    @prmFromVersion      NVARCHAR(40)   = NULL,
    @prmOutcomeCode      VARCHAR(20),
    @prmOutcomeMessage   NVARCHAR(1000) = NULL,
    @prmStartedByCode    VARCHAR(20),
    @prmRequestedDate    DATETIME       = NULL,
    @prmProcessStartDate DATETIME,
    @prmFinishedDate     DATETIME,
    @prmWholeMs          INT,
    @prmComputerName     NVARCHAR(100)  = NULL,
    @prmStepsXml         XML
AS

/*

One update's times, the run and every step, in ONE call (Leonardo Story 7045, Echo Story 5653). Tony: "We would keep
the timers in memory and in a single save or single batch update ... at the end, such that we only have a single SQL
call to update. If the process failed, it simply would not be updated that time, no problem."

@prmStepsXml:  <steps><s n="1" name="Download" started="2026-12-09T17:22:05.120" ms="5321" detail="35.3 MB"/>...</steps>
               started is ISO 8601 (style 126); detail is optional.
StepsMs is worked out here (the sum of the steps), so WholeMs - StepsMs is the time between the steps.
Refuses a second save of the same run (same process start on the same computer). Returns UpdateRunID.

TEST
----

    EXEC stp_UpdateRun_Save @prmReleaseTag = N'build-test', @prmReleaseVersion = N'0.0.1', @prmFromVersion = N'0.0.0',
         @prmOutcomeCode = 'done', @prmStartedByCode = 'window', @prmProcessStartDate = '20261209 10:00:00',
         @prmFinishedDate = '20261209 10:00:13', @prmWholeMs = 13000, @prmComputerName = N'TEST',
         @prmStepsXml = N'<steps><s n="1" name="Download" started="2026-12-09T10:00:01.000" ms="4000" detail="35.3 MB"/></steps>'

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Leonardo Story 7045 (Echo, Story 5653): first version.

*/

SET NOCOUNT ON
SET XACT_ABORT ON

-- ---- validate everything before the first write ----------------------------------------------------------------------
IF @prmOutcomeCode IS NULL OR @prmOutcomeCode NOT IN ('done', 'uptodate', 'failed')
BEGIN RAISERROR('An update ends done, uptodate or failed. Nothing was saved.', 16, 1); RETURN; END
IF @prmStartedByCode IS NULL OR @prmStartedByCode NOT IN ('button', 'window')
BEGIN RAISERROR('An update is started by the button or a window. Nothing was saved.', 16, 1); RETURN; END
IF @prmProcessStartDate IS NULL OR @prmFinishedDate IS NULL
BEGIN RAISERROR('An update needs the time it started and the time it finished. Nothing was saved.', 16, 1); RETURN; END
IF @prmWholeMs IS NULL OR @prmWholeMs < 0
BEGIN RAISERROR('The time of the whole update cannot be below zero. Nothing was saved.', 16, 1); RETURN; END

DECLARE @Steps TABLE (StepNumber INT NOT NULL, StepName NVARCHAR(100) NULL, StartedText NVARCHAR(40) NULL,
                      StartedDate DATETIME NULL, StepMs INT NULL, Detail NVARCHAR(400) NULL)
INSERT INTO @Steps (StepNumber, StepName, StartedText, StepMs, Detail)
SELECT  s.value('@n', 'INT'),
        LEFT(LTRIM(RTRIM(s.value('@name', 'NVARCHAR(200)'))), 100),
        NULLIF(s.value('@started', 'NVARCHAR(40)'), N''),
        s.value('@ms', 'INT'),
        NULLIF(LEFT(s.value('@detail', 'NVARCHAR(800)'), 400), N'')
FROM    @prmStepsXml.nodes('/steps/s') AS x(s)

IF EXISTS (SELECT 1 FROM @Steps WHERE StepNumber IS NULL OR StepName IS NULL OR StepName = N'' OR StepMs IS NULL OR StepMs < 0)
BEGIN RAISERROR('Every step needs a number, a name and a time of zero or more. Nothing was saved.', 16, 1); RETURN; END
IF EXISTS (SELECT StepNumber FROM @Steps GROUP BY StepNumber HAVING COUNT(*) > 1)
BEGIN RAISERROR('Two steps have the same number. Nothing was saved.', 16, 1); RETURN; END
-- ISO 8601 (style 126) never swaps day and month, whatever the language of the login.
UPDATE @Steps SET StartedDate = CONVERT(DATETIME, StartedText, 126) WHERE StartedText IS NOT NULL

IF EXISTS (SELECT 1 FROM dbo.UpdateRun WHERE ProcessStartDate = @prmProcessStartDate
                                         AND ISNULL(ComputerName, N'') = ISNULL(@prmComputerName, N''))
BEGIN RAISERROR('The times of this update were already saved. Nothing was saved.', 16, 1); RETURN; END

DECLARE @StepsMs INT = ISNULL((SELECT SUM(CAST(StepMs AS BIGINT)) FROM @Steps), 0)
DECLARE @UpdateRunID INT

BEGIN TRANSACTION
    INSERT INTO dbo.UpdateRun (ReleaseTag, ReleaseVersion, FromVersion, OutcomeCode, OutcomeMessage, StartedByCode,
                               RequestedDate, ProcessStartDate, FinishedDate, WholeMs, StepsMs, ComputerName)
    VALUES (NULLIF(@prmReleaseTag, N''), NULLIF(@prmReleaseVersion, N''), NULLIF(@prmFromVersion, N''), @prmOutcomeCode,
            NULLIF(@prmOutcomeMessage, N''), @prmStartedByCode, @prmRequestedDate, @prmProcessStartDate, @prmFinishedDate,
            @prmWholeMs, @StepsMs, NULLIF(@prmComputerName, N''))
    SET @UpdateRunID = SCOPE_IDENTITY()

    INSERT INTO dbo.UpdateRunStep (UpdateRunID, StepNumber, StepName, StartedDate, StepMs, Detail)
    SELECT @UpdateRunID, StepNumber, StepName, StartedDate, StepMs, Detail FROM @Steps
COMMIT TRANSACTION

SELECT @UpdateRunID AS UpdateRunID

GO
