SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_MeetingMinute_Delete') IS NOT NULL DROP TRIGGER dbo.trg_MeetingMinute_Delete
GO
/*

Trigger trg_MeetingMinute_Delete on dbo.MeetingMinute.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-17  Felix        Leonardo Story 7115 (Echo, Story 5653): audit row into MeetingMinute_LOG.

*/

CREATE TRIGGER dbo.trg_MeetingMinute_Delete ON dbo.MeetingMinute AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.MeetingMinute_LOG (IsInsertion, DeletedDate, MeetingMinuteID, MeetingID, KindCode, MinuteText, ContactID, DueDate, IsDone, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, GETDATE(), MeetingMinuteID, MeetingID, KindCode, MinuteText, ContactID, DueDate, IsDone, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Deleted; END;

GO
