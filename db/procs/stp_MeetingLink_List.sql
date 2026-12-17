SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingLink_List') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingLink_List
GO
CREATE PROCEDURE dbo.stp_MeetingLink_List
    @prmMeetingID INT
AS

/*

A meeting's web links, in their order.

TEST
----

    EXEC dbo.stp_MeetingLink_List 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7115 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

SELECT MeetingLinkID, MeetingID, LinkUrl, LinkName, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate
FROM   dbo.MeetingLink
WHERE  MeetingID = @prmMeetingID
ORDER BY SortOrder, MeetingLinkID

GO
