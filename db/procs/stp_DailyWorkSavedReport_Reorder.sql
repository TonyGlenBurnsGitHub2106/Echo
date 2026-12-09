SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkSavedReport_Reorder') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkSavedReport_Reorder
GO
CREATE PROCEDURE dbo.stp_DailyWorkSavedReport_Reorder
    @prmDailyWorkSavedReportIDs VARCHAR(8000),
    @prmUser                    NVARCHAR(100) = NULL
AS

/*

Story 7023 (Echo, Story 5653; Tony: "Make saved reports sequencable, using the standard icon"): put the saved Daily
Work reports in the order given (a comma list of ids, first shown first; any not listed keep their order after them).
Returns the list (the stp_DailyWorkSavedReport_List shape).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkSavedReport_Reorder '3,1,2'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-08  Felix        New (Story 7023).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @order TABLE (Position INT IDENTITY(1,1), ReportID INT)
INSERT INTO @order (ReportID)
SELECT CAST(LTRIM(RTRIM(items)) AS INT)
FROM   dbo.Split(@prmDailyWorkSavedReportIDs, ',')
WHERE  LTRIM(RTRIM(items)) NOT LIKE '%[^0-9]%' AND LTRIM(RTRIM(items)) <> ''

DECLARE @listed INT = (SELECT COUNT(*) FROM @order)

BEGIN TRAN

    UPDATE r
    SET    SortOrder = o.Position * 10, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
    FROM   dbo.DailyWorkSavedReport r
           INNER JOIN (SELECT ReportID, MIN(Position) AS Position FROM @order GROUP BY ReportID) o ON o.ReportID = r.DailyWorkSavedReportID

    ;WITH rest AS (
        SELECT r.DailyWorkSavedReportID, ROW_NUMBER() OVER (ORDER BY r.SortOrder, r.ReportName) AS rn
        FROM   dbo.DailyWorkSavedReport r
        WHERE  NOT EXISTS (SELECT 1 FROM @order o WHERE o.ReportID = r.DailyWorkSavedReportID)
    )
    UPDATE r
    SET    SortOrder = (@listed + x.rn) * 10, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
    FROM   dbo.DailyWorkSavedReport r
           INNER JOIN rest x ON x.DailyWorkSavedReportID = r.DailyWorkSavedReportID

COMMIT

EXEC dbo.stp_DailyWorkSavedReport_List

GO
