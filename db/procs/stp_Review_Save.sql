SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_Review_Save') IS NOT NULL DROP PROCEDURE dbo.stp_Review_Save
GO
CREATE PROCEDURE dbo.stp_Review_Save
    @prmReviewID                INT,
    @prmTitle                   NVARCHAR(200),
    @prmSubjectKey              NVARCHAR(100),
    @prmSubjectUrl              NVARCHAR(1000),
    @prmReviewKindID            INT,
    @prmAuthorContactID         INT,
    @prmSecondReviewerContactID INT,
    @prmTeamID                  INT,
    @prmDescription             NVARCHAR(MAX),
    @prmDailyWorkEntryID        INT,
    @prmUser                    NVARCHAR(100)
AS

/*

TEST
----

    BEGIN TRAN; EXEC stp_Review_Save 0, N'Claims batch retry', N'CB-1412', N'https://git/pr/1412', 1, NULL, NULL, NULL, NULL, NULL, N'tony'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): add a review (0 = new) or change one. One form for both (an add
                         is an edit of a new one). Checks every id it is given before writing. Refuses a second review
                         that is not closed with the same title and subject, so a double tap cannot add it twice.
                         Status is not set here (rounds and Close set it). Returns its id.

*/

SET NOCOUNT ON

DECLARE @id    INT            = ISNULL(@prmReviewID, 0)
DECLARE @title NVARCHAR(200)  = LTRIM(RTRIM(ISNULL(@prmTitle, N'')))
DECLARE @key   NVARCHAR(100)  = NULLIF(LTRIM(RTRIM(ISNULL(@prmSubjectKey, N''))), N'')
DECLARE @url   NVARCHAR(1000) = NULLIF(LTRIM(RTRIM(ISNULL(@prmSubjectUrl, N''))), N'')
DECLARE @desc  NVARCHAR(MAX)  = NULLIF(LTRIM(RTRIM(ISNULL(@prmDescription, N''))), N'')
DECLARE @author INT = NULLIF(@prmAuthorContactID, 0)
DECLARE @second INT = NULLIF(@prmSecondReviewerContactID, 0)
DECLARE @team   INT = NULLIF(@prmTeamID, 0)
DECLARE @story  INT = NULLIF(@prmDailyWorkEntryID, 0)

IF @title = N'' BEGIN RAISERROR('A review needs a title. Nothing was saved.', 16, 1) RETURN END
IF @id <> 0 AND NOT EXISTS (SELECT 1 FROM dbo.Review WHERE ReviewID = @id)
BEGIN RAISERROR('That review is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF NOT EXISTS (SELECT 1 FROM dbo.ReviewKind WHERE ReviewKindID = @prmReviewKindID)
BEGIN RAISERROR('Pick the kind of review. Nothing was saved.', 16, 1) RETURN END
IF @author IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.Contact WHERE ContactID = @author)
BEGIN RAISERROR('That person is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF @second IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.Contact WHERE ContactID = @second)
BEGIN RAISERROR('That second reviewer is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF @team IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.Team WHERE TeamID = @team)
BEGIN RAISERROR('That team is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF @story IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.DailyWorkEntry WHERE DailyWorkEntryID = @story)
BEGIN RAISERROR('That Daily Work story is no longer in Echo. Nothing was saved.', 16, 1) RETURN END
IF EXISTS (SELECT 1 FROM dbo.Review
           WHERE  ReviewID <> @id AND StatusCode <> 'closed'
             AND  LOWER(Title) = LOWER(@title)
             AND  ISNULL(LOWER(SubjectKey), N'') = ISNULL(LOWER(@key), N''))
BEGIN
    DECLARE @dup NVARCHAR(400) = N'There is already an open review named "' + @title + N'" for that subject. Nothing was saved.'
    RAISERROR(@dup, 16, 1) RETURN
END

SET XACT_ABORT ON
BEGIN TRY
    BEGIN TRANSACTION
    IF @id <> 0
        UPDATE dbo.Review
        SET    Title = @title, SubjectKey = @key, SubjectUrl = @url, ReviewKindID = @prmReviewKindID,
               AuthorContactID = @author, SecondReviewerContactID = @second, TeamID = @team, Description = @desc,
               DailyWorkEntryID = @story, ModifiedBy = @prmUser, ModifiedDate = GETDATE()
        WHERE  ReviewID = @id
    ELSE
    BEGIN
        INSERT INTO dbo.Review (Title, SubjectKey, SubjectUrl, ReviewKindID, AuthorContactID, SecondReviewerContactID,
                                TeamID, Description, DailyWorkEntryID, CreatedBy)
        VALUES (@title, @key, @url, @prmReviewKindID, @author, @second, @team, @desc, @story, @prmUser)
        SET @id = CAST(SCOPE_IDENTITY() AS INT)
    END
    COMMIT TRANSACTION
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION
    DECLARE @msg NVARCHAR(2000) = ERROR_MESSAGE()
    RAISERROR(@msg, 16, 1)
    RETURN
END CATCH

SELECT @id AS ReviewID

GO
