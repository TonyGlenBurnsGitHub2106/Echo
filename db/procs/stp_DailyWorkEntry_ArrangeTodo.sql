SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkEntry_ArrangeTodo') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkEntry_ArrangeTodo
GO
CREATE PROCEDURE dbo.stp_DailyWorkEntry_ArrangeTodo
    @prmEntryIDs VARCHAR(8000),            -- the open stories in their new To Do order, comma separated
    @prmUser     NVARCHAR(100) = NULL
AS

/*

Story 6947 (Daily Work, To Do tab): put the stories in a new standing order. The listed stories take
TodoRank 10, 20, 30 ... in the order given; any other open story keeps its rank but goes after them,
so a new story (no rank) lands at the bottom until it is moved. Returns Arranged (how many changed).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkEntry_ArrangeTodo @prmEntryIDs = '3,1,2'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6947).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @order TABLE (Seq INT IDENTITY(1,1), ID INT)
DECLARE @rest VARCHAR(8000) = ISNULL(@prmEntryIDs, '') + ',', @at INT, @one VARCHAR(8000)
WHILE LEN(@rest) > 0
BEGIN
    SET @at = CHARINDEX(',', @rest)
    SET @one = LTRIM(RTRIM(LEFT(@rest, @at - 1)))
    IF @one <> '' AND @one NOT LIKE '%[^0-9]%' AND LEN(@one) <= 9 INSERT INTO @order (ID) VALUES (CAST(@one AS INT))
    SET @rest = SUBSTRING(@rest, @at + 1, 8000)
END

DECLARE @n INT, @top INT
SELECT @top = COUNT(*) FROM @order

BEGIN TRAN
    UPDATE e SET TodoRank = o.Seq * 10, ModifiedBy = @prmUser
    FROM   dbo.DailyWorkEntry e
    JOIN   (SELECT ID, MIN(Seq) AS Seq FROM @order GROUP BY ID) o ON o.ID = e.DailyWorkEntryID
    WHERE  ISNULL(e.TodoRank, -1) <> o.Seq * 10
    SET @n = @@ROWCOUNT

    -- The ranked stories not in the list go after the listed ones, in their old order.
    ;WITH rest AS (
        SELECT e.DailyWorkEntryID, ROW_NUMBER() OVER (ORDER BY e.TodoRank, e.DailyWorkEntryID) AS rn
        FROM   dbo.DailyWorkEntry e
        WHERE  e.TodoRank IS NOT NULL AND NOT EXISTS (SELECT 1 FROM @order o WHERE o.ID = e.DailyWorkEntryID)
    )
    UPDATE e SET TodoRank = (@top + r.rn) * 10
    FROM   dbo.DailyWorkEntry e JOIN rest r ON r.DailyWorkEntryID = e.DailyWorkEntryID
    WHERE  e.TodoRank <> (@top + r.rn) * 10
COMMIT

SELECT @n AS Arranged

GO
