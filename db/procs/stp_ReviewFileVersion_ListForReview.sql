SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewFileVersion_ListForReview') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewFileVersion_ListForReview
GO
CREATE PROCEDURE dbo.stp_ReviewFileVersion_ListForReview
    @prmReviewID INT
AS

/*

Story 6949: every earlier version of every file on one review (its bytes go to the trash when the review is deleted).

TEST
----

    EXEC dbo.stp_ReviewFileVersion_ListForReview 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFileVersion_ListForEntry onto Review's own tables).

*/

SET NOCOUNT ON

SELECT  v.ReviewFileVersionID, v.ReviewFileID, v.VersionNumber, v.OriginalFileName, v.StoredFolder, v.StoredFileName,
        v.ContentType, v.FileSizeBytes, v.ChangeNote, v.UploadedDate, v.UploadedBy AS UploadedByCode, v.UploadedBy AS UploadedByName, f.ReviewID
FROM    dbo.ReviewFileVersion v
        INNER JOIN dbo.ReviewFile f ON f.ReviewFileID = v.ReviewFileID
WHERE   f.ReviewID = @prmReviewID

GO
