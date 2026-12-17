SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_MeetingMinute_Update') IS NOT NULL DROP TRIGGER dbo.trg_MeetingMinute_Update
GO
/*

Trigger trg_MeetingMinute_Update on dbo.MeetingMinute.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-17  Felix        Leonardo Story 7115 (Echo, Story 5653): audit row into MeetingMinute_LOG.

*/

CREATE TRIGGER dbo.trg_MeetingMinute_Update ON dbo.MeetingMinute AFTER UPDATE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.MeetingMinute_LOG (IsInsertion, MeetingMinuteID, MeetingID, KindCode, MinuteText, ContactID, DueDate, IsDone, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, MeetingMinuteID, MeetingID, KindCode, MinuteText, ContactID, DueDate, IsDone, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Inserted; END;

GO
