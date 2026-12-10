SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_UpdateRun_StepAverages') IS NOT NULL DROP PROCEDURE dbo.stp_UpdateRun_StepAverages
GO
CREATE PROCEDURE dbo.stp_UpdateRun_StepAverages
    @prmLastN INT = 10
AS

/*

Where the time goes: over the last @prmLastN finished updates (OutcomeCode 'done' -- an "already up to date" check or
a failure would pull the averages down), the average and the longest time of each step, plus two rows of their own:
RowKind 'whole' (the whole update) and 'between' (the time between the steps). RunCount is how many of those updates had
the step. (Leonardo Story 7045, Echo Story 5653.)

TEST
----

    EXEC stp_UpdateRun_StepAverages
    EXEC stp_UpdateRun_StepAverages @prmLastN = 3

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Leonardo Story 7045 (Echo, Story 5653): first version.

*/

SET NOCOUNT ON

IF @prmLastN IS NULL OR @prmLastN < 1 OR @prmLastN > 100 SET @prmLastN = 10

;WITH LastRuns AS (
    SELECT TOP (@prmLastN) UpdateRunID, WholeMs,
           CASE WHEN WholeMs > StepsMs THEN WholeMs - StepsMs ELSE 0 END AS BetweenMs
    FROM   dbo.UpdateRun
    WHERE  OutcomeCode = 'done'
    ORDER BY FinishedDate DESC, UpdateRunID DESC
)
SELECT  'step' AS RowKind, s.StepName, MIN(s.StepNumber) AS StepOrder,
        AVG(CAST(s.StepMs AS BIGINT)) AS AvgMs, MAX(s.StepMs) AS MaxMs, COUNT(*) AS RunCount,
        (SELECT COUNT(*) FROM LastRuns) AS OfRuns
FROM    dbo.UpdateRunStep s
JOIN    LastRuns r ON r.UpdateRunID = s.UpdateRunID
GROUP BY s.StepName
UNION ALL
SELECT  'between', N'Between the steps', 100000, AVG(CAST(BetweenMs AS BIGINT)), MAX(BetweenMs), COUNT(*), COUNT(*)
FROM    LastRuns
HAVING  COUNT(*) > 0
UNION ALL
SELECT  'whole', N'The whole update', 100001, AVG(CAST(WholeMs AS BIGINT)), MAX(WholeMs), COUNT(*), COUNT(*)
FROM    LastRuns
HAVING  COUNT(*) > 0
ORDER BY StepOrder

GO
