SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingFileVersion_ListForMeeting') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingFileVersion_ListForMeeting
GO
CREATE PROCEDURE dbo.stp_MeetingFileVersion_ListForMeeting
    @prmMeetingID INT
AS

/*

Story 6949: every earlier version of every file on one meeting (its bytes go to the trash when the meeting is deleted).

TEST
----

    EXEC dbo.stp_MeetingFileVersion_ListForMeeting 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFileVersion_ListForEntry onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from stp_ReviewFileVersion_ListForReview onto Meeting's own tables).

*/

SET NOCOUNT ON

SELECT  v.MeetingFileVersionID, v.MeetingFileID, v.VersionNumber, v.OriginalFileName, v.StoredFolder, v.StoredFileName,
        v.ContentType, v.FileSizeBytes, v.ChangeNote, v.UploadedDate, v.UploadedBy AS UploadedByCode, v.UploadedBy AS UploadedByName, f.MeetingID
FROM    dbo.MeetingFileVersion v
        INNER JOIN dbo.MeetingFile f ON f.MeetingFileID = v.MeetingFileID
WHERE   f.MeetingID = @prmMeetingID

GO
