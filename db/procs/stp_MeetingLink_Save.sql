SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingLink_Save') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingLink_Save
GO
CREATE PROCEDURE dbo.stp_MeetingLink_Save
    @prmMeetingLinkID INT,
    @prmMeetingID     INT,
    @prmLinkUrl       NVARCHAR(1000),
    @prmLinkName      NVARCHAR(200) = NULL,
    @prmUser          NVARCHAR(100) = NULL
AS

/*

Add a web link to a meeting (@prmMeetingLinkID = 0, at the end) or change one. Any address is kept as typed (a
share, a bare host ...) except javascript:, vbscript: and data:, which are refused (as on a story, Story 6954). The same
address twice on one meeting is refused. Returns MeetingLinkID.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_MeetingLink_Save 0, 1, N'https://example.test/agenda', N'Agenda', N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7115 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

DECLARE @id   INT            = ISNULL(@prmMeetingLinkID, 0)
DECLARE @url  NVARCHAR(1000) = NULLIF(LTRIM(RTRIM(ISNULL(@prmLinkUrl, N''))), N'')
DECLARE @name NVARCHAR(200)  = NULLIF(LTRIM(RTRIM(ISNULL(@prmLinkName, N''))), N'')

IF NOT EXISTS (SELECT 1 FROM dbo.Meeting WHERE MeetingID = @prmMeetingID AND IsDeleted = 0)
BEGIN RAISERROR('That meeting is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF @url IS NULL BEGIN RAISERROR('A link needs its address. Nothing was saved.', 16, 1) RETURN END
IF LOWER(REPLACE(@url, N' ', N'')) LIKE N'javascript:%' OR LOWER(REPLACE(@url, N' ', N'')) LIKE N'vbscript:%' OR LOWER(REPLACE(@url, N' ', N'')) LIKE N'data:%'
BEGIN RAISERROR('That kind of address cannot be a link. Nothing was saved.', 16, 1) RETURN END
IF @id <> 0 AND NOT EXISTS (SELECT 1 FROM dbo.MeetingLink WHERE MeetingLinkID = @id AND MeetingID = @prmMeetingID)
BEGIN RAISERROR('That link is no longer on this meeting. Nothing was saved.', 16, 1) RETURN END
IF EXISTS (SELECT 1 FROM dbo.MeetingLink WHERE MeetingID = @prmMeetingID AND MeetingLinkID <> @id AND LinkUrl = @url)
BEGIN RAISERROR('That address is already on this meeting. Nothing was saved.', 16, 1) RETURN END

SET XACT_ABORT ON
BEGIN TRAN
    IF @id <> 0
        UPDATE dbo.MeetingLink SET LinkUrl = @url, LinkName = @name, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
        WHERE  MeetingLinkID = @id
    ELSE
    BEGIN
        INSERT INTO dbo.MeetingLink (MeetingID, LinkUrl, LinkName, SortOrder, CreatedBy)
        VALUES (@prmMeetingID, @url, @name,
                ISNULL((SELECT MAX(SortOrder) FROM dbo.MeetingLink WITH (UPDLOCK, HOLDLOCK) WHERE MeetingID = @prmMeetingID), 0) + 10, @prmUser)
        SET @id = CAST(SCOPE_IDENTITY() AS INT)
    END
COMMIT

SELECT @id AS MeetingLinkID

GO
