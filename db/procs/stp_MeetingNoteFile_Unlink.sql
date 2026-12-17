SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingNoteFile_Unlink') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingNoteFile_Unlink
GO
CREATE PROCEDURE dbo.stp_MeetingNoteFile_Unlink
    @prmMeetingNoteID INT,
    @prmMeetingFileID INT
AS
/*
Story 7002: take a file off a note. The file stays on the meeting, with its category, untouched. Returns Removed
(1 = a link was taken off, 0 = there was none).

TEST
----
    BEGIN TRAN; EXEC dbo.stp_MeetingNoteFile_Unlink 1, 1; ROLLBACK

VERSION HISTORY
Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-07  Felix        New (Story 7002, Echo Story 5653).
2026-12-17  Felix        Leonardo Story 7115: copied from stp_DailyWorkNoteFile_Unlink onto Meeting's tables.
*/
SET NOCOUNT ON
SET XACT_ABORT ON
DECLARE @n INT
DELETE FROM dbo.MeetingNoteFile WHERE MeetingNoteID = @prmMeetingNoteID AND MeetingFileID = @prmMeetingFileID
SET @n = @@ROWCOUNT
SELECT CASE WHEN @n > 0 THEN 1 ELSE 0 END AS Removed
GO
