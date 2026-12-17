SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingFileVersion_ListForFile') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingFileVersion_ListForFile
GO
CREATE PROCEDURE dbo.stp_MeetingFileVersion_ListForFile
    @prmMeetingFileID INT
AS

/*

Story 6949: the earlier versions of a meeting file, newest first (the current one is the file itself).

TEST
----

    EXEC dbo.stp_MeetingFileVersion_ListForFile 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFileVersion_ListForFile onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from stp_ReviewFileVersion_ListForFile onto Meeting's own tables).

*/

SET NOCOUNT ON

SELECT  v.MeetingFileVersionID, v.MeetingFileID, v.VersionNumber, v.OriginalFileName, v.StoredFolder, v.StoredFileName,
        v.ContentType, v.FileSizeBytes, v.ChangeNote, v.UploadedDate, v.UploadedBy AS UploadedByCode, v.UploadedBy AS UploadedByName
FROM    dbo.MeetingFileVersion v
WHERE   v.MeetingFileID = @prmMeetingFileID
ORDER BY v.VersionNumber DESC

GO
