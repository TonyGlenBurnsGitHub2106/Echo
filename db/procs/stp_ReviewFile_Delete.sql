SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewFile_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewFile_Delete
GO
CREATE PROCEDURE dbo.stp_ReviewFile_Delete
    @prmReviewFileID INT
AS

/*

Story 6949: remove one review file's ROWS (the file, its filing and its earlier versions) in one transaction.
The bytes are never unlinked here: the service moves them to the trash folder beside them first.
Returns RowsAffected.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_ReviewFile_Delete 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFile_Delete onto Review's own tables).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @rows INT
BEGIN TRAN
    DELETE FROM dbo.ReviewFileFiling  WHERE ReviewFileID = @prmReviewFileID
    DELETE FROM dbo.ReviewFileVersion WHERE ReviewFileID = @prmReviewFileID
    DELETE FROM dbo.ReviewFile        WHERE ReviewFileID = @prmReviewFileID
    SET @rows = @@ROWCOUNT
COMMIT

SELECT @rows AS RowsAffected

GO
