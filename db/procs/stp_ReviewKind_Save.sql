SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewKind_Save') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewKind_Save
GO
CREATE PROCEDURE dbo.stp_ReviewKind_Save
    @prmReviewKindID INT,
    @prmKindName     NVARCHAR(100),
    @prmRoundTemplate NVARCHAR(MAX),
    @prmIsActive     BIT,
    @prmUser         NVARCHAR(100)
AS

/*

TEST
----

    BEGIN TRAN; EXEC stp_ReviewKind_Save 0, N'Runbook', N'## Steps', 1, N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): add a kind of review (0 = new, its code made from the name)
                         or change one's name, round template and whether it is offered. Names are unique (any case).
                         Returns its id.

*/

SET NOCOUNT ON

DECLARE @id   INT           = ISNULL(@prmReviewKindID, 0)
DECLARE @name NVARCHAR(100) = LTRIM(RTRIM(ISNULL(@prmKindName, N'')))
DECLARE @tpl  NVARCHAR(MAX) = NULLIF(LTRIM(RTRIM(ISNULL(@prmRoundTemplate, N''))), N'')

IF @name = N'' BEGIN RAISERROR('A kind of review needs a name. Nothing was saved.', 16, 1) RETURN END
IF @id <> 0 AND NOT EXISTS (SELECT 1 FROM dbo.ReviewKind WHERE ReviewKindID = @id)
BEGIN RAISERROR('That kind of review is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF EXISTS (SELECT 1 FROM dbo.ReviewKind WHERE LOWER(KindName) = LOWER(@name) AND ReviewKindID <> @id)
BEGIN
    DECLARE @dup NVARCHAR(400) = N'There is already a kind of review named "' + @name + N'". Nothing was saved.'
    RAISERROR(@dup, 16, 1) RETURN
END

-- A new kind's code: its name in lower case letters and digits, made unique with a number.
DECLARE @code VARCHAR(20) = ''
IF @id = 0
BEGIN
    DECLARE @i INT = 1, @ch NCHAR(1)
    WHILE @i <= LEN(@name) AND LEN(@code) < 16
    BEGIN
        SET @ch = LOWER(SUBSTRING(@name, @i, 1))
        IF @ch LIKE '[a-z0-9]' SET @code = @code + CAST(@ch AS VARCHAR(1))
        SET @i = @i + 1
    END
    IF @code = '' SET @code = 'kind'
    DECLARE @base VARCHAR(16) = @code, @n INT = 2
    WHILE EXISTS (SELECT 1 FROM dbo.ReviewKind WHERE KindCode = @code)
    BEGIN
        SET @code = @base + CAST(@n AS VARCHAR(4))
        SET @n = @n + 1
    END
END

SET XACT_ABORT ON
BEGIN TRY
    BEGIN TRANSACTION
    IF @id <> 0
        UPDATE dbo.ReviewKind
        SET    KindName = @name, RoundTemplate = @tpl, IsActive = ISNULL(@prmIsActive, 1),
               ModifiedBy = @prmUser, ModifiedDate = GETDATE()
        WHERE  ReviewKindID = @id
    ELSE
    BEGIN
        INSERT INTO dbo.ReviewKind (KindCode, KindName, RoundTemplate, SortOrder, IsActive, CreatedBy)
        VALUES (@code, @name, @tpl,
                ISNULL((SELECT MAX(SortOrder) FROM dbo.ReviewKind WITH (UPDLOCK, HOLDLOCK)), 0) + 10,
                ISNULL(@prmIsActive, 1), @prmUser)
        SET @id = CAST(SCOPE_IDENTITY() AS INT)
    END
    COMMIT TRANSACTION
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION
    DECLARE @msg NVARCHAR(2000) = ERROR_MESSAGE()
    RAISERROR(@msg, 16, 1)
    RETURN
END CATCH

SELECT @id AS ReviewKindID

GO
