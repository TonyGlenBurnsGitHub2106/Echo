SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingNote_List') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingNote_List
GO
CREATE PROCEDURE dbo.stp_MeetingNote_List
    @prmMeetingID INT
AS

/*

A meeting's dated notes, oldest first (as a story's notes read).

TEST
----

    EXEC dbo.stp_MeetingNote_List 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7115 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

SELECT MeetingNoteID, MeetingID, NoteDate, NoteLabel, NoteText, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate
FROM   dbo.MeetingNote
WHERE  MeetingID = @prmMeetingID
ORDER BY NoteDate, MeetingNoteID

GO
