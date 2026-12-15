SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkEntry_SetStatus') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkEntry_SetStatus
GO
CREATE PROCEDURE dbo.stp_DailyWorkEntry_SetStatus
    @prmDailyWorkEntryID INT,
    @prmStatus           VARCHAR(12),            -- open | inprogress | done | closed
    @prmUser             NVARCHAR(100) = NULL
AS

/*

Leonardo Story 7101 (Daily Work): set a story's status. Tony: "Can we have these states, and a toggle button of some
kind that scrolls through them and saves after idle for 2 seconds: Open, In Progress, Done, Closed".
Closed stays in step with ResolvedDate, which the To Do tab, the Open filter and the reports read:
  - to closed: ResolvedDate becomes now (the resolution line, if any, is kept);
  - away from closed: ResolvedDate is cleared (the old line stays as history, as Reopen does).
A deleted story is not changed. Returns Updated (1, or 0 when the story is gone or deleted).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkEntry_SetStatus @prmDailyWorkEntryID = 1, @prmStatus = 'inprogress'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-15  Felix        New (Leonardo Story 7101).

*/

SET NOCOUNT ON

DECLARE @st VARCHAR(12) = LOWER(LTRIM(RTRIM(ISNULL(@prmStatus, ''))))
IF @st NOT IN ('open', 'inprogress', 'done', 'closed')
BEGIN
    RAISERROR('The status must be open, inprogress, done or closed. Nothing was saved.', 16, 1)
    RETURN
END

UPDATE dbo.DailyWorkEntry
SET    StatusCode   = @st,
       ResolvedDate = CASE WHEN @st = 'closed' THEN ISNULL(ResolvedDate, GETDATE()) ELSE NULL END,
       ModifiedBy   = @prmUser,
       ModifiedDate = GETDATE()
WHERE  DailyWorkEntryID = @prmDailyWorkEntryID
  AND  IsDeleted = 0
  AND  (StatusCode <> @st OR (@st = 'closed' AND ResolvedDate IS NULL) OR (@st <> 'closed' AND ResolvedDate IS NOT NULL))

SELECT CASE WHEN EXISTS (SELECT 1 FROM dbo.DailyWorkEntry WHERE DailyWorkEntryID = @prmDailyWorkEntryID AND IsDeleted = 0)
            THEN 1 ELSE 0 END AS Updated

GO
