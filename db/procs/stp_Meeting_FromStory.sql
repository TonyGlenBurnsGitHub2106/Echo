SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_Meeting_FromStory') IS NOT NULL DROP PROCEDURE dbo.stp_Meeting_FromStory
GO
CREATE PROCEDURE dbo.stp_Meeting_FromStory
    @prmDailyWorkEntryID INT,
    @prmMeetingTypeID    INT           = NULL,
    @prmPerDay           BIT           = 1,
    @prmUser             NVARCHAR(100) = NULL
AS

/*

Make a Daily Work story into meetings (the Meetings tab's "Bring in from stories"). Tony (Story 7114): "Move meetings
data to the meetings tab". Before this tab, meetings were logged as stories, often one story with a note for each
time it met. So:

  @prmPerDay = 1  one meeting for each day the story has notes, holding that day's notes (a story with no notes
                  makes one meeting on its own day, holding its Description)
  @prmPerDay = 0  one meeting on the story's day holding the Description, then every note under its date

Each meeting takes the story's title and team. Its type is @prmMeetingTypeID, else a type named like the story's kind
of work (found or made). The story's links go at the end of the notes. The story is then soft-deleted (Restore on
the Stories tab brings it back) and every meeting remembers it in FromEntryID. All in one transaction: a refusal
saves nothing. Refused: a deleted or missing story, a story already brought in, and a meeting that would repeat a
live one (same title, day and time). Returns MeetingID of each meeting made.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_Meeting_FromStory 1, NULL, 1, N'tony'; SELECT * FROM dbo.Meeting; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7114 (Echo, Story 5653): new.

*/

SET NOCOUNT ON

DECLARE @id INT = @prmDailyWorkEntryID
DECLARE @title NVARCHAR(200), @workDate DATETIME, @desc NVARCHAR(MAX), @teamId INT, @kindName NVARCHAR(100)

SELECT @title = LEFT(COALESCE(NULLIF(LTRIM(RTRIM(e.Title)), N''), LEFT(LTRIM(RTRIM(e.WorkDone)), 200), N'(no title)'), 200),
       @workDate = e.WorkDate, @desc = NULLIF(LTRIM(RTRIM(e.WorkDone)), N''), @teamId = e.TeamID, @kindName = k.KindName
FROM   dbo.DailyWorkEntry e
LEFT JOIN dbo.DailyWorkKind k ON k.DailyWorkKindID = e.DailyWorkKindID
WHERE  e.DailyWorkEntryID = @id AND e.IsDeleted = 0

IF @workDate IS NULL BEGIN RAISERROR('That story is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF EXISTS (SELECT 1 FROM dbo.Meeting WHERE FromEntryID = @id AND IsDeleted = 0)
BEGIN RAISERROR('That story was already brought in as a meeting. Nothing was saved.', 16, 1) RETURN END
IF @prmMeetingTypeID IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.MeetingType WHERE MeetingTypeID = @prmMeetingTypeID)
BEGIN RAISERROR('That kind of meeting is no longer in Echo. Nothing was saved.', 16, 1) RETURN END

DECLARE @nl NCHAR(1) = NCHAR(10)
DECLARE @time VARCHAR(5) = CASE WHEN CONVERT(VARCHAR(5), @workDate, 108) = '00:00' THEN NULL ELSE CONVERT(VARCHAR(5), @workDate, 108) END

-- The notes, each with its date (style 101, mm/dd/yyyy) and label in bold.
DECLARE @notes TABLE (NoteDate DATE, Body NVARCHAR(MAX), Seq INT)
INSERT INTO @notes (NoteDate, Body, Seq)
SELECT n.NoteDate,
       N'**' + CONVERT(NVARCHAR(10), n.NoteDate, 101) + ISNULL(N' - ' + NULLIF(LTRIM(RTRIM(n.NoteLabel)), N''), N'') + N'**' + @nl + @nl + n.NoteText,
       ROW_NUMBER() OVER (ORDER BY n.NoteDate, n.DailyWorkNoteID)
FROM   dbo.DailyWorkNote n
WHERE  n.DailyWorkEntryID = @id

DECLARE @links NVARCHAR(MAX) = NULL
IF EXISTS (SELECT 1 FROM dbo.DailyWorkEntryLink WHERE DailyWorkEntryID = @id)
    SET @links = N'Links:' + @nl + (
        SELECT @nl + N'- ' + CASE WHEN NULLIF(LTRIM(RTRIM(l.LinkName)), N'') IS NULL THEN l.LinkUrl
                                  ELSE N'[' + l.LinkName + N'](' + l.LinkUrl + N')' END
        FROM dbo.DailyWorkEntryLink l WHERE l.DailyWorkEntryID = @id ORDER BY l.SortOrder, l.DailyWorkEntryLinkID
        FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)')

-- What to make: one row per meeting.
DECLARE @make TABLE (Seq INT IDENTITY(1,1), MeetingDate DATE, StartTime VARCHAR(5), Notes NVARCHAR(MAX))
IF ISNULL(@prmPerDay, 1) = 1 AND EXISTS (SELECT 1 FROM @notes)
    INSERT INTO @make (MeetingDate, StartTime, Notes)
    SELECT d.NoteDate,
           CASE WHEN d.NoteDate = CAST(@workDate AS DATE) THEN @time END,
           (SELECT CASE WHEN x.Seq = (SELECT MIN(Seq) FROM @notes y WHERE y.NoteDate = d.NoteDate) THEN N'' ELSE @nl + @nl END + x.Body
            FROM @notes x WHERE x.NoteDate = d.NoteDate ORDER BY x.Seq FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)')
    FROM (SELECT DISTINCT NoteDate FROM @notes) d
    ORDER BY d.NoteDate
ELSE
    INSERT INTO @make (MeetingDate, StartTime, Notes)
    SELECT CAST(@workDate AS DATE), @time,
           NULLIF(ISNULL(@desc, N'') +
                  ISNULL((SELECT @nl + @nl + x.Body FROM @notes x ORDER BY x.Seq FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), N''), N'')

-- The story's description goes on the first meeting too, when there is one per day.
IF ISNULL(@prmPerDay, 1) = 1 AND @desc IS NOT NULL AND EXISTS (SELECT 1 FROM @notes)
    UPDATE @make SET Notes = @desc + @nl + @nl + Notes WHERE Seq = 1
IF @links IS NOT NULL
    UPDATE @make SET Notes = ISNULL(Notes + @nl + @nl, N'') + @links
UPDATE @make SET Notes = LTRIM(Notes) WHERE Notes IS NOT NULL

IF EXISTS (SELECT 1 FROM @make k JOIN dbo.Meeting m ON m.IsDeleted = 0 AND LOWER(m.Title) = LOWER(@title)
                               AND m.MeetingDate = k.MeetingDate AND ISNULL(m.StartTime, '') = ISNULL(k.StartTime, ''))
BEGIN
    DECLARE @dup NVARCHAR(400) = N'There is already a meeting "' + @title + N'" on one of its days. Nothing was saved.'
    RAISERROR(@dup, 16, 1) RETURN
END

DECLARE @made TABLE (MeetingID INT)
SET XACT_ABORT ON
BEGIN TRY
    BEGIN TRANSACTION
    DECLARE @typeId INT = @prmMeetingTypeID
    IF @typeId IS NULL AND NULLIF(LTRIM(RTRIM(@kindName)), N'') IS NOT NULL
    BEGIN
        SELECT @typeId = MeetingTypeID FROM dbo.MeetingType WHERE LOWER(TypeName) = LOWER(LTRIM(RTRIM(@kindName)))
        IF @typeId IS NULL
        BEGIN
            INSERT INTO dbo.MeetingType (TypeName, CreatedBy) VALUES (LTRIM(RTRIM(@kindName)), @prmUser)
            SET @typeId = CAST(SCOPE_IDENTITY() AS INT)
        END
        ELSE UPDATE dbo.MeetingType SET IsActive = 1 WHERE MeetingTypeID = @typeId AND IsActive = 0
    END

    INSERT INTO dbo.Meeting (Title, MeetingDate, StartTime, MeetingTypeID, TeamID, Notes, FromEntryID, CreatedBy)
    OUTPUT Inserted.MeetingID INTO @made (MeetingID)
    SELECT @title, MeetingDate, StartTime, @typeId, @teamId, Notes, @id, @prmUser
    FROM   @make ORDER BY Seq

    UPDATE dbo.DailyWorkEntry
    SET    IsDeleted = 1, DeletedOn = GETDATE(), DeletedBy = @prmUser, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
    WHERE  DailyWorkEntryID = @id
    COMMIT TRANSACTION
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION
    DECLARE @msg NVARCHAR(2000) = ERROR_MESSAGE()
    RAISERROR(@msg, 16, 1)
    RETURN
END CATCH

SELECT MeetingID FROM @made ORDER BY MeetingID

GO
