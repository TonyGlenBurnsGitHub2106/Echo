SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_Meeting_Restore') IS NOT NULL DROP PROCEDURE dbo.stp_Meeting_Restore
GO
CREATE PROCEDURE dbo.stp_Meeting_Restore
    @prmMeetingID INT,
    @prmUser      NVARCHAR(100) = NULL
AS

/*

Bring a deleted meeting back. Refused when a live meeting now has the same title, day and time (no double posting).
Returns Restored (1, or 0 when it was not deleted or is gone).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_Meeting_Restore 1, N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7114 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

IF EXISTS (SELECT 1 FROM dbo.Meeting d
           JOIN dbo.Meeting m ON m.IsDeleted = 0 AND m.MeetingID <> d.MeetingID AND LOWER(m.Title) = LOWER(d.Title)
                             AND m.MeetingDate = d.MeetingDate AND ISNULL(m.StartTime, '') = ISNULL(d.StartTime, '')
           WHERE d.MeetingID = @prmMeetingID AND d.IsDeleted = 1)
BEGIN
    RAISERROR('A meeting with the same title, day and time is already in the list. Nothing was restored.', 16, 1)
    RETURN
END

UPDATE dbo.Meeting
SET    IsDeleted = 0, DeletedOn = NULL, DeletedBy = NULL, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
WHERE  MeetingID = @prmMeetingID AND IsDeleted = 1

SELECT @@ROWCOUNT AS Restored

GO
