SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingType_Save') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingType_Save
GO
CREATE PROCEDURE dbo.stp_MeetingType_Save
    @prmTypeName NVARCHAR(100),
    @prmUser     NVARCHAR(100) = NULL
AS

/*

Find or make a kind of meeting by name (the Type dropdown's + Add). A name already there (any case) is reused, and
offered again if it had been put away. Returns MeetingTypeID, TypeName.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_MeetingType_Save N'Stand-up', N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7114 (Echo, Story 5653): new.

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @name NVARCHAR(100) = LTRIM(RTRIM(ISNULL(@prmTypeName, N'')))
IF @name = N''
BEGIN
    RAISERROR('A kind of meeting needs a name. Nothing was saved.', 16, 1)
    RETURN
END

DECLARE @id INT
SELECT @id = MeetingTypeID FROM dbo.MeetingType WHERE LOWER(TypeName) = LOWER(@name)

BEGIN TRAN
    IF @id IS NULL
    BEGIN
        INSERT INTO dbo.MeetingType (TypeName, CreatedBy) VALUES (@name, @prmUser)
        SET @id = CAST(SCOPE_IDENTITY() AS INT)
    END
    ELSE
        UPDATE dbo.MeetingType SET IsActive = 1, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
        WHERE MeetingTypeID = @id AND IsActive = 0
COMMIT

SELECT MeetingTypeID, TypeName FROM dbo.MeetingType WHERE MeetingTypeID = @id

GO
