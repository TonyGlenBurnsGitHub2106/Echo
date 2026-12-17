SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingNoteFile_ListForMeeting') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingNoteFile_ListForMeeting
GO
CREATE PROCEDURE dbo.stp_MeetingNoteFile_ListForMeeting
    @prmMeetingID INT
AS
/*
Story 7002: every note-to-file link on one meeting, with what a note needs to show the file (title, original name,
size) and what the Files tab needs to say which notes a file goes with (the note's label or first line, its day).

TEST
----
    EXEC dbo.stp_MeetingNoteFile_ListForMeeting 1

VERSION HISTORY
Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-07  Felix        New (Story 7002, Echo Story 5653).
2026-12-17  Felix        Leonardo Story 7115: copied from stp_DailyWorkNoteFile_ListForEntry onto Meeting's tables.
*/
SET NOCOUNT ON
SELECT nf.MeetingNoteID AS NoteID, nf.MeetingFileID AS FileID,
       f.FileTitle, f.OriginalFileName, f.FileSizeBytes,
       n.NoteDate, n.NoteLabel, LEFT(n.NoteText, 200) AS NoteStart,
       nf.CreatedDate
FROM   dbo.MeetingNoteFile nf
JOIN   dbo.MeetingNote n ON n.MeetingNoteID = nf.MeetingNoteID
JOIN   dbo.MeetingFile f ON f.MeetingFileID = nf.MeetingFileID
WHERE  n.MeetingID = @prmMeetingID
ORDER BY nf.MeetingNoteID, f.FileTitle
GO
