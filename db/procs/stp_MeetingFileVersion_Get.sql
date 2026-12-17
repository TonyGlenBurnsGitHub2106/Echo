SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingFileVersion_Get') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingFileVersion_Get
GO
CREATE PROCEDURE dbo.stp_MeetingFileVersion_Get
    @prmMeetingFileVersionID INT
AS

/*

Story 6949: one earlier version of a meeting file, for its download.

TEST
----

    EXEC dbo.stp_MeetingFileVersion_Get 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFileVersion_Get onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from stp_ReviewFileVersion_Get onto Meeting's own tables).

*/

SET NOCOUNT ON

SELECT  v.MeetingFileVersionID, v.MeetingFileID, v.VersionNumber, v.OriginalFileName, v.StoredFolder, v.StoredFileName,
        v.ContentType, v.FileSizeBytes, v.ChangeNote, v.UploadedDate, v.UploadedBy AS UploadedByCode, v.UploadedBy AS UploadedByName, f.MeetingID
FROM    dbo.MeetingFileVersion v
        INNER JOIN dbo.MeetingFile f ON f.MeetingFileID = v.MeetingFileID
WHERE   v.MeetingFileVersionID = @prmMeetingFileVersionID

GO
