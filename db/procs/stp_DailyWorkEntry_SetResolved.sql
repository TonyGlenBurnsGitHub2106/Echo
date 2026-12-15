SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkEntry_SetResolved') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkEntry_SetResolved
GO
CREATE PROCEDURE dbo.stp_DailyWorkEntry_SetResolved
    @prmDailyWorkEntryID INT,
    @prmResolved         BIT,
    @prmResolution       NVARCHAR(400) = NULL,   -- an optional line: how it ended
    @prmUser             NVARCHAR(100) = NULL
AS

/*

Story 6936 (Daily Work): resolve a story (one tap, an optional line on how it ended) or reopen it.
Tony: "let's create a way to resolve them" and "One tap, optional line". Reopening keeps the old
line (it is history) until the story is resolved again. Returns Updated (1, or 0 when the story is gone).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkEntry_SetResolved @prmDailyWorkEntryID = 1, @prmResolved = 1, @prmResolution = N'Shipped'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6936).
2026-12-15  Felix        Leonardo Story 7101: resolving sets Closed, reopening sets Open; a deleted story is left alone.

*/

SET NOCOUNT ON

DECLARE @line NVARCHAR(400) = NULLIF(LTRIM(RTRIM(ISNULL(@prmResolution, N''))), N'')

IF ISNULL(@prmResolved, 0) = 1
    UPDATE dbo.DailyWorkEntry
    SET    ResolvedDate = GETDATE(), Resolution = @line, StatusCode = 'closed', ModifiedBy = @prmUser, ModifiedDate = GETDATE()
    WHERE  DailyWorkEntryID = @prmDailyWorkEntryID AND ResolvedDate IS NULL AND IsDeleted = 0
ELSE
    UPDATE dbo.DailyWorkEntry
    SET    ResolvedDate = NULL, StatusCode = 'open', ModifiedBy = @prmUser, ModifiedDate = GETDATE()
    WHERE  DailyWorkEntryID = @prmDailyWorkEntryID AND ResolvedDate IS NOT NULL AND IsDeleted = 0

SELECT CASE WHEN EXISTS (SELECT 1 FROM dbo.DailyWorkEntry WHERE DailyWorkEntryID = @prmDailyWorkEntryID AND IsDeleted = 0) THEN 1 ELSE 0 END AS Updated

GO
