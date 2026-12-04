SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkFile_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkFile_Delete
GO
CREATE PROCEDURE dbo.stp_DailyWorkFile_Delete
    @prmDailyWorkFileID INT
AS

/*

Story 6949: remove one Daily Work file's ROWS (the file, its filing and its earlier versions) in one transaction.
The bytes are never unlinked here: the service moves them to the trash folder beside them first.
Returns RowsAffected.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkFile_Delete 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @rows INT
BEGIN TRAN
    DELETE FROM dbo.DailyWorkFileFiling  WHERE DailyWorkFileID = @prmDailyWorkFileID
    DELETE FROM dbo.DailyWorkFileVersion WHERE DailyWorkFileID = @prmDailyWorkFileID
    DELETE FROM dbo.DailyWorkFile        WHERE DailyWorkFileID = @prmDailyWorkFileID
    SET @rows = @@ROWCOUNT
COMMIT

SELECT @rows AS RowsAffected

GO
