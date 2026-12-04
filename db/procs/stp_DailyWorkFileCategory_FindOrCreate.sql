SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkFileCategory_FindOrCreate') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkFileCategory_FindOrCreate
GO
CREATE PROCEDURE dbo.stp_DailyWorkFileCategory_FindOrCreate
    @prmCategoryName NVARCHAR(100)
AS

/*

Story 6949: a typed Daily Work file category name to its id, creating it (at the end, no color) when new.
Returns FileCategoryID, CategoryName, ColorHex, SortOrder and WasCreated.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkFileCategory_FindOrCreate N'Specs'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).

*/

SET NOCOUNT ON

DECLARE @name    NVARCHAR(100) = LTRIM(RTRIM(ISNULL(@prmCategoryName, N'')))
DECLARE @id      INT
DECLARE @created BIT = 0

IF @name = N'' BEGIN RAISERROR('A category needs a name.', 16, 1) RETURN END

SELECT @id = DailyWorkFileCategoryID FROM dbo.DailyWorkFileCategory WHERE CategoryName = @name
IF @id IS NULL
BEGIN
    INSERT INTO dbo.DailyWorkFileCategory (CategoryName, SortOrder)
    VALUES (@name, (SELECT ISNULL(MAX(SortOrder), 0) + 10 FROM dbo.DailyWorkFileCategory))
    SET @id = SCOPE_IDENTITY()
    SET @created = 1
END

SELECT DailyWorkFileCategoryID AS FileCategoryID, CategoryName, ISNULL(ColorHex, '') AS ColorHex, SortOrder, @created AS WasCreated
FROM   dbo.DailyWorkFileCategory
WHERE  DailyWorkFileCategoryID = @id

GO
