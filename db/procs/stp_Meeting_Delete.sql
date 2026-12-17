SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_Meeting_Delete') IS NOT NULL DROP PROCEDURE dbo.stp_Meeting_Delete
GO
CREATE PROCEDURE dbo.stp_Meeting_Delete
    @prmMeetingID INT,
    @prmUser      NVARCHAR(100) = NULL
AS

/*

Delete a meeting, softly (as a story since Leonardo Story 7101): it is marked IsDeleted with when and by whom and
stays, so Restore brings it back (stp_Meeting_Restore). Returns Deleted (1, or 0 when already deleted or gone).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_Meeting_Delete 1, N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7114 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

UPDATE dbo.Meeting
SET    IsDeleted = 1, DeletedOn = GETDATE(), DeletedBy = @prmUser, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
WHERE  MeetingID = @prmMeetingID AND IsDeleted = 0

SELECT @@ROWCOUNT AS Deleted

GO
