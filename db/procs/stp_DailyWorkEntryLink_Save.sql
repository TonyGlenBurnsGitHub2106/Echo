SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkEntryLink_Save') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkEntryLink_Save
GO
CREATE PROCEDURE dbo.stp_DailyWorkEntryLink_Save
    @prmDailyWorkEntryID INT,
    @prmOldLinkUrl       NVARCHAR(1000),
    @prmLinkUrl          NVARCHAR(1000),
    @prmLinkName         NVARCHAR(200) = NULL,
    @prmUser             NVARCHAR(100) = NULL
AS

/*

Story 7090 (Daily Work): change ONE link on a story, from the Edit on that link's row in the Links tab. Tony: "Each
link should have editing and deleting options." A link is known by its address, which is unique on a story (the
Add proc refuses a second one). It keeps its place in the list. Returns Changed (0 = the link is no longer there).

TEST

    BEGIN TRAN; EXEC dbo.stp_DailyWorkEntryLink_Save 1, N'https://old', N'https://new', N'Spec'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
2026-12-13  Felix        New (Story 7090).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @old NVARCHAR(1000) = LTRIM(RTRIM(ISNULL(@prmOldLinkUrl, N'')))
DECLARE @url NVARCHAR(1000) = LTRIM(RTRIM(ISNULL(@prmLinkUrl, N'')))
DECLARE @name NVARCHAR(200) = NULLIF(LTRIM(RTRIM(ISNULL(@prmLinkName, N''))), N'')

IF NOT EXISTS (SELECT 1 FROM dbo.DailyWorkEntry WHERE DailyWorkEntryID = @prmDailyWorkEntryID)
BEGIN RAISERROR('That story is not in Echo. Nothing was saved.', 16, 1) RETURN END
IF @url = N''
BEGIN RAISERROR('The link needs its address. Nothing was saved.', 16, 1) RETURN END
IF @url LIKE N'javascript:%' OR @url LIKE N'vbscript:%' OR @url LIKE N'data:%'
BEGIN RAISERROR('A link cannot be a javascript:, vbscript: or data: address. Nothing was saved.', 16, 1) RETURN END
IF @url <> @old AND EXISTS (SELECT 1 FROM dbo.DailyWorkEntryLink WHERE DailyWorkEntryID = @prmDailyWorkEntryID AND LinkUrl = @url)
BEGIN RAISERROR('That link is already on the story. Nothing was saved.', 16, 1) RETURN END

BEGIN TRAN

UPDATE dbo.DailyWorkEntryLink
SET    LinkUrl = @url, LinkName = @name
WHERE  DailyWorkEntryID = @prmDailyWorkEntryID AND LinkUrl = @old

DECLARE @n INT = @@ROWCOUNT

IF @n > 0
    UPDATE dbo.DailyWorkEntry SET ModifiedBy = @prmUser, ModifiedDate = GETDATE() WHERE DailyWorkEntryID = @prmDailyWorkEntryID

COMMIT

SELECT @n AS Changed

GO
