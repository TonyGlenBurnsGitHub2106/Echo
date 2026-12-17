SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingFile_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingFile_Delete
GO
CREATE PROCEDURE dbo.stp_MeetingFile_Delete
    @prmMeetingFileID INT
AS

/*

Story 6949: remove one meeting file's ROWS (the file, its filing and its earlier versions) in one transaction.
The bytes are never unlinked here: the service moves them to the trash folder beside them first.
Returns RowsAffected.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_MeetingFile_Delete 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFile_Delete onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from stp_ReviewFile_Delete onto Meeting's own tables).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @rows INT
BEGIN TRAN
    DELETE FROM dbo.MeetingFileFiling  WHERE MeetingFileID = @prmMeetingFileID
    DELETE FROM dbo.MeetingFileVersion WHERE MeetingFileID = @prmMeetingFileID
    DELETE FROM dbo.MeetingFile        WHERE MeetingFileID = @prmMeetingFileID
    SET @rows = @@ROWCOUNT
COMMIT

SELECT @rows AS RowsAffected

GO
