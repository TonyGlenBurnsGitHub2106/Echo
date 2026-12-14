SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkEntry_Save') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkEntry_Save
GO
CREATE PROCEDURE dbo.stp_DailyWorkEntry_Save
    @prmDailyWorkEntryID INT,                     -- 0 = a new entry
    @prmWorkDate         DATETIME       = NULL,   -- NULL = now
    @prmWorkDone         NVARCHAR(MAX),      -- Story 7093: no length cap
    @prmStoryRef         NVARCHAR(400)  = NULL,
    @prmTeamID           INT            = NULL,
    @prmDailyWorkKindID  INT            = NULL,
    @prmMinutesSpent     INT            = NULL,
    @prmIsFollowUp       BIT            = 0,
    @prmNotes            NVARCHAR(MAX)  = NULL,
    @prmContactIDs       VARCHAR(4000)  = NULL,   -- "12,7,30" in the order picked
    @prmLinks            NVARCHAR(MAX)  = NULL,   -- one link per line: the URL, or the URL, a TAB and its name (Story 6934)
    @prmUser             NVARCHAR(100)  = NULL,
    @prmTitle            NVARCHAR(200)  = NULL,   -- Story 6933: the short line a rolled-up row shows
    @prmNoteItems        NVARCHAR(MAX)  = NULL,   -- Story 6934: the dated notes, the whole set, as
                                                 -- <notes><n id="7" d="20261203">text</n>...</notes>;
                                                 -- NULL = leave the notes as they are
    @prmAssigneeContactID INT           = -1      -- Story 7094: who it is assigned to; -1 = leave it as it is
                                                 -- (a new entry: none), NULL or 0 = no one
AS

/*

Story 6852 (Daily Work): add or change one entry, its contacts and its links, in one
transaction. A title or what I did is required (either one; Story 6933 added the title).

Everything is checked BEFORE the first write; a refusal ends "Nothing was saved." and writes
nothing (SaveRefusedException shows it as is):
  - the title and what I did are both blank
  - the entry, team, kind or a contact is not in Echo
  - minutes outside 0 .. 1440
  - a javascript:, vbscript: or data: link (Story 6954: any other address is taken)
  - a new entry with the same title and words as one saved in the last two minutes (a double tap)

Story 6934: links may carry a name (the URL, a TAB, the name). @prmNoteItems, when given, is the
entry's whole set of dated notes: notes it leaves out are deleted, an id it names is updated (it must
belong to this entry), a note with no id is added; a note with blank text is dropped; a missing or
bad day is refused. When @prmNoteItems is given the old single Notes column is left as it was.

Contacts and links are replaced as a set. A contact with no team yet is given the entry's
team, so the page can fill the team from the contact next time.
Returns DailyWorkEntryID.

TEST
----

    BEGIN TRAN
    EXEC dbo.stp_DailyWorkEntry_Save @prmDailyWorkEntryID = 0, @prmWorkDone = N'Test entry',
         @prmLinks = N'https://example.com/a', @prmUser = N'tony'
    ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-11-25  Felix        New (Story 6852).
2026-12-03  Felix        Story 6933: @prmTitle; a title or what I did is enough.
2026-12-03  Felix        Story 6934: link names; @prmNoteItems, the dated notes as a set.
2026-12-04  Felix        Story 6936: the set is the story's OWN notes; notes written on a checklist item
                         (and the Done notes its ticks write) are left alone here.
2026-12-05  Felix        Story 6954: links need not start with http:// or https:// (script addresses still refused).

*/

SET NOCOUNT ON
SET XACT_ABORT ON

DECLARE @workDone NVARCHAR(MAX) = LTRIM(RTRIM(ISNULL(@prmWorkDone, N'')))
DECLARE @title    NVARCHAR(200)  = NULLIF(LTRIM(RTRIM(ISNULL(@prmTitle, N''))), N'')
DECLARE @story    NVARCHAR(400)  = NULLIF(LTRIM(RTRIM(ISNULL(@prmStoryRef, N''))), N'')
DECLARE @notes    NVARCHAR(MAX)  = NULLIF(LTRIM(RTRIM(ISNULL(@prmNotes, N''))), N'')
DECLARE @when     DATETIME       = ISNULL(@prmWorkDate, GETDATE())
DECLARE @id       INT            = ISNULL(@prmDailyWorkEntryID, 0)

-- ---- check everything first ------------------------------------------------------------

IF @workDone = N'' AND @title IS NULL
BEGIN
    RAISERROR('Give it a title or say what you did. Nothing was saved.', 16, 1)
    RETURN
END
IF @id > 0 AND NOT EXISTS (SELECT 1 FROM dbo.DailyWorkEntry WHERE DailyWorkEntryID = @id)
BEGIN
    RAISERROR('That entry is no longer in Echo. Nothing was saved.', 16, 1)
    RETURN
END
IF @prmTeamID IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.Team WHERE TeamID = @prmTeamID)
BEGIN
    RAISERROR('That team is not in Echo. Nothing was saved.', 16, 1)
    RETURN
END
-- Story 7094: the assignee is a contact in Echo.
IF ISNULL(@prmAssigneeContactID, 0) > 0 AND NOT EXISTS (SELECT 1 FROM dbo.Contact WHERE ContactID = @prmAssigneeContactID)
BEGIN
    RAISERROR('That assignee is not in Echo. Nothing was saved.', 16, 1)
    RETURN
END
IF @prmDailyWorkKindID IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.DailyWorkKind WHERE DailyWorkKindID = @prmDailyWorkKindID)
BEGIN
    RAISERROR('That kind of work is not in Echo. Nothing was saved.', 16, 1)
    RETURN
END
IF @prmMinutesSpent IS NOT NULL AND (@prmMinutesSpent < 0 OR @prmMinutesSpent > 1440)
BEGIN
    RAISERROR('Minutes spent should be between 0 and 1440. Nothing was saved.', 16, 1)
    RETURN
END

DECLARE @contacts TABLE (Seq INT IDENTITY(1,1), ContactID INT)
INSERT INTO @contacts (ContactID)
SELECT CAST(LTRIM(RTRIM(items)) AS INT)
FROM   dbo.Split(ISNULL(@prmContactIDs, ''), ',')
WHERE  LTRIM(RTRIM(items)) <> '' AND LTRIM(RTRIM(items)) NOT LIKE '%[^0-9]%' AND LEN(LTRIM(RTRIM(items))) <= 9

IF EXISTS (SELECT 1 FROM @contacts x WHERE NOT EXISTS (SELECT 1 FROM dbo.Contact c WHERE c.ContactID = x.ContactID))
BEGIN
    RAISERROR('A contact on this entry is not in Echo. Nothing was saved.', 16, 1)
    RETURN
END

-- One link per line; blank lines dropped. A line is the URL, or the URL, a TAB and its name (Story 6934).
-- No tab is ever kept in a URL or a name (the list separator in the view).
DECLARE @links TABLE (Seq INT IDENTITY(1,1), LinkUrl NVARCHAR(1000), LinkName NVARCHAR(200))
DECLARE @rest NVARCHAR(MAX) = REPLACE(ISNULL(@prmLinks, N''), NCHAR(13), N'')
DECLARE @at INT, @one NVARCHAR(MAX), @name NVARCHAR(MAX), @tab INT
WHILE LEN(@rest) > 0
BEGIN
    SET @at = CHARINDEX(NCHAR(10), @rest)
    IF @at = 0 BEGIN SET @one = @rest; SET @rest = N'' END
    ELSE BEGIN SET @one = LEFT(@rest, @at - 1); SET @rest = SUBSTRING(@rest, @at + 1, LEN(@rest)) END
    SET @name = NULL
    SET @tab = CHARINDEX(NCHAR(9), @one)
    IF @tab > 0
    BEGIN
        SET @name = NULLIF(LTRIM(RTRIM(REPLACE(SUBSTRING(@one, @tab + 1, LEN(@one)), NCHAR(9), N' '))), N'')
        SET @one = LEFT(@one, @tab - 1)
    END
    SET @one = LTRIM(RTRIM(@one))
    IF @one <> N''
    BEGIN
        IF LEN(@one) > 1000
        BEGIN
            RAISERROR('A link is longer than 1000 characters. Nothing was saved.', 16, 1)
            RETURN
        END
        -- Story 6954: any address is taken (Tony: "It should not validate what the link starts with"), except the
        -- three kinds that run code when tapped.
        IF @one LIKE N'javascript:%' OR @one LIKE N'vbscript:%' OR @one LIKE N'data:%'
        BEGIN
            RAISERROR('A link cannot be a javascript:, vbscript: or data: address. Nothing was saved.', 16, 1)
            RETURN
        END
        IF LEN(ISNULL(@name, N'')) > 200
        BEGIN
            RAISERROR('A link name is longer than 200 characters. Nothing was saved.', 16, 1)
            RETURN
        END
        INSERT INTO @links (LinkUrl, LinkName) VALUES (@one, @name)
    END
END

-- Story 6934: the dated notes, when given.
DECLARE @notes6934 TABLE (Seq INT IDENTITY(1,1), NoteID INT NULL, DayText NVARCHAR(20), NoteDay DATE NULL, NoteText NVARCHAR(MAX),
                          HasLabel BIT NOT NULL DEFAULT 0, NoteLabel NVARCHAR(200) NULL)   -- Story 6949: l="label"
IF @prmNoteItems IS NOT NULL
BEGIN
    DECLARE @x XML
    BEGIN TRY
        SET @x = CAST(@prmNoteItems AS XML)
    END TRY
    BEGIN CATCH
        RAISERROR('The notes could not be read. Nothing was saved.', 16, 1)
        RETURN
    END CATCH
    INSERT INTO @notes6934 (NoteID, DayText, NoteText, HasLabel, NoteLabel)
    SELECT NULLIF(t.c.value('@id', 'INT'), 0),
           LTRIM(RTRIM(ISNULL(t.c.value('@d', 'NVARCHAR(20)'), N''))),
           LTRIM(RTRIM(ISNULL(t.c.value('.', 'NVARCHAR(MAX)'), N''))),
           t.c.exist('@l'),
           NULLIF(LTRIM(RTRIM(ISNULL(t.c.value('@l', 'NVARCHAR(400)'), N''))), N'')
    FROM   @x.nodes('/notes/n') t(c)
    DELETE FROM @notes6934 WHERE NoteText = N''
    -- yyyymmdd, checked by shape and then converted with style 112 (safe on SQL Server 2012).
    IF EXISTS (SELECT 1 FROM @notes6934 WHERE DayText NOT LIKE '[12][0-9][0-9][0-9][01][0-9][0-3][0-9]' OR ISDATE(DayText) = 0)
    BEGIN
        RAISERROR('A note needs a day. Nothing was saved.', 16, 1)
        RETURN
    END
    UPDATE @notes6934 SET NoteDay = CONVERT(DATE, DayText, 112)
    IF EXISTS (SELECT 1 FROM @notes6934 WHERE LEN(NoteLabel) > 200)
    BEGIN
        RAISERROR('A note label is longer than 200 characters. Nothing was saved.', 16, 1)
        RETURN
    END
    IF (SELECT COUNT(*) FROM @notes6934) > 500
    BEGIN
        RAISERROR('A story can hold up to 500 notes. Nothing was saved.', 16, 1)
        RETURN
    END
    IF EXISTS (SELECT 1 FROM @notes6934 x WHERE x.NoteID IS NOT NULL
               AND NOT EXISTS (SELECT 1 FROM dbo.DailyWorkNote n WHERE n.DailyWorkNoteID = x.NoteID AND n.DailyWorkEntryID = @id
                               AND n.DailyWorkItemID IS NULL))
    BEGIN
        RAISERROR('A note on this entry is no longer in Echo. Nothing was saved.', 16, 1)
        RETURN
    END
END

IF @id = 0 AND EXISTS (SELECT 1 FROM dbo.DailyWorkEntry
                       WHERE WorkDone = @workDone AND ISNULL(Title, N'') = ISNULL(@title, N'')
                         AND CreatedDate >= DATEADD(MINUTE, -2, GETDATE()))
BEGIN
    RAISERROR('That entry was just saved. Nothing was saved.', 16, 1)
    RETURN
END

-- ---- write -----------------------------------------------------------------------------

BEGIN TRAN

    IF @id = 0
    BEGIN
        INSERT INTO dbo.DailyWorkEntry (WorkDate, Title, WorkDone, StoryRef, TeamID, DailyWorkKindID, MinutesSpent,
                                        IsFollowUp, Notes, CreatedBy, AssigneeContactID)
        VALUES (@when, @title, @workDone, @story, @prmTeamID, @prmDailyWorkKindID, @prmMinutesSpent,
                ISNULL(@prmIsFollowUp, 0), CASE WHEN @prmNoteItems IS NULL THEN @notes END, @prmUser,
                CASE WHEN @prmAssigneeContactID > 0 THEN @prmAssigneeContactID END)   -- Story 7094
        SET @id = SCOPE_IDENTITY()
    END
    ELSE
    BEGIN
        UPDATE dbo.DailyWorkEntry
        SET    WorkDate        = @when,
               Title           = @title,
               WorkDone        = @workDone,
               StoryRef        = @story,
               TeamID          = @prmTeamID,
               DailyWorkKindID = @prmDailyWorkKindID,
               MinutesSpent    = @prmMinutesSpent,
               IsFollowUp      = ISNULL(@prmIsFollowUp, 0),
               Notes           = CASE WHEN @prmNoteItems IS NULL THEN @notes ELSE Notes END,   -- Story 6934
               AssigneeContactID = CASE WHEN @prmAssigneeContactID = -1 THEN AssigneeContactID      -- Story 7094
                                        WHEN @prmAssigneeContactID > 0 THEN @prmAssigneeContactID END,
               ModifiedBy      = @prmUser,
               ModifiedDate    = GETDATE()
        WHERE  DailyWorkEntryID = @id
    END

    -- Contacts: drop the ones no longer on it, add the new ones, keep the picked order.
    DELETE x FROM dbo.DailyWorkEntryContact x
    WHERE  x.DailyWorkEntryID = @id
      AND  NOT EXISTS (SELECT 1 FROM @contacts c WHERE c.ContactID = x.ContactID)

    INSERT INTO dbo.DailyWorkEntryContact (DailyWorkEntryID, ContactID, SortOrder)
    SELECT @id, c.ContactID, MIN(c.Seq) * 10
    FROM   @contacts c
    WHERE  NOT EXISTS (SELECT 1 FROM dbo.DailyWorkEntryContact x WHERE x.DailyWorkEntryID = @id AND x.ContactID = c.ContactID)
    GROUP BY c.ContactID

    UPDATE x SET SortOrder = o.SortOrder
    FROM   dbo.DailyWorkEntryContact x
    JOIN   (SELECT ContactID, MIN(Seq) * 10 AS SortOrder FROM @contacts GROUP BY ContactID) o ON o.ContactID = x.ContactID
    WHERE  x.DailyWorkEntryID = @id AND x.SortOrder <> o.SortOrder

    -- Links: replaced as a set when they changed. Compared in a binary collation: a URL's path is
    -- case sensitive, so "/Page" -> "/page" is a change (the database collation would call it equal).
    IF EXISTS (SELECT LinkUrl COLLATE Latin1_General_BIN2, LinkName COLLATE Latin1_General_BIN2, SortOrder FROM dbo.DailyWorkEntryLink WHERE DailyWorkEntryID = @id
               EXCEPT SELECT LinkUrl COLLATE Latin1_General_BIN2, LinkName COLLATE Latin1_General_BIN2, Seq * 10 FROM @links)
       OR EXISTS (SELECT LinkUrl COLLATE Latin1_General_BIN2, LinkName COLLATE Latin1_General_BIN2, Seq * 10 FROM @links
                  EXCEPT SELECT LinkUrl COLLATE Latin1_General_BIN2, LinkName COLLATE Latin1_General_BIN2, SortOrder FROM dbo.DailyWorkEntryLink WHERE DailyWorkEntryID = @id)
    BEGIN
        DELETE FROM dbo.DailyWorkEntryLink WHERE DailyWorkEntryID = @id
        INSERT INTO dbo.DailyWorkEntryLink (DailyWorkEntryID, LinkUrl, LinkName, SortOrder)
        SELECT @id, LinkUrl, LinkName, Seq * 10 FROM @links ORDER BY Seq
    END

    -- Story 6934: the dated notes, replaced as a set when given.
    IF @prmNoteItems IS NOT NULL
    BEGIN
        DELETE n FROM dbo.DailyWorkNote n
        WHERE  n.DailyWorkEntryID = @id
          AND  n.DailyWorkItemID IS NULL   -- Story 6936: an item's notes are not in the form's set
          AND  NOT EXISTS (SELECT 1 FROM @notes6934 x WHERE x.NoteID = n.DailyWorkNoteID)

        UPDATE n SET NoteDate = x.NoteDay, NoteText = x.NoteText,
                     NoteLabel = CASE WHEN x.HasLabel = 1 THEN x.NoteLabel ELSE n.NoteLabel END,   -- Story 6949
                     ModifiedBy = @prmUser, ModifiedDate = GETDATE()
        FROM   dbo.DailyWorkNote n
        JOIN   @notes6934 x ON x.NoteID = n.DailyWorkNoteID
        WHERE  n.DailyWorkEntryID = @id
          AND  n.DailyWorkItemID IS NULL
          AND  (n.NoteDate <> x.NoteDay OR n.NoteText COLLATE Latin1_General_BIN2 <> x.NoteText COLLATE Latin1_General_BIN2
                OR (x.HasLabel = 1 AND ISNULL(n.NoteLabel, N'') COLLATE Latin1_General_BIN2 <> ISNULL(x.NoteLabel, N'') COLLATE Latin1_General_BIN2))

        INSERT INTO dbo.DailyWorkNote (DailyWorkEntryID, NoteDate, NoteText, CreatedBy, NoteLabel)
        SELECT @id, x.NoteDay, x.NoteText, @prmUser, x.NoteLabel FROM @notes6934 x WHERE x.NoteID IS NULL ORDER BY x.Seq
    END

    -- A contact with no team yet joins this entry's team.
    IF @prmTeamID IS NOT NULL
        UPDATE c SET TeamID = @prmTeamID, ModifiedDate = GETDATE()
        FROM   dbo.Contact c
        WHERE  c.TeamID IS NULL
          AND  c.ContactID IN (SELECT ContactID FROM @contacts)

COMMIT

SELECT @id AS DailyWorkEntryID

GO
