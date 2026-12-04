SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkNote_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkNote_Delete
GO
CREATE PROCEDURE dbo.stp_DailyWorkNote_Delete
    @prmDailyWorkNoteID INT,
    @prmUser            NVARCHAR(100) = NULL
AS

/*

Story 6949 (Daily Work): delete ONE note (the page asks first). The _LOG trigger keeps a copy.
Returns the number of rows deleted (0 = not found).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkNote_Delete @prmDailyWorkNoteID = 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @entry INT = (SELECT DailyWorkEntryID FROM dbo.DailyWorkNote WHERE DailyWorkNoteID = @prmDailyWorkNoteID)

IF @entry IS NULL
BEGIN
    SELECT 0 AS Deleted
    RETURN
END

BEGIN TRAN

    DELETE FROM dbo.DailyWorkNote WHERE DailyWorkNoteID = @prmDailyWorkNoteID

    UPDATE dbo.DailyWorkEntry
    SET    ModifiedBy = @prmUser, ModifiedDate = GETDATE()
    WHERE  DailyWorkEntryID = @entry

COMMIT

SELECT 1 AS Deleted

GO
