SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkEntryRelation_List') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkEntryRelation_List
GO
CREATE PROCEDURE dbo.stp_DailyWorkEntryRelation_List
    @prmDailyWorkEntryID INT
AS

/*

Leonardo Story 7099 (Daily Work): the stories linked to one story, whichever side of the pair it is on.
Tony: "Daily Work in Echo needs a way to link one or more stories to other daily work stories."
Open stories first, then newest first. One row per linked story:
DailyWorkEntryRelationID (what Unlink sends), StoryID (the OTHER story), Title, WorkDonePreview (the first 200
characters of its Description, for a story with no title), WorkDate, ResolvedDate, ItemCount, ItemOpenCount,
LinkedBy, LinkedDate.

TEST

    EXEC dbo.stp_DailyWorkEntryRelation_List @prmDailyWorkEntryID = 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-15  Felix        New (Leonardo Story 7099).$12026-12-15  Felix        Leonardo Story 7101: a deleted story is not listed.
*/

SET NOCOUNT ON

SELECT  r.DailyWorkEntryRelationID,
        e.DailyWorkEntryID                    AS StoryID,
        e.Title,
        LEFT(ISNULL(e.WorkDone, N''), 200)    AS WorkDonePreview,
        e.WorkDate,
        e.ResolvedDate,
        (SELECT COUNT(*) FROM dbo.DailyWorkItem i WHERE i.DailyWorkEntryID = e.DailyWorkEntryID)   AS ItemCount,
        (SELECT COUNT(*) FROM dbo.DailyWorkItem i WHERE i.DailyWorkEntryID = e.DailyWorkEntryID
                                                  AND i.StatusCode NOT IN ('done', 'skipped'))      AS ItemOpenCount,
        r.CreatedBy                           AS LinkedBy,
        r.CreatedDate                         AS LinkedDate
FROM    dbo.DailyWorkEntryRelation r
INNER JOIN dbo.DailyWorkEntry e
        ON e.DailyWorkEntryID = CASE WHEN r.DailyWorkEntryID = @prmDailyWorkEntryID THEN r.RelatedEntryID ELSE r.DailyWorkEntryID END
WHERE   (r.DailyWorkEntryID = @prmDailyWorkEntryID OR r.RelatedEntryID = @prmDailyWorkEntryID)
  AND   e.IsDeleted = 0   -- Leonardo Story 7101: a deleted story drops off the list (its link row is kept)
ORDER BY CASE WHEN e.ResolvedDate IS NULL THEN 0 ELSE 1 END, e.WorkDate DESC, e.DailyWorkEntryID DESC

GO
