SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_SolutionDecision_Counts') IS NOT NULL DROP PROCEDURE dbo.stp_SolutionDecision_Counts
GO
CREATE PROCEDURE dbo.stp_SolutionDecision_Counts
    @prmSolutionID INT,
    @prmStatusCode VARCHAR(20)   = NULL,
    @prmSearch     NVARCHAR(200) = NULL
AS

/*

TEST
----

    EXEC stp_SolutionDecision_Counts 6, NULL, NULL

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
11/04/2026  Felix        Story 5695 (Echo): the counts for the Decisions view under the SAME filter as the list --
                         'total' (what matches), 'all' (every decision of the solution) and 'status:<code>' for each
                         status under the search alone. Bucket / BucketKey / Cnt.
12/10/2026  Felix        Story 7054 (Echo): the same filter as the list -- 'current' is proposed or accepted, and the
                         search reads the consequences and a decision number ("D-7").

*/

SET NOCOUNT ON

DECLARE @q NVARCHAR(200) = LTRIM(RTRIM(ISNULL(@prmSearch, N'')))
DECLARE @like NVARCHAR(400) = REPLACE(REPLACE(REPLACE(@q, N'[', N'[[]'), N'%', N'[%]'), N'_', N'[_]')
DECLARE @status VARCHAR(20) = NULLIF(LOWER(LTRIM(RTRIM(ISNULL(@prmStatusCode, '')))), '')
DECLARE @num INT = CASE WHEN @q LIKE N'[Dd]-[0-9]%' THEN TRY_CAST(SUBSTRING(@q, 3, 12) AS INT)
                        WHEN @q LIKE N'[Dd][0-9]%' THEN TRY_CAST(SUBSTRING(@q, 2, 12) AS INT)
                        ELSE TRY_CAST(@q AS INT) END

;WITH Found AS (
    SELECT d.StatusCode
    FROM   dbo.SolutionDecision d
    WHERE  d.SolutionID = @prmSolutionID
      AND  (@q = N'' OR d.DecisionTitle LIKE N'%' + @like + N'%' OR d.Context LIKE N'%' + @like + N'%'
                     OR d.OptionsText LIKE N'%' + @like + N'%' OR d.Outcome LIKE N'%' + @like + N'%'
                     OR d.Consequences LIKE N'%' + @like + N'%' OR d.DecisionNumber = @num)
)
SELECT 'total' AS Bucket, '' AS BucketKey, COUNT(*) AS Cnt FROM Found WHERE @status IS NULL OR StatusCode = @status OR (@status = 'current' AND StatusCode IN ('proposed', 'accepted'))
UNION ALL
SELECT 'status', StatusCode, COUNT(*) FROM Found GROUP BY StatusCode
UNION ALL
SELECT 'all', '', COUNT(*) FROM dbo.SolutionDecision WHERE SolutionID = @prmSolutionID

GO
