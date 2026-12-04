SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkFileVersion_ListForEntry') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkFileVersion_ListForEntry
GO
CREATE PROCEDURE dbo.stp_DailyWorkFileVersion_ListForEntry
    @prmDailyWorkEntryID INT
AS

/*

Story 6949: every earlier version of every file on one story (its bytes go to the trash when the story is deleted).

TEST
----

    EXEC dbo.stp_DailyWorkFileVersion_ListForEntry 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).

*/

SET NOCOUNT ON

SELECT  v.DailyWorkFileVersionID, v.DailyWorkFileID, v.VersionNumber, v.OriginalFileName, v.StoredFolder, v.StoredFileName,
        v.ContentType, v.FileSizeBytes, v.ChangeNote, v.UploadedDate, v.UploadedBy AS UploadedByCode, v.UploadedBy AS UploadedByName, f.DailyWorkEntryID
FROM    dbo.DailyWorkFileVersion v
        INNER JOIN dbo.DailyWorkFile f ON f.DailyWorkFileID = v.DailyWorkFileID
WHERE   f.DailyWorkEntryID = @prmDailyWorkEntryID

GO
