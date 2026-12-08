/*
Restore-ActionItems.sql -- put a Daily Work story's action items back the way they were before a
mistaken Check all / Uncheck all (Story 7020, 2026-12-08).

Check all (the double tick) sets every item at once and keeps no undo. But every change to an item
is written to dbo.DailyWorkItem_LOG (each row is the item AFTER the change), and every deleted note
to dbo.DailyWorkNote_LOG. So the state just before the mistake is still there, and this script puts
it back: each item's status and closed date, and its "Done:" note (made again when the item was done
before, taken away when it was not).

HOW TO RUN (SQL Server Management Studio, or sqlcmd, on the Echo database):
  1. Set @EntryID to the story's number (W-142 -> 142). Leave @Apply = 0 and run it.
     It changes nothing. It lists the story's changes by minute, newest first, then what it would do.
  2. Check the list. @MistakeFrom defaults to the start of the newest burst of changes. If you made
     other changes after the mistake, set @MistakeFrom to the minute the mistake started.
  3. When the "would restore" list is right, set @Apply = 1 and run it again. One transaction: all
     or nothing.
Items changed again AFTER the mistake are put back too (to how they were before @MistakeFrom).
Nothing outside this one story is touched.
*/
SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @EntryID     INT      = 0;      -- the story's number: W-142 -> 142
DECLARE @MistakeFrom DATETIME = NULL;   -- NULL = the start of the newest burst of changes
DECLARE @Apply       BIT      = 0;      -- 0 = show only, 1 = put it back
DECLARE @User        NVARCHAR(100) = N'restore';

IF NOT EXISTS (SELECT 1 FROM dbo.DailyWorkEntry WHERE DailyWorkEntryID = @EntryID)
BEGIN
    RAISERROR('There is no story W-%d. Set @EntryID to the story''s number. Nothing was changed.', 16, 1, @EntryID);
    RETURN;
END;

-- 1. The story's item changes, by minute, newest first.
SELECT TOP 20
       DATEADD(MINUTE, DATEDIFF(MINUTE, 0, l.LogCreatedDate), 0) AS ChangedInMinute,
       COUNT(*)                                                  AS ItemChanges,
       SUM(CASE WHEN l.StatusCode = 'done' THEN 1 ELSE 0 END)    AS SetDone,
       SUM(CASE WHEN l.StatusCode = 'open' THEN 1 ELSE 0 END)    AS SetNotStarted
FROM   dbo.DailyWorkItem_LOG l
WHERE  l.DailyWorkEntryID = @EntryID AND l.DeletedDate IS NULL
GROUP  BY DATEADD(MINUTE, DATEDIFF(MINUTE, 0, l.LogCreatedDate), 0)
ORDER  BY ChangedInMinute DESC;

IF @MistakeFrom IS NULL
    SELECT @MistakeFrom = DATEADD(MINUTE, DATEDIFF(MINUTE, 0, MAX(l.LogCreatedDate)), 0)
    FROM   dbo.DailyWorkItem_LOG l
    WHERE  l.DailyWorkEntryID = @EntryID AND l.DeletedDate IS NULL AND l.IsInsertion = 0;

-- 2. Each item's state just before @MistakeFrom: its last log row before then.
IF OBJECT_ID('tempdb..#before') IS NOT NULL DROP TABLE #before;
SELECT i.DailyWorkItemID, i.ItemTitle,
       i.StatusCode     AS StatusNow,
       b.StatusCode     AS StatusBefore,
       i.CompletedDate  AS ClosedNow,
       b.CompletedDate  AS ClosedBefore,
       i.DoneNoteID     AS DoneNoteNow
INTO   #before
FROM   dbo.DailyWorkItem i
CROSS APPLY (SELECT TOP 1 l.StatusCode, l.CompletedDate
             FROM   dbo.DailyWorkItem_LOG l
             WHERE  l.DailyWorkItemID = i.DailyWorkItemID AND l.DeletedDate IS NULL AND l.LogCreatedDate < @MistakeFrom
             ORDER  BY l.DailyWorkItem_LOGID DESC) b
WHERE  i.DailyWorkEntryID = @EntryID
  AND  (i.StatusCode <> b.StatusCode
        OR ISNULL(i.CompletedDate, '19000101') <> ISNULL(b.CompletedDate, '19000101'));

SELECT 'W-' + CAST(@EntryID AS VARCHAR(10)) AS Story, @MistakeFrom AS MistakeFrom,
       CASE WHEN @Apply = 1 THEN 'restoring' ELSE 'would restore (nothing changed yet)' END AS [What];
SELECT DailyWorkItemID, ItemTitle, StatusNow, StatusBefore, ClosedNow, ClosedBefore FROM #before ORDER BY DailyWorkItemID;

IF @Apply = 0 RETURN;

BEGIN TRAN;

    DECLARE @id INT, @before VARCHAR(10), @now VARCHAR(10), @closed DATETIME, @noteNow INT, @noteNew INT, @title NVARCHAR(300);
    DECLARE c CURSOR LOCAL FAST_FORWARD FOR
        SELECT DailyWorkItemID, StatusBefore, StatusNow, ClosedBefore, DoneNoteNow, ItemTitle FROM #before;
    OPEN c;
    FETCH NEXT FROM c INTO @id, @before, @now, @closed, @noteNow, @title;
    WHILE @@FETCH_STATUS = 0
    BEGIN
        SET @noteNew = @noteNow;
        IF @before <> 'done' AND @noteNow IS NOT NULL
        BEGIN
            -- it was not done before: take away the "Done:" note the mistake wrote
            UPDATE dbo.DailyWorkItem SET DoneNoteID = NULL WHERE DailyWorkItemID = @id;
            DELETE FROM dbo.DailyWorkNote WHERE DailyWorkNoteID = @noteNow;
            SET @noteNew = NULL;
        END
        ELSE IF @before = 'done' AND @noteNow IS NULL
        BEGIN
            -- it was done before: bring back its "Done:" note (the one the mistake deleted, if the log has it)
            INSERT INTO dbo.DailyWorkNote (DailyWorkEntryID, NoteDate, NoteText, CreatedBy, CreatedDate, DailyWorkItemID, NoteLabel)
            SELECT TOP 1 @EntryID, n.NoteDate, n.NoteText, n.CreatedBy, n.CreatedDate, @id, n.NoteLabel
            FROM   dbo.DailyWorkNote_LOG n
            WHERE  n.DailyWorkItemID = @id AND n.DeletedDate >= @MistakeFrom
            ORDER  BY n.DailyWorkNote_LOGID DESC;
            IF @@ROWCOUNT = 0
                INSERT INTO dbo.DailyWorkNote (DailyWorkEntryID, NoteDate, NoteText, CreatedBy, DailyWorkItemID)
                VALUES (@EntryID, CAST(ISNULL(@closed, GETDATE()) AS DATE), N'Done: ' + @title, @User, @id);
            SET @noteNew = SCOPE_IDENTITY();
        END;

        UPDATE dbo.DailyWorkItem
        SET    StatusCode = @before, CompletedDate = @closed, DoneNoteID = @noteNew,
               ModifiedBy = @User, ModifiedDate = GETDATE()
        WHERE  DailyWorkItemID = @id;

        FETCH NEXT FROM c INTO @id, @before, @now, @closed, @noteNow, @title;
    END;
    CLOSE c;
    DEALLOCATE c;

    UPDATE dbo.DailyWorkEntry SET ModifiedBy = @User, ModifiedDate = GETDATE() WHERE DailyWorkEntryID = @EntryID;

COMMIT;

SELECT DailyWorkItemID, ItemTitle, StatusCode, CompletedDate FROM dbo.DailyWorkItem
WHERE  DailyWorkEntryID = @EntryID ORDER BY ParentItemID, SortOrder, DailyWorkItemID;
