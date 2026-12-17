SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_MeetingMinute_Insert') IS NOT NULL DROP TRIGGER dbo.trg_MeetingMinute_Insert
GO
/*

Trigger trg_MeetingMinute_Insert on dbo.MeetingMinute.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-17  Felix        Leonardo Story 7115 (Echo, Story 5653): audit row into MeetingMinute_LOG.

*/

CREATE TRIGGER dbo.trg_MeetingMinute_Insert ON dbo.MeetingMinute AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.MeetingMinute_LOG (IsInsertion, MeetingMinuteID, MeetingID, KindCode, MinuteText, ContactID, DueDate, IsDone, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 1, MeetingMinuteID, MeetingID, KindCode, MinuteText, ContactID, DueDate, IsDone, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Inserted; END;

GO
