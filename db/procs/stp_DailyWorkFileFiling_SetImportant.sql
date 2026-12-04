SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkFileFiling_SetImportant') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkFileFiling_SetImportant
GO
CREATE PROCEDURE dbo.stp_DailyWorkFileFiling_SetImportant
    @prmDailyWorkEntryID INT,
    @prmDailyWorkFileID  INT,
    @prmIsImportant      BIT,
    @prmModifiedBy       NVARCHAR(100) = NULL
AS

/*

Story 6949: flag or unflag one Daily Work file Important, keeping its category and document date. The file must
be on @prmDailyWorkEntryID. Returns RowsAffected (0 = not that story's file).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkFileFiling_SetImportant 1, 1, 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

IF NOT EXISTS (SELECT 1 FROM dbo.DailyWorkFile WHERE DailyWorkFileID = @prmDailyWorkFileID AND DailyWorkEntryID = @prmDailyWorkEntryID)
BEGIN SELECT 0 AS RowsAffected RETURN END

BEGIN TRAN
    IF EXISTS (SELECT 1 FROM dbo.DailyWorkFileFiling WHERE DailyWorkFileID = @prmDailyWorkFileID)
        UPDATE dbo.DailyWorkFileFiling
        SET    IsImportant = ISNULL(@prmIsImportant, 0), ModifiedDate = GETDATE(), ModifiedBy = @prmModifiedBy
        WHERE  DailyWorkFileID = @prmDailyWorkFileID
    ELSE
        INSERT INTO dbo.DailyWorkFileFiling (DailyWorkFileID, IsImportant, ModifiedBy)
        VALUES (@prmDailyWorkFileID, ISNULL(@prmIsImportant, 0), @prmModifiedBy)
COMMIT

SELECT 1 AS RowsAffected

GO
