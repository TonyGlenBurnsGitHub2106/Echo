SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingAttendee_List') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingAttendee_List
GO
CREATE PROCEDURE dbo.stp_MeetingAttendee_List
    @prmMeetingID INT
AS

/*

Who was at a meeting (optional), by name.

TEST
----

    EXEC dbo.stp_MeetingAttendee_List 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7115 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

SELECT a.MeetingAttendeeID, a.MeetingID, a.ContactID, c.ContactName, c.TeamID, a.CreatedDate
FROM   dbo.MeetingAttendee a
JOIN   dbo.Contact c ON c.ContactID = a.ContactID
WHERE  a.MeetingID = @prmMeetingID
ORDER BY c.ContactName

GO
