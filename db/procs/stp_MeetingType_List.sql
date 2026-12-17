SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingType_List') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingType_List
GO
CREATE PROCEDURE dbo.stp_MeetingType_List
AS

/*

The kinds of meeting offered in the Meetings tab's Type dropdown, by name.

TEST
----

    EXEC dbo.stp_MeetingType_List

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7114 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

SELECT MeetingTypeID, TypeName
FROM   dbo.MeetingType
WHERE  IsActive = 1
ORDER BY TypeName

GO
