SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_MeetingFileCategory_Save') IS NOT NULL DROP PROCEDURE dbo.stp_MeetingFileCategory_Save
GO
CREATE PROCEDURE dbo.stp_MeetingFileCategory_Save
    @prmMeetingFileCategoryID INT,
    @prmCategoryName   NVARCHAR(100),
    @prmColorHex       VARCHAR(7) = NULL,
    @prmSortOrder      INT        = NULL
AS

/*

Story 6949: add, rename or recolor one meeting file category. <= 0 inserts (at the end when no order is given).
A name another category carries is refused. Returns the saved row.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_MeetingFileCategory_Save 0, N'Specs', '#0E7490'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from stp_DailyWorkFileCategory_Save onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from stp_ReviewFileCategory_Save onto Meeting's own tables).

*/

SET NOCOUNT ON

DECLARE @name  NVARCHAR(100) = LTRIM(RTRIM(ISNULL(@prmCategoryName, N'')))
DECLARE @color VARCHAR(7)    = NULLIF(LTRIM(RTRIM(ISNULL(@prmColorHex, ''))), '')
DECLARE @id    INT           = ISNULL(@prmMeetingFileCategoryID, 0)

IF @name = N'' BEGIN RAISERROR('A category needs a name.', 16, 1) RETURN END
IF EXISTS (SELECT 1 FROM dbo.MeetingFileCategory WHERE CategoryName = @name AND MeetingFileCategoryID <> @id)
BEGIN RAISERROR('There is already a category with that name.', 16, 1) RETURN END

IF @id <= 0
BEGIN
    INSERT INTO dbo.MeetingFileCategory (CategoryName, ColorHex, SortOrder)
    VALUES (@name, @color, ISNULL(@prmSortOrder, (SELECT ISNULL(MAX(SortOrder), 0) + 10 FROM dbo.MeetingFileCategory)))
    SET @id = SCOPE_IDENTITY()
END
ELSE
    UPDATE dbo.MeetingFileCategory
    SET    CategoryName = @name, ColorHex = @color, SortOrder = ISNULL(@prmSortOrder, SortOrder), ModifiedDate = GETDATE()
    WHERE  MeetingFileCategoryID = @id

SELECT MeetingFileCategoryID AS FileCategoryID, CategoryName, ISNULL(ColorHex, '') AS ColorHex, SortOrder
FROM   dbo.MeetingFileCategory
WHERE  MeetingFileCategoryID = @id

GO
