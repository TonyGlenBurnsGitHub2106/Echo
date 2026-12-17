SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingFile_Get') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingFile_Get
GO
CREATE PROCEDURE dbo.stp_MeetingFile_Get
    @prmMeetingFileID INT
AS

/*

Story 6949: one meeting file, whole (notes too), with where its bytes are and its meeting's title.

TEST
----

    EXEC dbo.stp_MeetingFile_Get 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFile_Get onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from stp_ReviewFile_Get onto Meeting's own tables).

*/

SET NOCOUNT ON

SELECT  f.MeetingFileID, f.MeetingID, f.FileTitle, f.OriginalFileName, f.StoredFolder, f.StoredFileName, f.ContentType,
        f.FileSizeBytes, f.FileNotes, f.CurrentVersionNumber, f.UploadedBy, f.CreatedBy, f.CreatedDate, f.ModifiedBy, f.ModifiedDate,
        ISNULL(NULLIF(LTRIM(RTRIM(e.Title)), N''), N'M-' + CAST(e.MeetingID AS NVARCHAR(12))) AS EntryTitle
FROM    dbo.MeetingFile f
        INNER JOIN dbo.Meeting e ON e.MeetingID = f.MeetingID
WHERE   f.MeetingFileID = @prmMeetingFileID

GO
