SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_DailyWorkItem_SetCheck') IS NOT NULL DROP PROCEDURE dbo.stp_DailyWorkItem_SetCheck
GO
CREATE PROCEDURE dbo.stp_DailyWorkItem_SetCheck
    @prmItemID INT,
    @prmCheck  VARCHAR(10),              -- reviewed | qa | automated
    @prmResult VARCHAR(10) = NULL,       -- reviewed / qa: pass | fail | NULL;  automated: done | wontdo | NULL
    @prmUser   NVARCHAR(100) = NULL
AS

/*

Story 6949 (Daily Work items): set one of an item's three checks -- Reviewed, QA, Automated -- as a
Solutions item has them. The checks never touch the item's status. Returns Updated (1, or 0 when the
item is gone).

TEST
----

    BEGIN TRAN; EXEC dbo.stp_DailyWorkItem_SetCheck @prmItemID = 1, @prmCheck = 'qa', @prmResult = 'pass'; ROLLBACK

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949).

*/

SET NOCOUNT ON

DECLARE @check VARCHAR(10) = LOWER(LTRIM(RTRIM(ISNULL(@prmCheck, ''))))
DECLARE @result VARCHAR(10) = NULLIF(LOWER(LTRIM(RTRIM(ISNULL(@prmResult, '')))), '')

IF @check NOT IN ('reviewed', 'qa', 'automated')
BEGIN
    RAISERROR('A check is reviewed, qa or automated. Nothing was saved.', 16, 1)
    RETURN
END
IF @result IS NOT NULL AND ((@check IN ('reviewed', 'qa') AND @result NOT IN ('pass', 'fail'))
                         OR (@check = 'automated' AND @result NOT IN ('done', 'wontdo')))
BEGIN
    RAISERROR('That is not a result this check can have. Nothing was saved.', 16, 1)
    RETURN
END

UPDATE dbo.DailyWorkItem
SET    ReviewedCode  = CASE WHEN @check = 'reviewed'  THEN @result ELSE ReviewedCode END,
       QaCode        = CASE WHEN @check = 'qa'        THEN @result ELSE QaCode END,
       AutomatedCode = CASE WHEN @check = 'automated' THEN @result ELSE AutomatedCode END,
       ModifiedBy = @prmUser, ModifiedDate = GETDATE()
WHERE  DailyWorkItemID = @prmItemID

SELECT CASE WHEN EXISTS (SELECT 1 FROM dbo.DailyWorkItem WHERE DailyWorkItemID = @prmItemID) THEN 1 ELSE 0 END AS Updated

GO
