SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_SolutionDecision_Amend') IS NOT NULL DROP PROCEDURE dbo.stp_SolutionDecision_Amend
GO
CREATE PROCEDURE dbo.stp_SolutionDecision_Amend
    @prmSolutionDecisionID INT,
    @prmText               NVARCHAR(MAX),
    @prmMemberCode         VARCHAR(20) = NULL
AS

/*

TEST
----

    EXEC stp_SolutionDecision_Amend 12, N'The vendor is Availity, not Change Healthcare.', 'tony'

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/10/2026  Felix        Story 7054 (Echo): an amendment to a decision whose words are locked (any status but
                         proposed). From Rex's ADR proposal and Felix's answer: "a typo or a late fact goes in as a
                         dated amendment note appended to the record." Appended, never edited: the record keeps
                         every amendment, each headed with its date and who wrote it. A proposed decision is still
                         being written, so it is edited instead. The journal records it, linked to the decision.
                         Everything checked before the first write; one transaction. Returns SolutionDecisionID
                         and SolutionLogID.

*/

SET NOCOUNT ON

DECLARE @solutionId INT = NULL, @status VARCHAR(20) = NULL, @number INT = NULL, @title NVARCHAR(400) = NULL
SELECT @solutionId = SolutionID, @status = StatusCode, @number = DecisionNumber, @title = DecisionTitle
FROM   dbo.SolutionDecision WHERE SolutionDecisionID = @prmSolutionDecisionID
IF @solutionId IS NULL BEGIN RAISERROR('That decision no longer exists. Nothing was added.', 16, 1) RETURN END
IF @status = 'proposed'
BEGIN RAISERROR('A proposed decision is still being written: edit it instead of amending it. Nothing was added.', 16, 1) RETURN END

DECLARE @text NVARCHAR(MAX) = LTRIM(RTRIM(REPLACE(ISNULL(@prmText, N''), NCHAR(13), N'')))
IF @text = N'' BEGIN RAISERROR('Write the amendment: what is corrected or added. Nothing was added.', 16, 1) RETURN END
IF LEN(@text) > 4000 BEGIN RAISERROR('An amendment can be at most 4,000 characters. Nothing was added.', 16, 1) RETURN END

DECLARE @memberId INT = NULL, @memberName NVARCHAR(200) = NULL
IF ISNULL(@prmMemberCode, '') <> ''
BEGIN
    EXEC dbo.stp_SolutionMember_FindOrCreate @prmMemberCode, @memberId OUTPUT
    SELECT @memberName = MemberName FROM dbo.SolutionMember WHERE SolutionMemberID = @memberId
END
DECLARE @head NVARCHAR(400) = N'**' + CONVERT(NVARCHAR(10), GETDATE(), 101)
    + CASE WHEN ISNULL(@memberName, N'') <> N'' THEN N', ' + @memberName ELSE N'' END + N':** '
DECLARE @dn NVARCHAR(20) = N'D-' + CAST(ISNULL(@number, 0) AS NVARCHAR(12))

DECLARE @typeId INT = (SELECT SolutionLogTypeID FROM dbo.SolutionLogType WHERE LogTypeCode = 'decision')
IF @typeId IS NULL SET @typeId = (SELECT TOP 1 SolutionLogTypeID FROM dbo.SolutionLogType ORDER BY SortOrder, SolutionLogTypeID)

DECLARE @logId INT = NULL
SET XACT_ABORT ON
BEGIN TRY
    BEGIN TRANSACTION
    UPDATE dbo.SolutionDecision
    SET    Amendments   = CASE WHEN Amendments IS NULL THEN N'' ELSE Amendments + NCHAR(10) + NCHAR(10) END + @head + @text,
           ModifiedBy   = ISNULL(LOWER(@prmMemberCode), ModifiedBy),
           ModifiedDate = GETDATE()
    WHERE  SolutionDecisionID = @prmSolutionDecisionID

    DECLARE @seq INT = ISNULL((SELECT MAX(SequenceNumber) FROM dbo.SolutionLog WITH (UPDLOCK, HOLDLOCK) WHERE SolutionID = @solutionId), 0) + 1
    INSERT INTO dbo.SolutionLog (SolutionID, SolutionProjectID, SolutionProjectItemID, SequenceNumber, SolutionLogTypeID, AuthorMemberID, LogText, LogDate)
    VALUES (@solutionId, NULL, NULL, @seq, @typeId, @memberId, N'**Amended:** ' + @dn + N' ' + @title + NCHAR(10) + NCHAR(10) + @text, GETDATE())
    SET @logId = CAST(SCOPE_IDENTITY() AS INT)
    INSERT INTO dbo.SolutionLink (SolutionID, FromKind, FromID, ToKind, ToID, CreatedByMemberID)
    VALUES (@solutionId, 'decision', @prmSolutionDecisionID, 'log', @logId, @memberId)
    COMMIT TRANSACTION
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION
    DECLARE @msg NVARCHAR(2000) = ERROR_MESSAGE()
    RAISERROR(@msg, 16, 1)
    RETURN
END CATCH

SELECT @prmSolutionDecisionID AS SolutionDecisionID, @logId AS SolutionLogID

GO
