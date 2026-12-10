SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewLink_Add') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewLink_Add
GO
CREATE PROCEDURE dbo.stp_ReviewLink_Add
    @prmReviewID INT,
    @prmUrl      NVARCHAR(1000),
    @prmLinkName NVARCHAR(200),
    @prmUser     NVARCHAR(100)
AS

/*

TEST
----

    BEGIN TRAN; EXEC stp_ReviewLink_Add 1, N'https://git/pr/1412', N'The PR', N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): add a link to a review. Any address but a script one
                         (javascript:, vbscript:, data:), as Daily Work's links. The same address twice is refused.
                         Returns its id.

*/

SET NOCOUNT ON

DECLARE @url NVARCHAR(1000) = LTRIM(RTRIM(ISNULL(@prmUrl, N'')))
DECLARE @name NVARCHAR(200) = NULLIF(LTRIM(RTRIM(ISNULL(@prmLinkName, N''))), N'')
DECLARE @low NVARCHAR(1000) = LOWER(REPLACE(@url, N' ', N''))

IF NOT EXISTS (SELECT 1 FROM dbo.Review WHERE ReviewID = @prmReviewID)
BEGIN RAISERROR('That review is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF @url = N'' BEGIN RAISERROR('Give the link its address. Nothing was saved.', 16, 1) RETURN END
IF @low LIKE N'javascript:%' OR @low LIKE N'vbscript:%' OR @low LIKE N'data:%'
BEGIN RAISERROR('That kind of address cannot be a link. Nothing was saved.', 16, 1) RETURN END
IF EXISTS (SELECT 1 FROM dbo.ReviewLink WHERE ReviewID = @prmReviewID AND Url = @url)
BEGIN RAISERROR('That link is already on this review. Nothing was saved.', 16, 1) RETURN END

INSERT INTO dbo.ReviewLink (ReviewID, Url, LinkName, CreatedBy) VALUES (@prmReviewID, @url, @name, @prmUser)
SELECT CAST(SCOPE_IDENTITY() AS INT) AS ReviewLinkID

GO
