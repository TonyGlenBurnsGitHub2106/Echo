SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkEntryLink_Add') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkEntryLink_Add
GO
CREATE PROCEDURE dbo.stp_DailyWorkEntryLink_Add
    @prmDailyWorkEntryID INT,
    @prmLinkUrl          NVARCHAR(1000),
    @prmLinkName         NVARCHAR(200) = NULL,
    @prmUser             NVARCHAR(100) = NULL
AS

/*

Story 6954 (Daily Work): add ONE link to a story, last in its list, from the Links tab's + Add link. Tony: "From
links tab, I would like an add button that just lets me add the link name and URL." Any address is taken (no
http:// rule: "It should not validate what the link starts with"). Returns DailyWorkEntryLinkID.

TEST

    BEGIN TRAN; EXEC dbo.stp_DailyWorkEntryLink_Add 1, N'\\server\share\spec.docx', N'Spec'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
2026-12-05  Felix        New (Story 6954).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @url NVARCHAR(1000) = LTRIM(RTRIM(ISNULL(@prmLinkUrl, N'')))
DECLARE @name NVARCHAR(200) = NULLIF(LTRIM(RTRIM(ISNULL(@prmLinkName, N''))), N'')

IF NOT EXISTS (SELECT 1 FROM dbo.DailyWorkEntry WHERE DailyWorkEntryID = @prmDailyWorkEntryID)
BEGIN RAISERROR('That story is not in Echo. Nothing was saved.', 16, 1) RETURN END
IF @url = N''
BEGIN RAISERROR('The link needs its address. Nothing was saved.', 16, 1) RETURN END
IF @url LIKE N'javascript:%' OR @url LIKE N'vbscript:%' OR @url LIKE N'data:%'
BEGIN RAISERROR('A link cannot be a javascript:, vbscript: or data: address. Nothing was saved.', 16, 1) RETURN END
IF EXISTS (SELECT 1 FROM dbo.DailyWorkEntryLink WHERE DailyWorkEntryID = @prmDailyWorkEntryID AND LinkUrl = @url)
BEGIN RAISERROR('That link is already on the story. Nothing was saved.', 16, 1) RETURN END
IF (SELECT COUNT(*) FROM dbo.DailyWorkEntryLink WHERE DailyWorkEntryID = @prmDailyWorkEntryID) >= 50
BEGIN RAISERROR('A story can hold up to 50 links. Nothing was saved.', 16, 1) RETURN END

BEGIN TRAN

INSERT INTO dbo.DailyWorkEntryLink (DailyWorkEntryID, LinkUrl, LinkName, SortOrder)
SELECT @prmDailyWorkEntryID, @url, @name, ISNULL(MAX(SortOrder), 0) + 1
FROM   dbo.DailyWorkEntryLink WHERE DailyWorkEntryID = @prmDailyWorkEntryID

DECLARE @id INT = SCOPE_IDENTITY()

UPDATE dbo.DailyWorkEntry SET ModifiedBy = @prmUser, ModifiedDate = GETDATE() WHERE DailyWorkEntryID = @prmDailyWorkEntryID

COMMIT

SELECT @id AS DailyWorkEntryLinkID

GO
