SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkSetting_Get') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkSetting_Get
GO
CREATE PROCEDURE dbo.stp_DailyWorkSetting_Get
    @prmSettingKey VARCHAR(100)
AS

/*

Story 6949: one Daily Work setting (the first is FilesFolder, where new files are saved). No row = not set.

TEST
----

    EXEC dbo.stp_DailyWorkSetting_Get 'FilesFolder'

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).

*/

SET NOCOUNT ON

SELECT SettingKey, SettingValue, ModifiedBy, ModifiedDate
FROM   dbo.DailyWorkSetting
WHERE  SettingKey = @prmSettingKey

GO
