SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkEntry_Search') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkEntry_Search
GO
CREATE PROCEDURE dbo.stp_DailyWorkEntry_Search
    @prmFromDate     DATE          = NULL,   -- on or after (NULL = no lower bound)
    @prmToDate       DATE          = NULL,   -- on or before (NULL = no upper bound)
    @prmText         NVARCHAR(200) = NULL,   -- words that must all appear
    @prmContactID    INT           = NULL,
    @prmTeamID       INT           = NULL,
    @prmFollowUpOnly BIT           = 0,
    @prmTop          INT           = 500,
    @prmActivity     BIT           = 0,      -- Story 6934: 1 = the dates match the entry's day OR a note's day,
                                            -- and the newest activity comes first
    @prmStatus       VARCHAR(10)   = NULL,   -- Story 6936: 'open' | 'resolved' | NULL or 'all' = both; 7101: 'deleted' = only deleted ones
    @prmSort         VARCHAR(10)   = NULL    -- Story 6947: 'todo' = the To Do order (TodoRank, then newest)
AS

/*

Story 6852 (Daily Work): the entries for the list, newest first, filtered and limited here --
never in Java. Every word of @prmText must appear in the story number (W-142), a checklist item (6936), the title, what I did, the story, the team, the
kind, a contact's name or a link. Notes are NOT searched and NOT returned (only the first 300
characters, NotesPreview): a list never scans or carries an NVARCHAR(MAX) body. A work log
grows by a handful of rows a day, so LIKE over these short columns stays instant; if it ever
does not, the next step is a token index.

TEST
----

    EXEC dbo.stp_DailyWorkEntry_Search @prmText = N'claims', @prmTop = 20

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-11-25  Felix        New (Story 6852).
2026-12-03  Felix        Story 6933: returns and searches Title.
2026-12-03  Felix        Story 6934: @prmActivity (a note's day counts too), link names, note counts.
2026-12-04  Felix        Story 6936: @prmStatus (open / resolved); the story number (W-142, or 142) is
                         searched too; resolved and checklist counts returned.
2026-12-04  Felix        Story 6947: @prmSort = 'todo' (the To Do tab's standing order); TodoRank returned.
2026-12-15  Felix        Leonardo Story 7101: StatusCode returned; deleted stories show only under @prmStatus = 'deleted'.

*/

SET NOCOUNT ON

DECLARE @top INT = CASE WHEN ISNULL(@prmTop, 0) BETWEEN 1 AND 2000 THEN @prmTop ELSE 500 END
-- Story 6936: "W-142", "w142" or "142" alone is a story number.
DECLARE @num INT = NULL
DECLARE @numText NVARCHAR(200) = UPPER(LTRIM(RTRIM(ISNULL(@prmText, N''))))
IF @numText LIKE N'W-%' SET @numText = SUBSTRING(@numText, 3, 200)
ELSE IF @numText LIKE N'W%' SET @numText = SUBSTRING(@numText, 2, 200)
IF @numText <> N'' AND @numText NOT LIKE N'%[^0-9]%' AND LEN(@numText) <= 9 SET @num = CAST(@numText AS INT)

DECLARE @to  DATETIME = CASE WHEN @prmToDate IS NULL THEN NULL ELSE DATEADD(DAY, 1, CAST(@prmToDate AS DATETIME)) END

-- Split the words here, in NVARCHAR: dbo.Split takes VARCHAR, which turns a letter outside the
-- code page (Cyrillic, Greek, CJK ...) into ? and the search would never find it.
DECLARE @words TABLE (Word NVARCHAR(200))
DECLARE @rest NVARCHAR(200) = LTRIM(RTRIM(LEFT(ISNULL(@prmText, N''), 200))) + N' '
DECLARE @at INT, @one NVARCHAR(200)
WHILE LEN(@rest) > 0
BEGIN
    SET @at = CHARINDEX(N' ', @rest)
    IF @at = 0 SET @at = LEN(@rest) + 1
    SET @one = LTRIM(RTRIM(LEFT(@rest, @at - 1)))
    IF @one <> N'' AND NOT EXISTS (SELECT 1 FROM @words WHERE Word = @one) INSERT INTO @words (Word) VALUES (@one)
    SET @rest = LTRIM(SUBSTRING(@rest, @at + 1, 200))
END

SELECT TOP (@top)
       v.DailyWorkEntryID, v.WorkDate, v.WorkDone, v.Title, v.StoryRef, v.TeamID, v.TeamName,
       v.DailyWorkKindID, v.KindName, v.MinutesSpent, v.IsFollowUp, v.NotesPreview, v.NotesCut,
       v.ContactList, v.LinkList, v.LinkNameList, v.NoteCount, v.LastNoteDate, v.LastActivity, v.CreatedBy, v.CreatedDate, v.ModifiedBy, v.ModifiedDate,
       v.ResolvedDate, v.Resolution, v.ItemCount, v.ItemOpenCount, v.TodoRank,
       v.AssigneeContactID, v.AssigneeName,   -- Story 7094
       v.StatusCode, v.DeletedOn, v.DeletedBy   -- Leonardo Story 7101
FROM   dbo.vw_DailyWorkEntry v
WHERE  (@num IS NOT NULL AND v.DailyWorkEntryID = @num)   -- Story 6936: a story number finds that story, whatever the filters
   OR  ((   ((@prmFromDate IS NULL OR v.WorkDate >= CAST(@prmFromDate AS DATETIME)) AND (@to IS NULL OR v.WorkDate < @to))
        OR (ISNULL(@prmActivity, 0) = 1
            AND EXISTS (SELECT 1 FROM dbo.DailyWorkNote n
                        WHERE n.DailyWorkEntryID = v.DailyWorkEntryID
                          AND (@prmFromDate IS NULL OR n.NoteDate >= @prmFromDate)
                          AND (@prmToDate IS NULL OR n.NoteDate <= @prmToDate))))
  AND  (@prmTeamID IS NULL OR v.TeamID = @prmTeamID)
  AND  (ISNULL(@prmFollowUpOnly, 0) = 0 OR v.IsFollowUp = 1)
  AND  (ISNULL(@prmStatus, 'all') NOT IN ('open', 'resolved')
        OR (@prmStatus = 'open' AND v.ResolvedDate IS NULL)
        OR (@prmStatus = 'resolved' AND v.ResolvedDate IS NOT NULL))
  AND  v.IsDeleted = CASE WHEN @prmStatus = 'deleted' THEN 1 ELSE 0 END   -- Leonardo Story 7101
  AND  (@prmContactID IS NULL OR EXISTS (SELECT 1 FROM dbo.DailyWorkEntryContact x
                                        WHERE x.DailyWorkEntryID = v.DailyWorkEntryID AND x.ContactID = @prmContactID))
  AND  NOT EXISTS (SELECT 1 FROM @words w
                   WHERE N'W-' + CAST(v.DailyWorkEntryID AS NVARCHAR(12)) + N' ' + ISNULL(v.Title, N'') + N' ' + ISNULL(v.WorkDone, N'') + N' ' + ISNULL(v.StoryRef, N'') + N' ' + ISNULL(v.TeamName, N'') + N' ' + ISNULL(v.AssigneeName, N'') + N' '
                         + ISNULL(v.KindName, N'') + N' ' + ISNULL(v.ContactList, N'') + N' ' + ISNULL(v.LinkList, N'')
                         NOT LIKE N'%' + REPLACE(REPLACE(REPLACE(w.Word, N'[', N'[[]'), N'%', N'[%]'), N'_', N'[_]') + N'%'
                     -- Story 6936: a word on one of the story's checklist items counts too
                     AND NOT EXISTS (SELECT 1 FROM dbo.DailyWorkItem i
                                     WHERE i.DailyWorkEntryID = v.DailyWorkEntryID
                                       AND i.ItemTitle LIKE N'%' + REPLACE(REPLACE(REPLACE(w.Word, N'[', N'[[]'), N'%', N'[%]'), N'_', N'[_]') + N'%')))
ORDER BY CASE WHEN v.DailyWorkEntryID = @num THEN 0 ELSE 1 END,
         CASE WHEN @prmSort = 'todo' THEN ISNULL(v.TodoRank, 2147483647) ELSE 0 END,
         CASE WHEN ISNULL(@prmActivity, 0) = 1 THEN v.LastActivity ELSE v.WorkDate END DESC,
         v.WorkDate DESC, v.DailyWorkEntryID DESC

GO
