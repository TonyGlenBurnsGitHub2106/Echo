SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_Meeting_FromStoryFiles') IS NOT NULL DROP PROCEDURE dbo.stp_Meeting_FromStoryFiles
GO
CREATE PROCEDURE dbo.stp_Meeting_FromStoryFiles
    @prmDailyWorkEntryID INT
AS

/*

After stp_Meeting_FromStory made a story into meetings: each of the story's files, where its bytes are, and which meeting
it goes to, so the program can copy the bytes onto that meeting (Tony, Story 7115: "Meetings need files attached. Almost
all of them will have one."). A file goes to:
  1. the meeting holding a note the file was linked to on the story (and it is linked to those meeting notes again:
     MeetingNoteIDs, comma-separated), else
  2. the meeting on the day the file was added to the story, else
  3. the last meeting the story made.
Only meetings made from this story and not deleted are used. No rows when it made none.

TEST
----

    EXEC dbo.stp_Meeting_FromStoryFiles 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7115 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

DECLARE @lastMeeting INT = (SELECT MAX(MeetingID) FROM dbo.Meeting WHERE FromEntryID = @prmDailyWorkEntryID AND IsDeleted = 0)
IF @lastMeeting IS NULL RETURN

SELECT f.DailyWorkFileID, f.FileTitle, f.OriginalFileName, f.StoredFolder, f.StoredFileName, f.ContentType, f.FileSizeBytes,
       f.FileNotes, f.UploadedBy,
       COALESCE(byNote.MeetingID,
                (SELECT MIN(m.MeetingID) FROM dbo.Meeting m
                 WHERE m.FromEntryID = @prmDailyWorkEntryID AND m.IsDeleted = 0 AND m.MeetingDate = CAST(f.CreatedDate AS DATE)),
                @lastMeeting) AS MeetingID,
       STUFF((SELECT ',' + CAST(mn.MeetingNoteID AS VARCHAR(12))
              FROM dbo.DailyWorkNoteFile nf
              JOIN dbo.MeetingNote mn ON mn.FromDailyWorkNoteID = nf.DailyWorkNoteID
              JOIN dbo.Meeting m ON m.MeetingID = mn.MeetingID AND m.FromEntryID = @prmDailyWorkEntryID AND m.IsDeleted = 0
              WHERE nf.DailyWorkFileID = f.DailyWorkFileID
                AND mn.MeetingID = COALESCE(byNote.MeetingID, -1)
              FOR XML PATH('')), 1, 1, '') AS MeetingNoteIDs
FROM   dbo.DailyWorkFile f
OUTER APPLY (SELECT MIN(mn.MeetingID) AS MeetingID
             FROM dbo.DailyWorkNoteFile nf
             JOIN dbo.MeetingNote mn ON mn.FromDailyWorkNoteID = nf.DailyWorkNoteID
             JOIN dbo.Meeting m ON m.MeetingID = mn.MeetingID AND m.FromEntryID = @prmDailyWorkEntryID AND m.IsDeleted = 0
             WHERE nf.DailyWorkFileID = f.DailyWorkFileID) byNote
WHERE  f.DailyWorkEntryID = @prmDailyWorkEntryID
ORDER BY f.DailyWorkFileID

GO
