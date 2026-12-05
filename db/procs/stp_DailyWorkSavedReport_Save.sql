SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkSavedReport_Save') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkSavedReport_Save
GO
CREATE PROCEDURE dbo.stp_DailyWorkSavedReport_Save
    @prmDailyWorkSavedReportID INT,
    @prmReportName             NVARCHAR(100),
    @prmReportDescription      NVARCHAR(1000),
    @prmReportKey              VARCHAR(40),
    @prmParamsJson             NVARCHAR(4000),
    @prmUser                   NVARCHAR(100)
AS

/*

TEST
----

    EXEC stp_DailyWorkSavedReport_Save 0, N'Claims batch week', N'What I did for Matt', 'week-done', N'{"kind":"week-done"}', N'tony'

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/05/2026  Felix        Story 6961 (Echo, Story 5653): save a Daily Work report under a name (0 = a new one). Names are
                         unique (any case). At most 200 saved reports. Returns its id.

*/

SET NOCOUNT ON

DECLARE @id   INT            = ISNULL(@prmDailyWorkSavedReportID, 0)
DECLARE @name NVARCHAR(100)  = LTRIM(RTRIM(ISNULL(@prmReportName, N'')))
DECLARE @desc NVARCHAR(1000) = NULLIF(LTRIM(RTRIM(ISNULL(@prmReportDescription, N''))), N'')
DECLARE @key  VARCHAR(40)    = LOWER(LTRIM(RTRIM(ISNULL(@prmReportKey, ''))))
DECLARE @json NVARCHAR(4000) = LTRIM(RTRIM(ISNULL(@prmParamsJson, N'')))
DECLARE @norm NVARCHAR(100)  = LOWER(@name)

IF @name = N'' BEGIN RAISERROR('A saved report needs a name. Nothing was saved.', 16, 1) RETURN END
IF @key = '' BEGIN RAISERROR('A saved report needs the report it runs. Nothing was saved.', 16, 1) RETURN END
IF LEFT(@json, 1) <> N'{' OR RIGHT(@json, 1) <> N'}' BEGIN RAISERROR('A saved report keeps its choices as an object. Nothing was saved.', 16, 1) RETURN END
IF @id <> 0 AND NOT EXISTS (SELECT 1 FROM dbo.DailyWorkSavedReport WHERE DailyWorkSavedReportID = @id)
BEGIN RAISERROR('That saved report is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF EXISTS (SELECT 1 FROM dbo.DailyWorkSavedReport WHERE NormalizedName = @norm AND DailyWorkSavedReportID <> @id)
BEGIN
    DECLARE @dup NVARCHAR(400) = N'There is already a saved report named "' + @name + N'". Nothing was saved.'
    RAISERROR(@dup, 16, 1) RETURN
END
IF @id = 0 AND (SELECT COUNT(*) FROM dbo.DailyWorkSavedReport) >= 200
BEGIN RAISERROR('There are 200 saved reports already. Delete one first. Nothing was saved.', 16, 1) RETURN END

SET XACT_ABORT ON
BEGIN TRY
    BEGIN TRANSACTION
    IF @id <> 0
        UPDATE dbo.DailyWorkSavedReport
        SET    ReportName = @name, NormalizedName = @norm, ReportDescription = @desc, ReportKey = @key, ParamsJson = @json,
               ModifiedBy = @prmUser, ModifiedDate = GETDATE()
        WHERE  DailyWorkSavedReportID = @id
    ELSE
    BEGIN
        INSERT INTO dbo.DailyWorkSavedReport (ReportName, NormalizedName, ReportDescription, ReportKey, ParamsJson, SortOrder, CreatedBy)
        VALUES (@name, @norm, @desc, @key, @json,
                ISNULL((SELECT MAX(SortOrder) FROM dbo.DailyWorkSavedReport WITH (UPDLOCK, HOLDLOCK)), 0) + 1, @prmUser)
        SET @id = CAST(SCOPE_IDENTITY() AS INT)
    END
    COMMIT TRANSACTION
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION
    DECLARE @msg NVARCHAR(2000) = ERROR_MESSAGE()
    RAISERROR(@msg, 16, 1)
    RETURN
END CATCH

SELECT @id AS DailyWorkSavedReportID

GO
