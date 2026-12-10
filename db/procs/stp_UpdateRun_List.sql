SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_UpdateRun_List') IS NOT NULL DROP PROCEDURE dbo.stp_UpdateRun_List
GO
CREATE PROCEDURE dbo.stp_UpdateRun_List
    @prmOffset   INT = 0,
    @prmPageSize INT = 50
AS

/*

One page of updates, newest first, for Settings -> Update Times (Leonardo Story 7045, Echo Story 5653).
TotalCount is every update saved; BetweenMs is the whole update less the sum of its steps.
stp_UpdateRunStep_ListForPage gives the steps of the same page.

TEST
----

    EXEC stp_UpdateRun_List
    EXEC stp_UpdateRun_List @prmOffset = 50, @prmPageSize = 50

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Leonardo Story 7045 (Echo, Story 5653): first version.

*/

SET NOCOUNT ON

IF @prmOffset IS NULL OR @prmOffset < 0 SET @prmOffset = 0
IF @prmPageSize IS NULL OR @prmPageSize < 1 OR @prmPageSize > 200 SET @prmPageSize = 50

SELECT  UpdateRunID, ReleaseTag, ReleaseVersion, FromVersion, OutcomeCode, OutcomeMessage, StartedByCode,
        RequestedDate, ProcessStartDate, FinishedDate, WholeMs, StepsMs,
        CASE WHEN WholeMs > StepsMs THEN WholeMs - StepsMs ELSE 0 END AS BetweenMs,
        ComputerName,
        COUNT(*) OVER () AS TotalCount
FROM    dbo.UpdateRun
ORDER BY FinishedDate DESC, UpdateRunID DESC
OFFSET @prmOffset ROWS FETCH NEXT @prmPageSize ROWS ONLY

GO
