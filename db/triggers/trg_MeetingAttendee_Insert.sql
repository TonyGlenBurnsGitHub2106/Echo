SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_MeetingAttendee_Insert') IS NOT NULL DROP TRIGGER dbo.trg_MeetingAttendee_Insert
GO
/*

Trigger trg_MeetingAttendee_Insert on dbo.MeetingAttendee.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-17  Felix        Leonardo Story 7115 (Echo, Story 5653): audit row into MeetingAttendee_LOG.

*/

CREATE TRIGGER dbo.trg_MeetingAttendee_Insert ON dbo.MeetingAttendee AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.MeetingAttendee_LOG (IsInsertion, MeetingAttendeeID, MeetingID, ContactID, CreatedBy, CreatedDate)
    SELECT 1, MeetingAttendeeID, MeetingID, ContactID, CreatedBy, CreatedDate FROM Inserted; END;

GO
