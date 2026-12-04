SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkFileVersion_ListForFile') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkFileVersion_ListForFile
GO
CREATE PROCEDURE dbo.stp_DailyWorkFileVersion_ListForFile
    @prmDailyWorkFileID INT
AS

/*

Story 6949: the earlier versions of a Daily Work file, newest first (the current one is the file itself).

TEST
----

    EXEC dbo.stp_DailyWorkFileVersion_ListForFile 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).

*/

SET NOCOUNT ON

SELECT  v.DailyWorkFileVersionID, v.DailyWorkFileID, v.VersionNumber, v.OriginalFileName, v.StoredFolder, v.StoredFileName,
        v.ContentType, v.FileSizeBytes, v.ChangeNote, v.UploadedDate, v.UploadedBy AS UploadedByCode, v.UploadedBy AS UploadedByName
FROM    dbo.DailyWorkFileVersion v
WHERE   v.DailyWorkFileID = @prmDailyWorkFileID
ORDER BY v.VersionNumber DESC

GO
