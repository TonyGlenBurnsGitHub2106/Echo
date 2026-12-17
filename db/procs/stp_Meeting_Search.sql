SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_Meeting_Search') IS NOT NULL DROP PROCEDURE dbo.stp_Meeting_Search
GO
CREATE PROCEDURE dbo.stp_Meeting_Search
    @prmMeetingID        INT           = NULL,
    @prmText             NVARCHAR(200) = NULL,
    @prmFrom             DATE          = NULL,
    @prmTo               DATE          = NULL,
    @prmWhen             VARCHAR(12)   = 'all',
    @prmMeetingTypeID    INT           = NULL,
    @prmTeamID           INT           = NULL,
    @prmDailyWorkEntryID INT           = NULL,
    @prmIncludeCancelled BIT           = 1,
    @prmDeleted          BIT           = 0,
    @prmWithNotes        BIT           = 0,
    @prmTop              INT           = 500
AS

/*

Find meetings: the Meetings tab, the Days tab and every Daily Work report that counts meetings, in one place.

  @prmMeetingID         one meeting (deleted or not), with its notes
  @prmText              words in the title, the notes, the type, the team or the cancel reason (every word must
                        match); "M-12", "m12" or "12" alone is meeting 12 and comes first
  @prmFrom / @prmTo     its day between (either may be left out)
  @prmWhen              all | upcoming (today on) | past (before today) | held (not cancelled, today or before:
                        the meetings that count as work done)
  @prmIncludeCancelled  0 leaves cancelled meetings out
  @prmDeleted           1 = only the deleted ones (Restore), 0 = only the live ones
  @prmWithNotes         1 = the whole notes; 0 = the first 300 characters (lists never carry the whole body)

StateCode: cancelled | held (its day has come: done) | upcoming. Newest first.

TEST
----

    EXEC dbo.stp_Meeting_Search @prmWhen = 'all'
    EXEC dbo.stp_Meeting_Search @prmText = N'M-1'

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7114 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

DECLARE @today DATE = CAST(GETDATE() AS DATE)
DECLARE @text  NVARCHAR(200) = NULLIF(LTRIM(RTRIM(ISNULL(@prmText, N''))), N'')
DECLARE @when  VARCHAR(12) = LOWER(ISNULL(@prmWhen, 'all'))
DECLARE @top   INT = CASE WHEN ISNULL(@prmTop, 0) BETWEEN 1 AND 5000 THEN @prmTop ELSE 500 END

-- "M-12" / "m12" / "12" alone names one meeting.
DECLARE @num INT = NULL
IF @text IS NOT NULL
BEGIN
    DECLARE @n NVARCHAR(200) = REPLACE(REPLACE(LOWER(@text), N'm-', N''), N'm', N'')
    IF @n <> N'' AND @n NOT LIKE N'%[^0-9]%' AND LEN(@n) <= 9 SET @num = CAST(@n AS INT)
END

-- The words, each of which must match somewhere.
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
       m.MeetingID, m.Title, m.MeetingDate, m.StartTime, m.MeetingTypeID, t.TypeName, m.TeamID, tm.TeamName,
       m.Rating, m.IsCancelled, m.CancelledReason,
       CASE WHEN @prmWithNotes = 1 OR @prmMeetingID IS NOT NULL THEN m.Notes ELSE LEFT(m.Notes, 300) END AS Notes,
       CASE WHEN @prmWithNotes = 0 AND @prmMeetingID IS NULL AND LEN(m.Notes) > 300 THEN 1 ELSE 0 END AS NotesCut,
       m.DailyWorkEntryID, COALESCE(NULLIF(e.Title, N''), LEFT(e.WorkDone, 200)) AS StoryTitle, m.FromEntryID,
       CASE WHEN m.IsCancelled = 1 THEN 'cancelled' WHEN m.MeetingDate <= @today THEN 'held' ELSE 'upcoming' END AS StateCode,
       m.IsDeleted, m.DeletedOn, m.DeletedBy, m.CreatedBy, m.CreatedDate, m.ModifiedBy, m.ModifiedDate
FROM   dbo.Meeting m
LEFT JOIN dbo.MeetingType t ON t.MeetingTypeID = m.MeetingTypeID
LEFT JOIN dbo.Team tm ON tm.TeamID = m.TeamID
LEFT JOIN dbo.DailyWorkEntry e ON e.DailyWorkEntryID = m.DailyWorkEntryID AND e.IsDeleted = 0
WHERE  (@prmMeetingID IS NOT NULL AND m.MeetingID = @prmMeetingID)
   OR  (@prmMeetingID IS NULL
        AND (@num IS NOT NULL AND m.MeetingID = @num AND m.IsDeleted = ISNULL(@prmDeleted, 0)
             OR (m.IsDeleted = ISNULL(@prmDeleted, 0)
                 AND (@prmFrom IS NULL OR m.MeetingDate >= @prmFrom)
                 AND (@prmTo IS NULL OR m.MeetingDate <= @prmTo)
                 AND (@when = 'all'
                      OR (@when = 'upcoming' AND m.MeetingDate >= @today)
                      OR (@when = 'past' AND m.MeetingDate < @today)
                      OR (@when = 'held' AND m.IsCancelled = 0 AND m.MeetingDate <= @today))
                 AND (ISNULL(@prmIncludeCancelled, 1) = 1 OR m.IsCancelled = 0)
                 AND (@prmMeetingTypeID IS NULL OR m.MeetingTypeID = @prmMeetingTypeID)
                 AND (@prmTeamID IS NULL OR m.TeamID = @prmTeamID)
                 AND (@prmDailyWorkEntryID IS NULL OR m.DailyWorkEntryID = @prmDailyWorkEntryID)
                 AND @num IS NULL
                 AND NOT EXISTS (SELECT 1 FROM @words w
                                 WHERE m.Title NOT LIKE N'%' + w.Word + N'%'
                                   AND ISNULL(m.Notes, N'') NOT LIKE N'%' + w.Word + N'%'
                                   AND ISNULL(t.TypeName, N'') NOT LIKE N'%' + w.Word + N'%'
                                   AND ISNULL(tm.TeamName, N'') NOT LIKE N'%' + w.Word + N'%'
                                   AND ISNULL(m.CancelledReason, N'') NOT LIKE N'%' + w.Word + N'%'))))
ORDER BY m.MeetingDate DESC, ISNULL(m.StartTime, '99:99') DESC, m.MeetingID DESC

GO
