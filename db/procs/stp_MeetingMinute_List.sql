SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingMinute_List') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingMinute_List
GO
CREATE PROCEDURE dbo.stp_MeetingMinute_List
    @prmMeetingID INT
AS

/*

A meeting's minutes in their order: each line's kind (note, decision, action), words, contact, and an action's due day and done mark.

TEST
----

    EXEC dbo.stp_MeetingMinute_List 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7115 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

SELECT m.MeetingMinuteID, m.MeetingID, m.KindCode, m.MinuteText, m.ContactID, c.ContactName, m.DueDate, m.IsDone, m.SortOrder,
       m.CreatedBy, m.CreatedDate, m.ModifiedBy, m.ModifiedDate
FROM   dbo.MeetingMinute m
LEFT JOIN dbo.Contact c ON c.ContactID = m.ContactID
WHERE  m.MeetingID = @prmMeetingID
ORDER BY m.SortOrder, m.MeetingMinuteID

GO
