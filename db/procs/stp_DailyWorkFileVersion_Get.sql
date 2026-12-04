SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkFileVersion_Get') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkFileVersion_Get
GO
CREATE PROCEDURE dbo.stp_DailyWorkFileVersion_Get
    @prmDailyWorkFileVersionID INT
AS

/*

Story 6949: one earlier version of a Daily Work file, for its download.

TEST
----

    EXEC dbo.stp_DailyWorkFileVersion_Get 1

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
WHERE   v.DailyWorkFileVersionID = @prmDailyWorkFileVersionID

GO
