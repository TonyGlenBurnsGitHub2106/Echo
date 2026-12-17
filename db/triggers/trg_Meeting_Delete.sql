SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_Meeting_Delete') IS NOT NULL DROP TRIGGER dbo.trg_Meeting_Delete
GO
/*

Trigger trg_Meeting_Delete on dbo.Meeting.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-17  Felix        Leonardo Story 7114 (Echo, Story 5653): audit row into Meeting_LOG.
2026-12-17  Felix        Leonardo Story 7118: AttendanceCode too.

*/

CREATE TRIGGER dbo.trg_Meeting_Delete ON dbo.Meeting AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.Meeting_LOG (IsInsertion, DeletedDate, MeetingID, Title, MeetingDate, StartTime, MeetingTypeID, TeamID, Rating, IsCancelled, CancelledReason, Notes, DailyWorkEntryID, FromEntryID, IsDeleted, DeletedOn, DeletedBy, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate, AttendanceCode)
    SELECT 0, GETDATE(), MeetingID, Title, MeetingDate, StartTime, MeetingTypeID, TeamID, Rating, IsCancelled, CancelledReason, Notes, DailyWorkEntryID, FromEntryID, IsDeleted, DeletedOn, DeletedBy, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate, AttendanceCode FROM Deleted; END;

GO
