SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkEntryLink_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkEntryLink_Delete
GO
CREATE PROCEDURE dbo.stp_DailyWorkEntryLink_Delete
    @prmDailyWorkEntryID INT,
    @prmLinkUrl          NVARCHAR(1000),
    @prmUser             NVARCHAR(100) = NULL
AS

/*

Story 7090 (Daily Work): take ONE link off a story, from the Delete on that link's row in the Links tab (the page
asks first). A link is known by its address, unique on a story. The delete trigger keeps it in
DailyWorkEntryLink_LOG. Returns Deleted (0 = it was already gone).

TEST

    BEGIN TRAN; EXEC dbo.stp_DailyWorkEntryLink_Delete 1, N'https://old'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
2026-12-13  Felix        New (Story 7090).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @url NVARCHAR(1000) = LTRIM(RTRIM(ISNULL(@prmLinkUrl, N'')))

BEGIN TRAN

DELETE FROM dbo.DailyWorkEntryLink WHERE DailyWorkEntryID = @prmDailyWorkEntryID AND LinkUrl = @url

DECLARE @n INT = @@ROWCOUNT

IF @n > 0
    UPDATE dbo.DailyWorkEntry SET ModifiedBy = @prmUser, ModifiedDate = GETDATE() WHERE DailyWorkEntryID = @prmDailyWorkEntryID

COMMIT

SELECT @n AS Deleted

GO
