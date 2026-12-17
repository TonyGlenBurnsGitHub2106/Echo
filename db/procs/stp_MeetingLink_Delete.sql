SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingLink_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingLink_Delete
GO
CREATE PROCEDURE dbo.stp_MeetingLink_Delete
    @prmMeetingLinkID INT
AS

/*

Take one web link off a meeting (kept in MeetingLink_LOG). Returns Deleted.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_MeetingLink_Delete 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7115 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

DELETE FROM dbo.MeetingLink WHERE MeetingLinkID = @prmMeetingLinkID
SELECT @@ROWCOUNT AS Deleted

GO
