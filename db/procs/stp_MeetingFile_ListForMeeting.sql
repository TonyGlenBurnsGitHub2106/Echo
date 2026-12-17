SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingFile_ListForMeeting') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingFile_ListForMeeting
GO
CREATE PROCEDURE dbo.stp_MeetingFile_ListForMeeting
    @prmMeetingID INT
AS

/*

Story 6949: every file of one meeting, newest first, whole (the print of the Files tab, and the bytes to
move to the trash when the meeting is deleted).

TEST
----

    EXEC dbo.stp_MeetingFile_ListForMeeting 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFile_ListForEntry onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from stp_ReviewFile_ListForReview onto Meeting's own tables).

*/

SET NOCOUNT ON

SELECT  f.MeetingFileID, f.MeetingID, f.FileTitle, f.OriginalFileName, f.StoredFolder, f.StoredFileName, f.ContentType,
        f.FileSizeBytes, f.FileNotes, f.CurrentVersionNumber, f.UploadedBy, f.CreatedBy, f.CreatedDate, f.ModifiedBy, f.ModifiedDate,
        ISNULL(NULLIF(LTRIM(RTRIM(e.Title)), N''), N'M-' + CAST(e.MeetingID AS NVARCHAR(12))) AS EntryTitle,
        fl.MeetingFileCategoryID AS FileCategoryID, c.CategoryName, fl.DocumentDate, ISNULL(fl.IsImportant, CAST(0 AS BIT)) AS IsImportant
FROM    dbo.MeetingFile f
        INNER JOIN dbo.Meeting e        ON e.MeetingID = f.MeetingID
        LEFT JOIN dbo.MeetingFileFiling fl   ON fl.MeetingFileID = f.MeetingFileID
        LEFT JOIN dbo.MeetingFileCategory c  ON c.MeetingFileCategoryID = fl.MeetingFileCategoryID
WHERE   f.MeetingID = @prmMeetingID
ORDER BY f.CreatedDate DESC, f.MeetingFileID DESC

GO
