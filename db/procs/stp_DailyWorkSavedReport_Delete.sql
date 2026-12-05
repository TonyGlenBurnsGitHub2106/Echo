SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkSavedReport_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkSavedReport_Delete
GO
CREATE PROCEDURE dbo.stp_DailyWorkSavedReport_Delete
    @prmDailyWorkSavedReportID INT
AS

/*

TEST
----

    EXEC stp_DailyWorkSavedReport_Delete 4

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/05/2026  Felix        Story 6961 (Echo, Story 5653): delete one saved report (the page asks first; the row stays in
                         DailyWorkSavedReport_LOG). Returns RowsAffected.

*/

SET NOCOUNT ON

DELETE FROM dbo.DailyWorkSavedReport WHERE DailyWorkSavedReportID = @prmDailyWorkSavedReportID
SELECT @@ROWCOUNT AS RowsAffected

GO
