SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewFile_NewVersion') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewFile_NewVersion
GO
CREATE PROCEDURE dbo.stp_ReviewFile_NewVersion
    @prmReviewFileID   INT,
    @prmOriginalFileName  NVARCHAR(300),
    @prmStoredFolder      NVARCHAR(400),
    @prmStoredFileName    NVARCHAR(400),
    @prmContentType       NVARCHAR(200),
    @prmFileSizeBytes     BIGINT,
    @prmChangeNote        NVARCHAR(500),
    @prmBy                NVARCHAR(100)
AS

/*

Story 6949: a new version of a review file (the twin of stp_SolutionFile_NewVersion). The file keeps its row,
so its title and filing stay. What it had (name, folder, stored name, type, size, who uploaded it and when) goes
into a ReviewFileVersion row with the number it was, and the file takes the new bytes and the next number.
The service writes the new bytes first, beside the old ones, which are never removed. Returns CurrentVersionNumber.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_ReviewFile_NewVersion 1, N'spec-v2.pdf', N'C:\EchoFiles\DailyWork', N'1/ef56-spec-v2.pdf', N'application/pdf', 1300, N'QA numbers', 'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFile_NewVersion onto Review's own tables).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

IF NOT EXISTS (SELECT 1 FROM dbo.ReviewFile WHERE ReviewFileID = @prmReviewFileID)
BEGIN RAISERROR('That file no longer exists. Nothing was saved.', 16, 1) RETURN END
IF LTRIM(RTRIM(ISNULL(@prmStoredFileName, N''))) = N'' OR LTRIM(RTRIM(ISNULL(@prmStoredFolder, N''))) = N''
BEGIN RAISERROR('The new version has no stored file. Nothing was saved.', 16, 1) RETURN END

DECLARE @n INT
BEGIN TRY
    BEGIN TRANSACTION
    SELECT @n = CurrentVersionNumber FROM dbo.ReviewFile WITH (UPDLOCK, HOLDLOCK) WHERE ReviewFileID = @prmReviewFileID
    INSERT INTO dbo.ReviewFileVersion (ReviewFileID, VersionNumber, OriginalFileName, StoredFolder, StoredFileName, ContentType,
                                          FileSizeBytes, ChangeNote, UploadedBy, UploadedDate)
    SELECT ReviewFileID, @n, OriginalFileName, StoredFolder, StoredFileName, ContentType, FileSizeBytes,
           NULLIF(LTRIM(RTRIM(ISNULL(@prmChangeNote, N''))), N''), UploadedBy,
           ISNULL((SELECT MAX(v.CreatedDate) FROM dbo.ReviewFileVersion v WHERE v.ReviewFileID = @prmReviewFileID), CreatedDate)
    FROM   dbo.ReviewFile WHERE ReviewFileID = @prmReviewFileID
    UPDATE dbo.ReviewFile
    SET    OriginalFileName = @prmOriginalFileName, StoredFolder = @prmStoredFolder, StoredFileName = @prmStoredFileName,
           ContentType = @prmContentType, FileSizeBytes = @prmFileSizeBytes, UploadedBy = @prmBy,
           CurrentVersionNumber = @n + 1, ModifiedBy = @prmBy, ModifiedDate = GETDATE()
    WHERE  ReviewFileID = @prmReviewFileID
    COMMIT TRANSACTION
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION
    DECLARE @msg NVARCHAR(2000) = ERROR_MESSAGE()
    RAISERROR(@msg, 16, 1)
    RETURN
END CATCH

SELECT @n + 1 AS CurrentVersionNumber

GO
