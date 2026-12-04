SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkSetting_Save') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkSetting_Save
GO
CREATE PROCEDURE dbo.stp_DailyWorkSetting_Save
    @prmSettingKey   VARCHAR(100),
    @prmSettingValue NVARCHAR(1000),
    @prmModifiedBy   NVARCHAR(100) = NULL
AS

/*

Story 6949: set one Daily Work setting (blank clears it back to the default). The service validates the value
first (a folder is created and written to before it is saved). Returns the row.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkSetting_Save 'FilesFolder', N'D:\Work\DailyWorkFiles', 'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @key VARCHAR(100)   = LTRIM(RTRIM(ISNULL(@prmSettingKey, '')))
DECLARE @val NVARCHAR(1000) = NULLIF(LTRIM(RTRIM(ISNULL(@prmSettingValue, N''))), N'')
IF @key = '' BEGIN RAISERROR('A setting needs its name. Nothing was saved.', 16, 1) RETURN END

BEGIN TRAN
    IF EXISTS (SELECT 1 FROM dbo.DailyWorkSetting WHERE SettingKey = @key)
        UPDATE dbo.DailyWorkSetting SET SettingValue = @val, ModifiedBy = @prmModifiedBy, ModifiedDate = GETDATE() WHERE SettingKey = @key
    ELSE
        INSERT INTO dbo.DailyWorkSetting (SettingKey, SettingValue, ModifiedBy, ModifiedDate) VALUES (@key, @val, @prmModifiedBy, GETDATE())
COMMIT

SELECT SettingKey, SettingValue, ModifiedBy, ModifiedDate FROM dbo.DailyWorkSetting WHERE SettingKey = @key

GO
