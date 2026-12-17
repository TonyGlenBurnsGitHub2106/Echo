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
                  makes one meeting on its own day)
  @prmPerDay = 0  one meeting on the story's day holding every note

Each meeting takes the story's title and team. Its type is @prmMeetingTypeID, else a type named like the story's kind
of work (found or made). Each story note becomes a meeting note (its day and label kept, FromDailyWorkNoteID naming it),
the story's description becomes a note labeled Description on the first meeting, and the story's links go on every
meeting it makes. The story is then soft-deleted (Restore on the Stories tab brings it back) and every meeting
remembers it in FromEntryID. Its files are copied after this, by the program (stp_Meeting_FromStoryFiles says which
file goes to which meeting and note). All in one transaction: a refusal saves nothing. Refused: a deleted or missing
story, a story already brought in, and a meeting that would repeat a live one (same title, day and time). Returns
MeetingID of each meeting made.

TEST
----

    BEGIN TRAN; EXEC dbo.stp_Meeting_FromStory 1, NULL, 1, N'tony'; SELECT * FROM dbo.Meeting; SELECT * FROM dbo.MeetingNote; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/17/2026  Felix        Leonardo Story 7114 (Echo, Story 5653): new.
12/17/2026  Felix        Leonardo Story 7115: the story's notes become meeting notes (not one Notes text), its links
                         become meeting links, and its description a Description note; files follow in the program.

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

DECLARE @time VARCHAR(5) = CASE WHEN CONVERT(VARCHAR(5), @workDate, 108) = '00:00' THEN NULL ELSE CONVERT(VARCHAR(5), @workDate, 108) END
DECLARE @perDay BIT = CASE WHEN ISNULL(@prmPerDay, 1) = 1 AND EXISTS (SELECT 1 FROM dbo.DailyWorkNote WHERE DailyWorkEntryID = @id) THEN 1 ELSE 0 END

-- What to make: one row per meeting.
DECLARE @make TABLE (Seq INT IDENTITY(1,1), MeetingDate DATE, StartTime VARCHAR(5), MeetingID INT NULL)
IF @perDay = 1
    INSERT INTO @make (MeetingDate, StartTime)
    SELECT d.NoteDate, CASE WHEN d.NoteDate = CAST(@workDate AS DATE) THEN @time END
    FROM (SELECT DISTINCT NoteDate FROM dbo.DailyWorkNote WHERE DailyWorkEntryID = @id) d
    ORDER BY d.NoteDate
ELSE
    INSERT INTO @make (MeetingDate, StartTime) VALUES (CAST(@workDate AS DATE), @time)

IF EXISTS (SELECT 1 FROM @make k JOIN dbo.Meeting m ON m.IsDeleted = 0 AND LOWER(m.Title) = LOWER(@title)
                               AND m.MeetingDate = k.MeetingDate AND ISNULL(m.StartTime, '') = ISNULL(k.StartTime, ''))
BEGIN
    DECLARE @dup NVARCHAR(400) = N'There is already a meeting "' + @title + N'" on one of its days. Nothing was saved.'
    RAISERROR(@dup, 16, 1) RETURN
END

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

    DECLARE @seq INT = 1, @last INT = (SELECT MAX(Seq) FROM @make), @mid INT
    WHILE @seq <= @last
    BEGIN
        INSERT INTO dbo.Meeting (Title, MeetingDate, StartTime, MeetingTypeID, TeamID, FromEntryID, CreatedBy)
        SELECT @title, MeetingDate, StartTime, @typeId, @teamId, @id, @prmUser FROM @make WHERE Seq = @seq
        SET @mid = CAST(SCOPE_IDENTITY() AS INT)
        UPDATE @make SET MeetingID = @mid WHERE Seq = @seq
        SET @seq = @seq + 1
    END

    -- The description, as the first meeting's first note.
    IF @desc IS NOT NULL
        INSERT INTO dbo.MeetingNote (MeetingID, NoteDate, NoteLabel, NoteText, CreatedBy)
        SELECT MeetingID, MeetingDate, N'Description', @desc, @prmUser FROM @make WHERE Seq = 1

    -- Every story note, on its day's meeting (or the one meeting).
    INSERT INTO dbo.MeetingNote (MeetingID, NoteDate, NoteLabel, NoteText, CreatedBy, CreatedDate, FromDailyWorkNoteID)
    SELECT CASE WHEN @perDay = 1 THEN (SELECT k.MeetingID FROM @make k WHERE k.MeetingDate = n.NoteDate)
                ELSE (SELECT k.MeetingID FROM @make k WHERE k.Seq = 1) END,
           n.NoteDate, NULLIF(LTRIM(RTRIM(n.NoteLabel)), N''), n.NoteText, ISNULL(n.CreatedBy, @prmUser), n.CreatedDate, n.DailyWorkNoteID
    FROM   dbo.DailyWorkNote n
    WHERE  n.DailyWorkEntryID = @id
    ORDER BY n.NoteDate, n.DailyWorkNoteID

    -- The story's links, on every meeting it makes.
    INSERT INTO dbo.MeetingLink (MeetingID, LinkUrl, LinkName, SortOrder, CreatedBy)
    SELECT k.MeetingID, l.LinkUrl, NULLIF(LTRIM(RTRIM(l.LinkName)), N''), l.SortOrder, @prmUser
    FROM   @make k CROSS JOIN dbo.DailyWorkEntryLink l
    WHERE  l.DailyWorkEntryID = @id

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

SELECT MeetingID FROM @make ORDER BY Seq

GO
