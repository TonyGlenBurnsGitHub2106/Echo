SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkSetting_Update') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkSetting_Update
GO
/*

Trigger trg_DailyWorkSetting_Update on dbo.DailyWorkSetting.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work files folder setting): audit row into DailyWorkSetting_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkSetting_Update ON dbo.DailyWorkSetting AFTER UPDATE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkSetting_LOG (IsInsertion, DailyWorkSettingID, SettingKey, SettingValue, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, DailyWorkSettingID, SettingKey, SettingValue, CreatedDate, ModifiedBy, ModifiedDate FROM Inserted; END;

GO
