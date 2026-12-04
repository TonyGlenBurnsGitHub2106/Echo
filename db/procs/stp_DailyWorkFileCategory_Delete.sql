SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkFileCategory_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkFileCategory_Delete
GO
CREATE PROCEDURE dbo.stp_DailyWorkFileCategory_Delete
    @prmDailyWorkFileCategoryID INT
AS

/*

Story 6949: delete one Daily Work file category. Every file filed under it goes back to Staging; no file is lost.
Returns FilesReturned.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkFileCategory_Delete 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @returned INT = 0
BEGIN TRAN
    UPDATE dbo.DailyWorkFileFiling
    SET    DailyWorkFileCategoryID = NULL, FiledDate = NULL, ModifiedDate = GETDATE()
    WHERE  DailyWorkFileCategoryID = @prmDailyWorkFileCategoryID
    SET @returned = @@ROWCOUNT
    DELETE FROM dbo.DailyWorkFileCategory WHERE DailyWorkFileCategoryID = @prmDailyWorkFileCategoryID
COMMIT

SELECT @returned AS FilesReturned

GO
