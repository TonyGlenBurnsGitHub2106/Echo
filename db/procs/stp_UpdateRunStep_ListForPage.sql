SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_UpdateRunStep_ListForPage') IS NOT NULL DROP PROCEDURE dbo.stp_UpdateRunStep_ListForPage
GO
CREATE PROCEDURE dbo.stp_UpdateRunStep_ListForPage
    @prmOffset   INT = 0,
    @prmPageSize INT = 50
AS

/*

The steps of the updates on one page of stp_UpdateRun_List (same offset and page size, same order), in step order
(Leonardo Story 7045, Echo Story 5653).

TEST
----

    EXEC stp_UpdateRunStep_ListForPage

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Leonardo Story 7045 (Echo, Story 5653): first version.

*/

SET NOCOUNT ON

IF @prmOffset IS NULL OR @prmOffset < 0 SET @prmOffset = 0
IF @prmPageSize IS NULL OR @prmPageSize < 1 OR @prmPageSize > 200 SET @prmPageSize = 50

;WITH PageRuns AS (
    SELECT  UpdateRunID
    FROM    dbo.UpdateRun
    ORDER BY FinishedDate DESC, UpdateRunID DESC
    OFFSET @prmOffset ROWS FETCH NEXT @prmPageSize ROWS ONLY
)
SELECT  s.UpdateRunStepID, s.UpdateRunID, s.StepNumber, s.StepName, s.StartedDate, s.StepMs, s.Detail
FROM    dbo.UpdateRunStep s
JOIN    PageRuns p ON p.UpdateRunID = s.UpdateRunID
ORDER BY s.UpdateRunID DESC, s.StepNumber

GO
