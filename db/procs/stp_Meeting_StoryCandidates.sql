SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_Meeting_StoryCandidates') IS NOT NULL DROP PROCEDURE dbo.stp_Meeting_StoryCandidates
GO
CREATE PROCEDURE dbo.stp_Meeting_StoryCandidates
    @prmText NVARCHAR(200) = NULL,
    @prmTop  INT           = 300
AS

/*

The stories "Bring in from stories" offers to make into meetings. With no words: the live stories whose kind of work
or title says meet (meeting, meetings, meet ...). With words: any live story whose title, description or kind has every
word, or "W-12" alone. Each with its day, kind, team, how many notes and on how many days. Newest first.

TEST
----

    EXEC dbo.stp_Meeting_StoryCandidates
    EXEC dbo.stp_Meeting_StoryCandidates N'sync'

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7114 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

DECLARE @text NVARCHAR(200) = NULLIF(LTRIM(RTRIM(ISNULL(@prmText, N''))), N'')
DECLARE @top  INT = CASE WHEN ISNULL(@prmTop, 0) BETWEEN 1 AND 1000 THEN @prmTop ELSE 300 END

DECLARE @num INT = NULL
IF @text IS NOT NULL
BEGIN
    DECLARE @n NVARCHAR(200) = REPLACE(REPLACE(LOWER(@text), N'w-', N''), N'w', N'')
    IF @n <> N'' AND @n NOT LIKE N'%[^0-9]%' AND LEN(@n) <= 9 SET @num = CAST(@n AS INT)
END

DECLARE @words TABLE (Word NVARCHAR(200))
IF @text IS NOT NULL AND @num IS NULL
BEGIN
    DECLARE @rest NVARCHAR(200) = @text + N' ', @sp INT
    WHILE LEN(LTRIM(@rest)) > 0
    BEGIN
        SET @rest = LTRIM(@rest)
        SET @sp = CHARINDEX(N' ', @rest)
        INSERT INTO @words (Word) VALUES (LEFT(@rest, @sp - 1))
        SET @rest = SUBSTRING(@rest, @sp + 1, 400)
    END
END

SELECT TOP (@top)
       e.DailyWorkEntryID, COALESCE(NULLIF(e.Title, N''), LEFT(e.WorkDone, 200)) AS Title, e.WorkDate,
       e.DailyWorkKindID, k.KindName, e.TeamID, t.TeamName, e.StatusCode,
       (SELECT COUNT(*) FROM dbo.DailyWorkNote n WHERE n.DailyWorkEntryID = e.DailyWorkEntryID) AS NoteCount,
       (SELECT COUNT(DISTINCT n.NoteDate) FROM dbo.DailyWorkNote n WHERE n.DailyWorkEntryID = e.DailyWorkEntryID) AS NoteDays
FROM   dbo.DailyWorkEntry e
LEFT JOIN dbo.DailyWorkKind k ON k.DailyWorkKindID = e.DailyWorkKindID
LEFT JOIN dbo.Team t ON t.TeamID = e.TeamID
WHERE  e.IsDeleted = 0
  AND  NOT EXISTS (SELECT 1 FROM dbo.Meeting m WHERE m.FromEntryID = e.DailyWorkEntryID AND m.IsDeleted = 0)
  AND  (   (@text IS NULL AND (ISNULL(k.KindName, N'') LIKE N'%meet%' OR ISNULL(e.Title, N'') LIKE N'%meeting%'))
        OR (@num IS NOT NULL AND e.DailyWorkEntryID = @num)
        OR (@text IS NOT NULL AND @num IS NULL
            AND NOT EXISTS (SELECT 1 FROM @words w
                            WHERE ISNULL(e.Title, N'') NOT LIKE N'%' + w.Word + N'%'
                              AND ISNULL(k.KindName, N'') NOT LIKE N'%' + w.Word + N'%'
                              AND LEFT(e.WorkDone, 1000) NOT LIKE N'%' + w.Word + N'%')))
ORDER BY e.WorkDate DESC, e.DailyWorkEntryID DESC

GO
