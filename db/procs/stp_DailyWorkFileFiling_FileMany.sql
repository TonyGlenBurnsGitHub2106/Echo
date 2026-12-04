SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkFileFiling_FileMany') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkFileFiling_FileMany
GO
CREATE PROCEDURE dbo.stp_DailyWorkFileFiling_FileMany
    @prmDailyWorkEntryID        INT,
    @prmDailyWorkFileIDs        VARCHAR(MAX),          -- comma-separated DailyWorkFileIDs
    @prmDailyWorkFileCategoryID INT           = NULL,  -- NULL or 0 = back to Staging
    @prmModifiedBy              NVARCHAR(100) = NULL
AS

/*

Story 6949: file several of a story's files under one category at once (Select -> File to, and File all on the
Staging band), or send them back to Staging. Only files on @prmDailyWorkEntryID are touched. One transaction.
Returns Filed = how many files were filed.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkFileFiling_FileMany 1, '1,2', 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @cat INT = NULLIF(ISNULL(@prmDailyWorkFileCategoryID, 0), 0)
IF @cat IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.DailyWorkFileCategory WHERE DailyWorkFileCategoryID = @cat)
BEGIN RAISERROR('That category does not exist. Nothing was saved.', 16, 1) RETURN END

DECLARE @ids TABLE (FileID INT PRIMARY KEY)
INSERT INTO @ids (FileID)
SELECT DISTINCT f.DailyWorkFileID
FROM   dbo.Split(@prmDailyWorkFileIDs, ',') s
       INNER JOIN dbo.DailyWorkFile f ON CAST(f.DailyWorkFileID AS VARCHAR(12)) = LTRIM(RTRIM(s.items))
WHERE  f.DailyWorkEntryID = @prmDailyWorkEntryID

BEGIN TRAN
    UPDATE fl
    SET    FiledDate = CASE WHEN @cat IS NULL THEN NULL
                            WHEN ISNULL(fl.DailyWorkFileCategoryID, 0) <> @cat THEN GETDATE()
                            ELSE fl.FiledDate END,
           DailyWorkFileCategoryID = @cat,
           ModifiedDate = GETDATE(),
           ModifiedBy   = @prmModifiedBy
    FROM   dbo.DailyWorkFileFiling fl
           INNER JOIN @ids i ON i.FileID = fl.DailyWorkFileID
    INSERT INTO dbo.DailyWorkFileFiling (DailyWorkFileID, DailyWorkFileCategoryID, FiledDate, ModifiedBy)
    SELECT i.FileID, @cat, CASE WHEN @cat IS NULL THEN NULL ELSE GETDATE() END, @prmModifiedBy
    FROM   @ids i
    WHERE  NOT EXISTS (SELECT 1 FROM dbo.DailyWorkFileFiling fl WHERE fl.DailyWorkFileID = i.FileID)
COMMIT

SELECT COUNT(*) AS Filed FROM @ids

GO
