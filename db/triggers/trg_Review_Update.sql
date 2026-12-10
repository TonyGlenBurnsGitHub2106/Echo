SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_Review_Update') IS NOT NULL DROP TRIGGER dbo.trg_Review_Update
GO
/*

Trigger trg_Review_Update on dbo.Review.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-09  Felix        Story 7051 (Echo, Story 5653): audit row into Review_LOG.

*/

CREATE TRIGGER dbo.trg_Review_Update ON dbo.Review AFTER UPDATE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.Review_LOG (IsInsertion, ReviewID, Title, SubjectKey, SubjectUrl, ReviewKindID, AuthorContactID, SecondReviewerContactID, TeamID, StatusCode, Description, DailyWorkEntryID, ClosedDate, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, ReviewID, Title, SubjectKey, SubjectUrl, ReviewKindID, AuthorContactID, SecondReviewerContactID, TeamID, StatusCode, Description, DailyWorkEntryID, ClosedDate, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Inserted; END;

GO
