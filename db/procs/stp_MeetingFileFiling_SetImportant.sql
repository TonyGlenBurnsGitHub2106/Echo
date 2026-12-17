SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingFileFiling_SetImportant') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingFileFiling_SetImportant
GO
CREATE PROCEDURE dbo.stp_MeetingFileFiling_SetImportant
    @prmMeetingID INT,
    @prmMeetingFileID  INT,
    @prmIsImportant      BIT,
    @prmModifiedBy       NVARCHAR(100) = NULL
AS

/*

Story 6949: flag or unflag one meeting file Important, keeping its category and document date. The file must
be on @prmMeetingID. Returns RowsAffected (0 = not that meeting's file).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_MeetingFileFiling_SetImportant 1, 1, 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFileFiling_SetImportant onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from stp_ReviewFileFiling_SetImportant onto Meeting's own tables).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

IF NOT EXISTS (SELECT 1 FROM dbo.MeetingFile WHERE MeetingFileID = @prmMeetingFileID AND MeetingID = @prmMeetingID)
BEGIN SELECT 0 AS RowsAffected RETURN END

BEGIN TRAN
    IF EXISTS (SELECT 1 FROM dbo.MeetingFileFiling WHERE MeetingFileID = @prmMeetingFileID)
        UPDATE dbo.MeetingFileFiling
        SET    IsImportant = ISNULL(@prmIsImportant, 0), ModifiedDate = GETDATE(), ModifiedBy = @prmModifiedBy
        WHERE  MeetingFileID = @prmMeetingFileID
    ELSE
        INSERT INTO dbo.MeetingFileFiling (MeetingFileID, IsImportant, ModifiedBy)
        VALUES (@prmMeetingFileID, ISNULL(@prmIsImportant, 0), @prmModifiedBy)
COMMIT

SELECT 1 AS RowsAffected

GO
