SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkSavedReport_Insert') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkSavedReport_Insert
GO
/*

Trigger trg_DailyWorkSavedReport_Insert on dbo.DailyWorkSavedReport.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-05  Felix        Story 6961 (Echo, Story 5653): audit row into DailyWorkSavedReport_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkSavedReport_Insert ON dbo.DailyWorkSavedReport AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkSavedReport_LOG (IsInsertion, DailyWorkSavedReportID, ReportName, NormalizedName, ReportDescription, ReportKey, ParamsJson, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 1, DailyWorkSavedReportID, ReportName, NormalizedName, ReportDescription, ReportKey, ParamsJson, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Inserted; END;

GO
