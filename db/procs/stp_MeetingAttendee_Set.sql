SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingAttendee_Set') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingAttendee_Set
GO
CREATE PROCEDURE dbo.stp_MeetingAttendee_Set
    @prmMeetingID  INT,
    @prmContactIDs VARCHAR(4000) = NULL,
    @prmUser       NVARCHAR(100) = NULL
AS

/*

Set who was at a meeting: @prmContactIDs is the whole list, comma-separated (blank = nobody). Contacts not in the list
are taken off, new ones added, the rest kept. Every id must be a contact in Echo, checked before any write.
Returns AttendeeCount.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_MeetingAttendee_Set 1, '3,7', N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7115 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

IF NOT EXISTS (SELECT 1 FROM dbo.Meeting WHERE MeetingID = @prmMeetingID AND IsDeleted = 0)
BEGIN RAISERROR('That meeting is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
DECLARE @ids TABLE (ContactID INT PRIMARY KEY)
DECLARE @rest VARCHAR(4000) = ISNULL(@prmContactIDs, '') + ',', @c INT, @piece VARCHAR(20)
WHILE LEN(@rest) > 0
BEGIN
    SET @c = CHARINDEX(',', @rest)
    SET @piece = LTRIM(RTRIM(LEFT(@rest, @c - 1)))
    SET @rest = SUBSTRING(@rest, @c + 1, 4000)
    IF @piece = '' CONTINUE
    IF @piece LIKE '%[^0-9]%' OR LEN(@piece) > 9 BEGIN RAISERROR('A contact id must be a number. Nothing was saved.', 16, 1) RETURN END
    IF NOT EXISTS (SELECT 1 FROM @ids WHERE ContactID = CAST(@piece AS INT)) INSERT INTO @ids VALUES (CAST(@piece AS INT))
END
IF EXISTS (SELECT 1 FROM @ids i WHERE NOT EXISTS (SELECT 1 FROM dbo.Contact c WHERE c.ContactID = i.ContactID))
BEGIN RAISERROR('One of those contacts is no longer in Echo. Nothing was saved.', 16, 1) RETURN END

SET XACT_ABORT ON
BEGIN TRAN
    DELETE a FROM dbo.MeetingAttendee a
    WHERE  a.MeetingID = @prmMeetingID AND NOT EXISTS (SELECT 1 FROM @ids i WHERE i.ContactID = a.ContactID)
    INSERT INTO dbo.MeetingAttendee (MeetingID, ContactID, CreatedBy)
    SELECT @prmMeetingID, i.ContactID, @prmUser FROM @ids i
    WHERE  NOT EXISTS (SELECT 1 FROM dbo.MeetingAttendee a WHERE a.MeetingID = @prmMeetingID AND a.ContactID = i.ContactID)
COMMIT

SELECT COUNT(*) AS AttendeeCount FROM dbo.MeetingAttendee WHERE MeetingID = @prmMeetingID

GO
