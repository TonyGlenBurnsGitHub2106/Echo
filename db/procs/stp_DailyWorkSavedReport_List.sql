SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkSavedReport_List') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkSavedReport_List
GO
CREATE PROCEDURE dbo.stp_DailyWorkSavedReport_List
AS

/*

TEST
----

    EXEC stp_DailyWorkSavedReport_List

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/05/2026  Felix        Story 6961 (Echo, Story 5653): every saved Daily Work report, in the order kept (then by name).

*/

SET NOCOUNT ON

SELECT  DailyWorkSavedReportID, ReportName, ReportDescription, ReportKey, ParamsJson, SortOrder,
        CreatedBy, CreatedDate, ModifiedBy, ModifiedDate
FROM    dbo.DailyWorkSavedReport
ORDER BY SortOrder, ReportName

GO
