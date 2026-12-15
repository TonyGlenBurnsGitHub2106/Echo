SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkEntryRelation_Add') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkEntryRelation_Add
GO
CREATE PROCEDURE dbo.stp_DailyWorkEntryRelation_Add
    @prmDailyWorkEntryID INT,
    @prmRelatedIDs       VARCHAR(4000),          -- "12,7,30": one or more stories to link to it
    @prmUser             NVARCHAR(100) = NULL
AS

/*

Leonardo Story 7099 (Daily Work): link one story to one or more other stories. Tony: "Daily Work in Echo needs a
way to link one or more stories to other daily work stories." A link goes both ways: each pair is ONE row, the
lower id first (CK_DailyWorkEntryRelation_Order), so it shows on both stories.

Everything is checked before the first write: the story and every story named must exist, a story cannot be linked
to itself, and a story holds up to 100 links. A story that is already linked is passed over; when nothing new is
left, it refuses. Returns Added (how many new links).

TEST

    BEGIN TRAN; EXEC dbo.stp_DailyWorkEntryRelation_Add 1, '2,3', N'felix'; EXEC dbo.stp_DailyWorkEntryRelation_List 1; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-15  Felix        New (Leonardo Story 7099).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @ids TABLE (StoryID INT NOT NULL PRIMARY KEY)

INSERT INTO @ids (StoryID)
SELECT DISTINCT CAST(LTRIM(RTRIM(items)) AS INT)
FROM   dbo.Split(ISNULL(@prmRelatedIDs, ''), ',')
WHERE  LTRIM(RTRIM(items)) <> '' AND LTRIM(RTRIM(items)) NOT LIKE '%[^0-9]%' AND LEN(LTRIM(RTRIM(items))) <= 9

IF NOT EXISTS (SELECT 1 FROM dbo.DailyWorkEntry WHERE DailyWorkEntryID = @prmDailyWorkEntryID AND IsDeleted = 0)   -- 7101: not a deleted one
BEGIN RAISERROR('That story is not in Echo. Nothing was saved.', 16, 1) RETURN END
IF NOT EXISTS (SELECT 1 FROM @ids)
BEGIN RAISERROR('Pick at least one story to link. Nothing was saved.', 16, 1) RETURN END
IF EXISTS (SELECT 1 FROM @ids WHERE StoryID = @prmDailyWorkEntryID)
BEGIN RAISERROR('A story cannot be linked to itself. Nothing was saved.', 16, 1) RETURN END
IF EXISTS (SELECT 1 FROM @ids x WHERE NOT EXISTS (SELECT 1 FROM dbo.DailyWorkEntry e WHERE e.DailyWorkEntryID = x.StoryID AND e.IsDeleted = 0))
BEGIN RAISERROR('One of those stories is no longer in Echo. Nothing was saved.', 16, 1) RETURN END

-- Already linked (either way round): passed over.
DELETE x FROM @ids x
WHERE EXISTS (SELECT 1 FROM dbo.DailyWorkEntryRelation r
              WHERE r.DailyWorkEntryID = CASE WHEN x.StoryID < @prmDailyWorkEntryID THEN x.StoryID ELSE @prmDailyWorkEntryID END
                AND r.RelatedEntryID   = CASE WHEN x.StoryID < @prmDailyWorkEntryID THEN @prmDailyWorkEntryID ELSE x.StoryID END)

IF NOT EXISTS (SELECT 1 FROM @ids)
BEGIN RAISERROR('Those stories are already linked to this one. Nothing was saved.', 16, 1) RETURN END

IF (SELECT COUNT(*) FROM dbo.DailyWorkEntryRelation
    WHERE DailyWorkEntryID = @prmDailyWorkEntryID OR RelatedEntryID = @prmDailyWorkEntryID) + (SELECT COUNT(*) FROM @ids) > 100
BEGIN RAISERROR('A story can be linked to up to 100 stories. Nothing was saved.', 16, 1) RETURN END

DECLARE @n INT

BEGIN TRAN

INSERT INTO dbo.DailyWorkEntryRelation (DailyWorkEntryID, RelatedEntryID, CreatedBy)
SELECT CASE WHEN x.StoryID < @prmDailyWorkEntryID THEN x.StoryID ELSE @prmDailyWorkEntryID END,
       CASE WHEN x.StoryID < @prmDailyWorkEntryID THEN @prmDailyWorkEntryID ELSE x.StoryID END,
       @prmUser
FROM   @ids x

SET @n = @@ROWCOUNT

COMMIT

SELECT @n AS Added

GO
