SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingFileFiling_FileMany') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingFileFiling_FileMany
GO
CREATE PROCEDURE dbo.stp_MeetingFileFiling_FileMany
    @prmMeetingID        INT,
    @prmMeetingFileIDs        VARCHAR(MAX),          -- comma-separated MeetingFileIDs
    @prmMeetingFileCategoryID INT           = NULL,  -- NULL or 0 = back to Staging
    @prmModifiedBy              NVARCHAR(100) = NULL
AS

/*

Story 6949: file several of a meeting's files under one category at once (Select -> File to, and File all on the
Staging band), or send them back to Staging. Only files on @prmMeetingID are touched. One transaction.
Returns Filed = how many files were filed.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_MeetingFileFiling_FileMany 1, '1,2', 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFileFiling_FileMany onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from stp_ReviewFileFiling_FileMany onto Meeting's own tables).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @cat INT = NULLIF(ISNULL(@prmMeetingFileCategoryID, 0), 0)
IF @cat IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.MeetingFileCategory WHERE MeetingFileCategoryID = @cat)
BEGIN RAISERROR('That category does not exist. Nothing was saved.', 16, 1) RETURN END

DECLARE @ids TABLE (FileID INT PRIMARY KEY)
INSERT INTO @ids (FileID)
SELECT DISTINCT f.MeetingFileID
FROM   dbo.Split(@prmMeetingFileIDs, ',') s
       INNER JOIN dbo.MeetingFile f ON CAST(f.MeetingFileID AS VARCHAR(12)) = LTRIM(RTRIM(s.items))
WHERE  f.MeetingID = @prmMeetingID

BEGIN TRAN
    UPDATE fl
    SET    FiledDate = CASE WHEN @cat IS NULL THEN NULL
                            WHEN ISNULL(fl.MeetingFileCategoryID, 0) <> @cat THEN GETDATE()
                            ELSE fl.FiledDate END,
           MeetingFileCategoryID = @cat,
           ModifiedDate = GETDATE(),
           ModifiedBy   = @prmModifiedBy
    FROM   dbo.MeetingFileFiling fl
           INNER JOIN @ids i ON i.FileID = fl.MeetingFileID
    INSERT INTO dbo.MeetingFileFiling (MeetingFileID, MeetingFileCategoryID, FiledDate, ModifiedBy)
    SELECT i.FileID, @cat, CASE WHEN @cat IS NULL THEN NULL ELSE GETDATE() END, @prmModifiedBy
    FROM   @ids i
    WHERE  NOT EXISTS (SELECT 1 FROM dbo.MeetingFileFiling fl WHERE fl.MeetingFileID = i.FileID)
COMMIT

SELECT COUNT(*) AS Filed FROM @ids

GO
