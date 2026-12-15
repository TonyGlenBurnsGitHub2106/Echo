SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkEntry_Get') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkEntry_Get
GO
CREATE PROCEDURE dbo.stp_DailyWorkEntry_Get
    @prmDailyWorkEntryID INT
AS

/*

Story 6852 (Daily Work): one entry with its full notes, contacts and links (for View and Edit).
No row = not found.

TEST
----

    EXEC dbo.stp_DailyWorkEntry_Get @prmDailyWorkEntryID = 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-11-25  Felix        New (Story 6852).
2026-12-03  Felix        Story 6933: returns Title.
2026-12-03  Felix        Story 6934: link names and note counts (the notes: stp_DailyWorkNote_List).
2026-12-04  Felix        Story 6936: resolved and checklist counts (the items: stp_DailyWorkItem_List).
2026-12-15  Felix        Leonardo Story 7101: StatusCode; a deleted story is not found.

*/

SET NOCOUNT ON

SELECT v.DailyWorkEntryID, v.WorkDate, v.WorkDone, v.Title, v.StoryRef, v.TeamID, v.TeamName,
       v.DailyWorkKindID, v.KindName, v.MinutesSpent, v.IsFollowUp, v.Notes, v.NotesPreview, v.NotesCut,
       v.ContactList, v.LinkList, v.LinkNameList, v.NoteCount, v.LastNoteDate, v.LastActivity, v.CreatedBy, v.CreatedDate, v.ModifiedBy, v.ModifiedDate,
       v.ResolvedDate, v.Resolution, v.ItemCount, v.ItemOpenCount, v.TodoRank,
       v.AssigneeContactID, v.AssigneeName,   -- Story 7094
       v.StatusCode, v.DeletedOn, v.DeletedBy   -- Leonardo Story 7101
FROM   dbo.vw_DailyWorkEntry v
WHERE  v.DailyWorkEntryID = @prmDailyWorkEntryID
  AND  v.IsDeleted = 0   -- Leonardo Story 7101

GO
