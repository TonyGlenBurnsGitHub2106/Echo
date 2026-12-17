SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingNote_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingNote_Delete
GO
CREATE PROCEDURE dbo.stp_MeetingNote_Delete
    @prmMeetingNoteID INT
AS

/*

Delete one note of a meeting. Its links to files go with it (cascade); the files stay on the meeting. The note is
kept in MeetingNote_LOG. Returns Deleted (1, or 0 when it was gone).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_MeetingNote_Delete 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7115 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

DELETE FROM dbo.MeetingNote WHERE MeetingNoteID = @prmMeetingNoteID
SELECT @@ROWCOUNT AS Deleted

GO
