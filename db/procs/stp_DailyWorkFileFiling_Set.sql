SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkFileFiling_Set') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkFileFiling_Set
GO
CREATE PROCEDURE dbo.stp_DailyWorkFileFiling_Set
    @prmDailyWorkEntryID     INT,
    @prmDailyWorkFileID      INT,
    @prmDailyWorkFileCategoryID INT       = NULL,   -- NULL or 0 = Staging
    @prmDocumentDate         DATE          = NULL,
    @prmIsImportant          BIT           = 0,
    @prmModifiedBy           NVARCHAR(100) = NULL
AS

/*

Story 6949: set everything the story's Files tab organizes about one file -- its category (NULL / 0 = Staging),
its document date and Important. The file must belong to @prmDailyWorkEntryID. One row per file (unique index),
so a repeat updates, never doubles. Returns the filing row, or no row when the file is not on that story.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkFileFiling_Set 1, 1, 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @cat INT = NULLIF(ISNULL(@prmDailyWorkFileCategoryID, 0), 0)

IF NOT EXISTS (SELECT 1 FROM dbo.DailyWorkFile WHERE DailyWorkFileID = @prmDailyWorkFileID AND DailyWorkEntryID = @prmDailyWorkEntryID)
BEGIN
    SELECT TOP 0 DailyWorkFileID, DailyWorkFileCategoryID AS FileCategoryID, DocumentDate, IsImportant, FiledDate FROM dbo.DailyWorkFileFiling
    RETURN
END
IF @cat IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.DailyWorkFileCategory WHERE DailyWorkFileCategoryID = @cat)
BEGIN RAISERROR('That category does not exist. Nothing was saved.', 16, 1) RETURN END

BEGIN TRAN
    IF EXISTS (SELECT 1 FROM dbo.DailyWorkFileFiling WHERE DailyWorkFileID = @prmDailyWorkFileID)
        UPDATE dbo.DailyWorkFileFiling
        SET    FiledDate = CASE WHEN @cat IS NULL THEN NULL
                                WHEN ISNULL(DailyWorkFileCategoryID, 0) <> @cat THEN GETDATE()
                                ELSE FiledDate END,
               DailyWorkFileCategoryID = @cat,
               DocumentDate = @prmDocumentDate,
               IsImportant  = ISNULL(@prmIsImportant, 0),
               ModifiedDate = GETDATE(),
               ModifiedBy   = @prmModifiedBy
        WHERE  DailyWorkFileID = @prmDailyWorkFileID
    ELSE
        INSERT INTO dbo.DailyWorkFileFiling (DailyWorkFileID, DailyWorkFileCategoryID, DocumentDate, IsImportant, FiledDate, ModifiedBy)
        VALUES (@prmDailyWorkFileID, @cat, @prmDocumentDate, ISNULL(@prmIsImportant, 0),
                CASE WHEN @cat IS NULL THEN NULL ELSE GETDATE() END, @prmModifiedBy)
COMMIT

SELECT DailyWorkFileID, DailyWorkFileCategoryID AS FileCategoryID, DocumentDate, IsImportant, FiledDate
FROM   dbo.DailyWorkFileFiling
WHERE  DailyWorkFileID = @prmDailyWorkFileID

GO
