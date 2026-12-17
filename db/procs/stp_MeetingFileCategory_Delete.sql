SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingFileCategory_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingFileCategory_Delete
GO
CREATE PROCEDURE dbo.stp_MeetingFileCategory_Delete
    @prmMeetingFileCategoryID INT
AS

/*

Story 6949: delete one meeting file category. Every file filed under it goes back to Staging; no file is lost.
Returns FilesReturned.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_MeetingFileCategory_Delete 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFileCategory_Delete onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from stp_ReviewFileCategory_Delete onto Meeting's own tables).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @returned INT = 0
BEGIN TRAN
    UPDATE dbo.MeetingFileFiling
    SET    MeetingFileCategoryID = NULL, FiledDate = NULL, ModifiedDate = GETDATE()
    WHERE  MeetingFileCategoryID = @prmMeetingFileCategoryID
    SET @returned = @@ROWCOUNT
    DELETE FROM dbo.MeetingFileCategory WHERE MeetingFileCategoryID = @prmMeetingFileCategoryID
COMMIT

SELECT @returned AS FilesReturned

GO
