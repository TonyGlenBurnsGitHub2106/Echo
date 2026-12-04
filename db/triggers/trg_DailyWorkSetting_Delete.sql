SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_DailyWorkSetting_Delete') IS NOT NULL DROP TRIGGER dbo.trg_DailyWorkSetting_Delete
GO
/*

Trigger trg_DailyWorkSetting_Delete on dbo.DailyWorkSetting.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-04  Felix        Story 6949 (Daily Work files folder setting): audit row into DailyWorkSetting_LOG.

*/

CREATE TRIGGER dbo.trg_DailyWorkSetting_Delete ON dbo.DailyWorkSetting AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.DailyWorkSetting_LOG (IsInsertion, DeletedDate, DailyWorkSettingID, SettingKey, SettingValue, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, GETDATE(), DailyWorkSettingID, SettingKey, SettingValue, CreatedDate, ModifiedBy, ModifiedDate FROM Deleted; END;

GO
