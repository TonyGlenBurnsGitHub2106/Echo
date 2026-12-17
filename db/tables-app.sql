/*
The tables only Echo has -- the ones that did not come over with Solutions (Story 5653).

AppUser   the people who sign in to Echo. Passwords are PBKDF2 hashes made by the application
          (never stored readable). SessionGeneration is stamped into every refresh token; bumping
          it signs that person out everywhere.

No table carries an "Echo" prefix: Echo is its own system, and a table in it no more says "Echo"
than a Leonardo table says "Leonardo". (The first build called this table EchoUser; the migration
below renames it in place, rows kept, on any database that still has the old name.)

Idempotent: safe to run again.
*/

SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
-- ---- Migration: EchoUser -> AppUser (2026-10-21). Renames in place; no row is lost. ----
-- The old procs and triggers go first: the trigger scripts later create trg_AppUser_*, and an old
-- trg_EchoUser_* left on the renamed table would write every change to the log twice.
IF OBJECT_ID('dbo.EchoUser') IS NOT NULL AND OBJECT_ID('dbo.AppUser') IS NULL
BEGIN
    IF OBJECT_ID('dbo.trg_EchoUser_Insert') IS NOT NULL DROP TRIGGER dbo.trg_EchoUser_Insert
    IF OBJECT_ID('dbo.trg_EchoUser_Update') IS NOT NULL DROP TRIGGER dbo.trg_EchoUser_Update
    IF OBJECT_ID('dbo.trg_EchoUser_Delete') IS NOT NULL DROP TRIGGER dbo.trg_EchoUser_Delete
    IF OBJECT_ID('dbo.stp_EchoUser_GetForLogin') IS NOT NULL DROP PROCEDURE dbo.stp_EchoUser_GetForLogin
    IF OBJECT_ID('dbo.stp_EchoUser_RecordLogin') IS NOT NULL DROP PROCEDURE dbo.stp_EchoUser_RecordLogin
    IF OBJECT_ID('dbo.stp_EchoUser_Save')        IS NOT NULL DROP PROCEDURE dbo.stp_EchoUser_Save
    IF OBJECT_ID('dbo.stp_EchoUser_EndSessions') IS NOT NULL DROP PROCEDURE dbo.stp_EchoUser_EndSessions

    EXEC sp_rename 'dbo.EchoUser', 'AppUser'
    EXEC sp_rename 'dbo.AppUser.EchoUserID', 'AppUserID', 'COLUMN'
    EXEC sp_rename 'dbo.PK_EchoUser', 'PK_AppUser'
    EXEC sp_rename 'dbo.AppUser.UX_EchoUser_Username', 'UX_AppUser_Username', 'INDEX'
    EXEC sp_rename 'dbo.DF_EchoUser_IsActive', 'DF_AppUser_IsActive'
    EXEC sp_rename 'dbo.DF_EchoUser_IsAdmin', 'DF_AppUser_IsAdmin'
    EXEC sp_rename 'dbo.DF_EchoUser_FailedAttempts', 'DF_AppUser_FailedAttempts'
    EXEC sp_rename 'dbo.DF_EchoUser_SessionGeneration', 'DF_AppUser_SessionGeneration'
    EXEC sp_rename 'dbo.DF_EchoUser_CreatedDate', 'DF_AppUser_CreatedDate'
END
GO
IF OBJECT_ID('dbo.EchoUser_LOG') IS NOT NULL AND OBJECT_ID('dbo.AppUser_LOG') IS NULL
BEGIN
    EXEC sp_rename 'dbo.EchoUser_LOG', 'AppUser_LOG'
    EXEC sp_rename 'dbo.AppUser_LOG.EchoUser_LOGID', 'AppUser_LOGID', 'COLUMN'
    EXEC sp_rename 'dbo.AppUser_LOG.EchoUserID', 'AppUserID', 'COLUMN'
    EXEC sp_rename 'dbo.PK_EchoUser_LOG', 'PK_AppUser_LOG'
    IF OBJECT_ID('dbo.DF_EchoUser_LOG_IsInsertion') IS NOT NULL EXEC sp_rename 'dbo.DF_EchoUser_LOG_IsInsertion', 'DF_AppUser_LOG_IsInsertion'
    IF OBJECT_ID('dbo.DF_EchoUser_LOG_LoggedDate')  IS NOT NULL EXEC sp_rename 'dbo.DF_EchoUser_LOG_LoggedDate', 'DF_AppUser_LOG_LoggedDate'
END
GO
IF OBJECT_ID('dbo.AppUser') IS NULL
BEGIN
CREATE TABLE dbo.AppUser (
    AppUserID         INT IDENTITY(1,1) NOT NULL,
    Username           NVARCHAR(100)     NOT NULL,
    DisplayName        NVARCHAR(200)     NOT NULL,
    PasswordHash       VARCHAR(400)      NOT NULL,
    IsActive           BIT               NOT NULL CONSTRAINT DF_AppUser_IsActive DEFAULT (1),
    IsAdmin            BIT               NOT NULL CONSTRAINT DF_AppUser_IsAdmin DEFAULT (1),
    FailedAttempts     INT               NOT NULL CONSTRAINT DF_AppUser_FailedAttempts DEFAULT (0),
    LockedUntil        DATETIME          NULL,
    SessionGeneration  INT               NOT NULL CONSTRAINT DF_AppUser_SessionGeneration DEFAULT (1),
    LastLoginDate      DATETIME          NULL,
    CreatedDate        DATETIME          NOT NULL CONSTRAINT DF_AppUser_CreatedDate DEFAULT (GETDATE()),
    ModifiedDate       DATETIME          NULL,
    CONSTRAINT PK_AppUser PRIMARY KEY CLUSTERED (AppUserID)
)
CREATE UNIQUE NONCLUSTERED INDEX UX_AppUser_Username ON dbo.AppUser (Username)
END
GO
IF OBJECT_ID('dbo.AppUser_LOG') IS NULL
BEGIN
CREATE TABLE dbo.AppUser_LOG (
    AppUser_LOGID     INT IDENTITY(1,1) NOT NULL,
    IsInsertion        BIT               NOT NULL CONSTRAINT DF_AppUser_LOG_IsInsertion DEFAULT (0),
    LoggedDate         DATETIME          NOT NULL CONSTRAINT DF_AppUser_LOG_LoggedDate DEFAULT (GETDATE()),
    DeletedDate        DATETIME          NULL,
    AppUserID         INT               NOT NULL,
    Username           NVARCHAR(100)     NULL,
    DisplayName        NVARCHAR(200)     NULL,
    IsActive           BIT               NULL,
    IsAdmin            BIT               NULL,
    FailedAttempts     INT               NULL,
    LockedUntil        DATETIME          NULL,
    SessionGeneration  INT               NULL,
    LastLoginDate      DATETIME          NULL,
    CreatedDate        DATETIME          NULL,
    ModifiedDate       DATETIME          NULL,
    CONSTRAINT PK_AppUser_LOG PRIMARY KEY CLUSTERED (AppUser_LOGID)
)
END
GO
-- Added after the first install (Review checklist: a _LOG IsInsertion defaults to 0).
IF OBJECT_ID('dbo.DF_AppUser_LOG_IsInsertion') IS NULL
    ALTER TABLE dbo.AppUser_LOG ADD CONSTRAINT DF_AppUser_LOG_IsInsertion DEFAULT (0) FOR IsInsertion
GO
-- ---- EntityLoginSetupXRef_LOG (Story 5653, 2026-10-26) ----
-- Leonardo's EntityLoginSetupXRef has no audit twin; every Echo table gets one (house rule).
IF OBJECT_ID('dbo.EntityLoginSetupXRef_LOG') IS NULL
CREATE TABLE dbo.EntityLoginSetupXRef_LOG (
    EntityLoginSetupXRef_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EntityLoginSetupXRef_LOG PRIMARY KEY CLUSTERED,
    LogCreatedDate         DATETIME NOT NULL CONSTRAINT DF_EntityLoginSetupXRef_LOG_LCD DEFAULT (GETDATE()),
    IsInsertion            BIT      NOT NULL CONSTRAINT DF_EntityLoginSetupXRef_LOG_INS DEFAULT (0),
    DeletedDate            DATETIME NULL,
    EntityLoginSetupXRefID INT      NULL,
    EntityID               INT      NULL,
    LoginSetupID           INT      NULL,
    EffectiveDate          DATETIME NULL,
    ThroughDate            DATETIME NULL,
    CreatedDate            DATETIME NULL
)
GO
-- ---- Email Client removed (Story 5654, 2026-10-28) ----
-- Tony's company does not allow it: new Outlook has no COM, classic Outlook is not allowed to run,
-- and Graph needs an admin's approval. Tony: "We could probably get around it, but it would violate
-- the company security policy, so remove it." This takes the email objects out of a database that
-- an earlier install gave them to. Code objects (procs, functions, views) always go. The TABLES go
-- only when every one of them is empty -- mail or a list someone typed is never dropped by an
-- update; a database that holds any is left alone and says so here.
DECLARE @sql NVARCHAR(MAX) = N'';
SELECT @sql = @sql + N'DROP ' + CASE o.type WHEN 'P' THEN N'PROCEDURE' WHEN 'V' THEN N'VIEW' ELSE N'FUNCTION' END
            + N' dbo.' + QUOTENAME(o.name) + N'; '
FROM sys.objects o
WHERE o.schema_id = SCHEMA_ID('dbo')
  AND o.type IN ('P', 'V', 'FN', 'IF', 'TF')
  AND (o.name LIKE 'stp[_]GmailClient%' OR o.name LIKE 'stp[_]MailTriage%' OR o.name LIKE 'fn[_]GmailClient%'
       OR o.name LIKE 'vw[_]GmailClient%' OR o.name = 'fn_IsoDate_IsValid');
IF @sql <> N'' EXEC (@sql);
GO
DECLARE @rows BIGINT = 0, @n BIGINT, @t SYSNAME, @count NVARCHAR(MAX);
DECLARE c CURSOR LOCAL FAST_FORWARD FOR
    SELECT name FROM sys.tables
    WHERE (name LIKE 'GmailClient%' OR name LIKE 'MailTriageRule%') AND name NOT LIKE '%[_]LOG';
OPEN c; FETCH NEXT FROM c INTO @t;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @count = N'SELECT @n = COUNT_BIG(*) FROM dbo.' + QUOTENAME(@t);
    EXEC sp_executesql @count, N'@n BIGINT OUTPUT', @n = @n OUTPUT;
    SET @rows = @rows + @n;
    FETCH NEXT FROM c INTO @t;
END
CLOSE c; DEALLOCATE c;
IF @rows > 0
    PRINT 'Story 5654: the Email Client tables hold ' + CAST(@rows AS VARCHAR(20)) + ' row(s), so they were kept.';
ELSE
BEGIN
    DECLARE @sql NVARCHAR(MAX) = N'';
    SELECT @sql = @sql + N'ALTER TABLE dbo.' + QUOTENAME(OBJECT_NAME(fk.parent_object_id))
                + N' DROP CONSTRAINT ' + QUOTENAME(fk.name) + N'; '
    FROM sys.foreign_keys fk
    WHERE OBJECT_NAME(fk.referenced_object_id) LIKE 'GmailClient%' OR OBJECT_NAME(fk.referenced_object_id) LIKE 'MailTriageRule%';
    SELECT @sql = @sql + N'DROP TABLE dbo.' + QUOTENAME(name) + N'; '
    FROM sys.tables WHERE name LIKE 'GmailClient%' OR name LIKE 'MailTriageRule%';
    IF @sql <> N'' EXEC (@sql);
END
GO
-- The menu no longer has the Email Client; a Quick Launch tile pointing at it would open nothing.
IF OBJECT_ID('dbo.QuickLaunch') IS NOT NULL
    DELETE FROM dbo.QuickLaunch WHERE Url LIKE '%/gmail-client/%';
GO

-- ---- Questions and Decisions (Story 5695, 2026-11-04) ----
-- The Solutions upgrade Tony asked for in Echo first ("for echo only ... I will test drive that and then we
-- can consider Leonardo Solutions"). Named the way Leonardo would name them, so they can be carried back.
--
--   SolutionQuestion   something the solution needs answered. Open until a decision answers it (or it is
--                      answered by hand, or dropped). AnsweredBySolutionDecisionID names the decision.
--   SolutionDecision   what was decided: a title, the context, the options weighed and the outcome, with a
--                      status (proposed, accepted, superseded). A changed mind is a NEW decision that
--                      supersedes the old one (SupersededBySolutionDecisionID), never an edit of the outcome.
--                      SolutionLogID is the journal entry that records it -- written with it in the same
--                      transaction, or the entry it was made from.
--
-- Both are linkable records (kinds 'question' and 'decision', below), so a decision is linked to the
-- questions it answers and the items it settles. No foreign keys, like the rest of the Solutions family:
-- stp_Solution_Delete and the two delete procs clean up. Each has a _LOG twin kept by its triggers.
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'SolutionQuestion')
BEGIN
    CREATE TABLE dbo.SolutionQuestion (
        SolutionQuestionID           INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SolutionQuestion PRIMARY KEY CLUSTERED,
        SolutionID                   INT            NOT NULL,
        QuestionText                 NVARCHAR(800)  NOT NULL,
        QuestionDetail               NVARCHAR(MAX)  NULL,
        StatusCode                   VARCHAR(20)    NOT NULL CONSTRAINT DF_SolutionQuestion_StatusCode DEFAULT ('open'),
        AskedByMemberID              INT            NULL,
        OwnerMemberID                INT            NULL,      -- who should answer it
        AnsweredBySolutionDecisionID INT            NULL,
        AnsweredDate                 DATETIME       NULL,
        SolutionLogID                INT            NULL,      -- the journal entry it was made from, if any
        ModifiedBy                   VARCHAR(20)    NULL,
        CreatedDate                  DATETIME       NOT NULL CONSTRAINT DF_SolutionQuestion_CreatedDate DEFAULT (GETDATE()),
        ModifiedDate                 DATETIME       NULL,
        CONSTRAINT CK_SolutionQuestion_StatusCode CHECK (StatusCode IN ('open', 'answered', 'dropped'))
    );
END;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_SolutionQuestion_Solution' AND object_id = OBJECT_ID('dbo.SolutionQuestion'))
    CREATE INDEX IX_SolutionQuestion_Solution ON dbo.SolutionQuestion (SolutionID, StatusCode);
GO
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'SolutionDecision')
BEGIN
    CREATE TABLE dbo.SolutionDecision (
        SolutionDecisionID             INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SolutionDecision PRIMARY KEY CLUSTERED,
        SolutionID                     INT            NOT NULL,
        DecisionTitle                  NVARCHAR(400)  NOT NULL,
        Context                        NVARCHAR(MAX)  NULL,    -- why it came up
        OptionsText                    NVARCHAR(MAX)  NULL,    -- what was weighed
        Outcome                        NVARCHAR(MAX)  NULL,    -- what was decided
        StatusCode                     VARCHAR(20)    NOT NULL CONSTRAINT DF_SolutionDecision_StatusCode DEFAULT ('accepted'),
        SupersededBySolutionDecisionID INT            NULL,
        DecidedDate                    DATETIME       NULL,
        SolutionLogID                  INT            NULL,    -- the journal entry that records it
        DecidedByMemberID              INT            NULL,
        ModifiedBy                     VARCHAR(20)    NULL,
        CreatedDate                    DATETIME       NOT NULL CONSTRAINT DF_SolutionDecision_CreatedDate DEFAULT (GETDATE()),
        ModifiedDate                   DATETIME       NULL,
        CONSTRAINT CK_SolutionDecision_StatusCode CHECK (StatusCode IN ('proposed', 'accepted', 'superseded'))
    );
END;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_SolutionDecision_Solution' AND object_id = OBJECT_ID('dbo.SolutionDecision'))
    CREATE INDEX IX_SolutionDecision_Solution ON dbo.SolutionDecision (SolutionID, StatusCode);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_SolutionDecision_Log' AND object_id = OBJECT_ID('dbo.SolutionDecision'))
    CREATE INDEX IX_SolutionDecision_Log ON dbo.SolutionDecision (SolutionLogID);
GO
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'SolutionQuestion_LOG')
BEGIN
    CREATE TABLE dbo.SolutionQuestion_LOG (
        SolutionQuestion_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SolutionQuestion_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_SolutionQuestion_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_SolutionQuestion_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        SolutionQuestionID INT NULL, SolutionID INT NULL, QuestionText NVARCHAR(800) NULL, QuestionDetail NVARCHAR(MAX) NULL,
        StatusCode VARCHAR(20) NULL, AskedByMemberID INT NULL, OwnerMemberID INT NULL, AnsweredBySolutionDecisionID INT NULL,
        AnsweredDate DATETIME NULL, SolutionLogID INT NULL, ModifiedBy VARCHAR(20) NULL, CreatedDate DATETIME NULL, ModifiedDate DATETIME NULL
    );
END;
GO
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'SolutionDecision_LOG')
BEGIN
    CREATE TABLE dbo.SolutionDecision_LOG (
        SolutionDecision_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SolutionDecision_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_SolutionDecision_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_SolutionDecision_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        SolutionDecisionID INT NULL, SolutionID INT NULL, DecisionTitle NVARCHAR(400) NULL, Context NVARCHAR(MAX) NULL,
        OptionsText NVARCHAR(MAX) NULL, Outcome NVARCHAR(MAX) NULL, StatusCode VARCHAR(20) NULL,
        SupersededBySolutionDecisionID INT NULL, DecidedDate DATETIME NULL, SolutionLogID INT NULL, DecidedByMemberID INT NULL,
        ModifiedBy VARCHAR(20) NULL, CreatedDate DATETIME NULL, ModifiedDate DATETIME NULL
    );
END;
GO
-- Story 7054 (Echo, Story 5653): decision records in the ADR style (from Rex's proposal, 2026-12-10). A number per
-- solution, shown D-n and never used twice; Consequences (what gets easier, what gets harder, what it sets in motion);
-- Amendments, appended once a decision's words are locked; and two more statuses -- rejected (a "no" worth keeping
-- so it is not argued again) and deprecated (no longer applies, nothing replaces it). Run again, it changes nothing.
IF COL_LENGTH('dbo.SolutionDecision', 'DecisionNumber') IS NULL ALTER TABLE dbo.SolutionDecision ADD DecisionNumber INT NULL;
GO
IF COL_LENGTH('dbo.SolutionDecision', 'Consequences') IS NULL ALTER TABLE dbo.SolutionDecision ADD Consequences NVARCHAR(MAX) NULL;
GO
IF COL_LENGTH('dbo.SolutionDecision', 'Amendments') IS NULL ALTER TABLE dbo.SolutionDecision ADD Amendments NVARCHAR(MAX) NULL;
GO
IF COL_LENGTH('dbo.SolutionDecision_LOG', 'DecisionNumber') IS NULL ALTER TABLE dbo.SolutionDecision_LOG ADD DecisionNumber INT NULL;
GO
IF COL_LENGTH('dbo.SolutionDecision_LOG', 'Consequences') IS NULL ALTER TABLE dbo.SolutionDecision_LOG ADD Consequences NVARCHAR(MAX) NULL;
GO
IF COL_LENGTH('dbo.SolutionDecision_LOG', 'Amendments') IS NULL ALTER TABLE dbo.SolutionDecision_LOG ADD Amendments NVARCHAR(MAX) NULL;
GO
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_SolutionDecision_StatusCode' AND definition NOT LIKE '%deprecated%')
    ALTER TABLE dbo.SolutionDecision DROP CONSTRAINT CK_SolutionDecision_StatusCode;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_SolutionDecision_StatusCode')
    ALTER TABLE dbo.SolutionDecision ADD CONSTRAINT CK_SolutionDecision_StatusCode
        CHECK (StatusCode IN ('proposed', 'accepted', 'rejected', 'deprecated', 'superseded'));
GO
-- The decisions already recorded get their numbers in the order they were decided, after any number the solution
-- already uses. Only rows with no number are touched.
IF EXISTS (SELECT 1 FROM dbo.SolutionDecision WHERE DecisionNumber IS NULL)
BEGIN
    ;WITH Unnumbered AS (
        SELECT d.SolutionDecisionID,
               ROW_NUMBER() OVER (PARTITION BY d.SolutionID ORDER BY ISNULL(d.DecidedDate, d.CreatedDate), d.SolutionDecisionID) AS Rn,
               ISNULL((SELECT MAX(x.DecisionNumber) FROM dbo.SolutionDecision x WHERE x.SolutionID = d.SolutionID), 0) AS Base
        FROM   dbo.SolutionDecision d
        WHERE  d.DecisionNumber IS NULL
    )
    UPDATE d SET DecisionNumber = u.Base + u.Rn
    FROM   dbo.SolutionDecision d JOIN Unnumbered u ON u.SolutionDecisionID = d.SolutionDecisionID;
END;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_SolutionDecision_Number' AND object_id = OBJECT_ID('dbo.SolutionDecision'))
    CREATE INDEX IX_SolutionDecision_Number ON dbo.SolutionDecision (SolutionID, DecisionNumber);
GO
-- A link may now also join a question or a decision. The CHECKs that came with SolutionLink (Leonardo
-- 2026-11-02) name six kinds; they are put back with eight. Run again, it finds them already widened.
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_SolutionLink_FromKind' AND definition NOT LIKE '%decision%')
    ALTER TABLE dbo.SolutionLink DROP CONSTRAINT CK_SolutionLink_FromKind;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_SolutionLink_FromKind') AND OBJECT_ID('dbo.SolutionLink') IS NOT NULL
    ALTER TABLE dbo.SolutionLink ADD CONSTRAINT CK_SolutionLink_FromKind
        CHECK (FromKind IN ('item', 'note', 'log', 'file', 'term', 'topic', 'question', 'decision'));
GO
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_SolutionLink_ToKind' AND definition NOT LIKE '%decision%')
    ALTER TABLE dbo.SolutionLink DROP CONSTRAINT CK_SolutionLink_ToKind;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_SolutionLink_ToKind') AND OBJECT_ID('dbo.SolutionLink') IS NOT NULL
    ALTER TABLE dbo.SolutionLink ADD CONSTRAINT CK_SolutionLink_ToKind
        CHECK (ToKind IN ('item', 'note', 'log', 'file', 'term', 'topic', 'question', 'decision'));
GO

-- ---- Kinds of topic, and what an item waits on (Story 5695 Release 3, 2026-11-04) ----
-- From the deep review of 11/02: "The thing being worked has no home in the tool" (chapters and characters of a
-- book, the accounts of a debt, a program's environments), "a premise change was applied by hand" (the dead 837
-- path, pasted into 20 items), and "Tags you can search across everything, OneNote style".
--
-- A topic now has a KIND:
--   subject     a subject that runs across the solution ("Charset") -- what every topic was until now
--   tag         a flag put on records ("Important", "Risk", "Idea", "Parking lot")
--   part        a part of what the solution is made of -- the spine: a chapter, a character, an account, an
--               environment. It has a type (SolutionTopicType, per solution: Chapter, Character ...), a status,
--               an optional number (words, a balance ...) and an order within its type.
--   assumption  something the plan rests on ("The 837 submit path is live"). AssumptionHolds 1 = it holds,
--               0 = proved false. Marking it false is the PREMISE SWITCH: it shows the open items linked to it and
--               cancels the chosen ones in one act, with one reason.
--
--   SolutionItemDependency   an item WAITS ON another item (direction matters, so it is not a link). Both items
--                            are in one solution. An item cannot wait on itself, and a wait cannot go round in a
--                            circle (stp_SolutionItemDependency_Save refuses).
IF COL_LENGTH('dbo.SolutionTopic', 'TopicKindCode') IS NULL
    ALTER TABLE dbo.SolutionTopic ADD TopicKindCode VARCHAR(20) NOT NULL CONSTRAINT DF_SolutionTopic_TopicKindCode DEFAULT ('subject');
GO
IF COL_LENGTH('dbo.SolutionTopic', 'SolutionTopicTypeID') IS NULL ALTER TABLE dbo.SolutionTopic ADD SolutionTopicTypeID INT NULL;
IF COL_LENGTH('dbo.SolutionTopic', 'SolutionStatusID')    IS NULL ALTER TABLE dbo.SolutionTopic ADD SolutionStatusID INT NULL;
IF COL_LENGTH('dbo.SolutionTopic', 'FigureValue')         IS NULL ALTER TABLE dbo.SolutionTopic ADD FigureValue DECIMAL(18, 2) NULL;
IF COL_LENGTH('dbo.SolutionTopic', 'AssumptionHolds')     IS NULL ALTER TABLE dbo.SolutionTopic ADD AssumptionHolds BIT NULL;
GO
IF COL_LENGTH('dbo.SolutionTopic', 'SortOrder') IS NULL
    ALTER TABLE dbo.SolutionTopic ADD SortOrder INT NOT NULL CONSTRAINT DF_SolutionTopic_SortOrder DEFAULT (0);
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_SolutionTopic_TopicKindCode')
    ALTER TABLE dbo.SolutionTopic ADD CONSTRAINT CK_SolutionTopic_TopicKindCode CHECK (TopicKindCode IN ('subject', 'tag', 'part', 'assumption'));
GO
IF COL_LENGTH('dbo.SolutionTopic_LOG', 'TopicKindCode') IS NULL
    ALTER TABLE dbo.SolutionTopic_LOG ADD TopicKindCode VARCHAR(20) NULL, SolutionTopicTypeID INT NULL, SolutionStatusID INT NULL,
                                          FigureValue DECIMAL(18, 2) NULL, AssumptionHolds BIT NULL, SortOrder INT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'SolutionTopicType')
BEGIN
    CREATE TABLE dbo.SolutionTopicType (
        SolutionTopicTypeID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SolutionTopicType PRIMARY KEY CLUSTERED,
        SolutionID          INT           NOT NULL,
        TypeName            NVARCHAR(100) NOT NULL,     -- Chapter, Character, Account, Environment ...
        NormalizedName      NVARCHAR(100) NOT NULL,
        FigureLabel         NVARCHAR(40)  NULL,         -- what a part's number counts: words, dollars ...
        SortOrder           INT           NOT NULL CONSTRAINT DF_SolutionTopicType_SortOrder DEFAULT (0),
        CreatedDate         DATETIME      NOT NULL CONSTRAINT DF_SolutionTopicType_CreatedDate DEFAULT (GETDATE()),
        ModifiedDate        DATETIME      NULL
    );
END;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_SolutionTopicType_Name' AND object_id = OBJECT_ID('dbo.SolutionTopicType'))
    CREATE UNIQUE INDEX UX_SolutionTopicType_Name ON dbo.SolutionTopicType (SolutionID, NormalizedName);
GO
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'SolutionTopicType_LOG')
BEGIN
    CREATE TABLE dbo.SolutionTopicType_LOG (
        SolutionTopicType_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SolutionTopicType_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_SolutionTopicType_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_SolutionTopicType_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        SolutionTopicTypeID INT NULL, SolutionID INT NULL, TypeName NVARCHAR(100) NULL, NormalizedName NVARCHAR(100) NULL,
        FigureLabel NVARCHAR(40) NULL, SortOrder INT NULL, CreatedDate DATETIME NULL, ModifiedDate DATETIME NULL
    );
END;
GO
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'SolutionItemDependency')
BEGIN
    CREATE TABLE dbo.SolutionItemDependency (
        SolutionItemDependencyID      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SolutionItemDependency PRIMARY KEY CLUSTERED,
        SolutionProjectItemID         INT      NOT NULL,     -- the item that waits
        DependsOnSolutionProjectItemID INT     NOT NULL,     -- what it waits on
        CreatedByMemberID             INT      NULL,
        CreatedDate                   DATETIME NOT NULL CONSTRAINT DF_SolutionItemDependency_CreatedDate DEFAULT (GETDATE())
    );
END;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_SolutionItemDependency_Pair' AND object_id = OBJECT_ID('dbo.SolutionItemDependency'))
    CREATE UNIQUE INDEX UX_SolutionItemDependency_Pair ON dbo.SolutionItemDependency (SolutionProjectItemID, DependsOnSolutionProjectItemID);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_SolutionItemDependency_On' AND object_id = OBJECT_ID('dbo.SolutionItemDependency'))
    CREATE INDEX IX_SolutionItemDependency_On ON dbo.SolutionItemDependency (DependsOnSolutionProjectItemID);
GO
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'SolutionItemDependency_LOG')
BEGIN
    CREATE TABLE dbo.SolutionItemDependency_LOG (
        SolutionItemDependency_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SolutionItemDependency_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_SolutionItemDependency_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_SolutionItemDependency_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        SolutionItemDependencyID INT NULL, SolutionProjectItemID INT NULL, DependsOnSolutionProjectItemID INT NULL,
        CreatedByMemberID INT NULL, CreatedDate DATETIME NULL
    );
END;
GO

-- ---- Where I left off (Story 5695 Release 4, 2026-11-04) ----
-- A member's note to themself for the next time they open the solution ("Next time, start with ..."),
-- kept on their visit row. From the deep review: the Status note, Felix Next Steps and the weekly HTML logs
-- "are all people doing this by hand". One note per member per solution; writing a new one replaces it.
IF COL_LENGTH('dbo.SolutionMemberVisit', 'PartingNote') IS NULL
    ALTER TABLE dbo.SolutionMemberVisit ADD PartingNote NVARCHAR(1000) NULL, PartingNoteDate DATETIME NULL;
GO
IF COL_LENGTH('dbo.SolutionMemberVisit_LOG', 'PartingNote') IS NULL
    ALTER TABLE dbo.SolutionMemberVisit_LOG ADD PartingNote NVARCHAR(1000) NULL, PartingNoteDate DATETIME NULL;
GO

-- ==== Story 5695 Release 5 (2026-11-04): promotions, file versions, saved views ====

-- ---- Promote anything ----
-- A record made FROM another one (a message into an item, a note into an item, an item into a note, a log
-- entry into an item or a note ...). One row per promotion: it refuses a second promotion of the same
-- source into the same kind, and says where a record came from even when the source is a message (a thread
-- message cannot be linked, links join solution records only).
IF OBJECT_ID('dbo.SolutionPromotion') IS NULL
BEGIN
    CREATE TABLE dbo.SolutionPromotion (
        SolutionPromotionID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SolutionPromotion PRIMARY KEY CLUSTERED,
        SolutionID          INT         NOT NULL,
        SourceKind          VARCHAR(10) NOT NULL,     -- item | note | log | message
        SourceID            INT         NOT NULL,     -- for a message: its ConversationMessageID
        TargetKind          VARCHAR(10) NOT NULL,     -- item | note | question | decision
        TargetID            INT         NOT NULL,
        PromotedByMemberID  INT         NULL,
        CreatedDate         DATETIME    NOT NULL CONSTRAINT DF_SolutionPromotion_CreatedDate DEFAULT (GETDATE()),
        CONSTRAINT CK_SolutionPromotion_Kinds CHECK (SourceKind IN ('item', 'note', 'log', 'message')
                                                 AND TargetKind IN ('item', 'note', 'question', 'decision'))
    );
END;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_SolutionPromotion_Source' AND object_id = OBJECT_ID('dbo.SolutionPromotion'))
    CREATE UNIQUE INDEX UX_SolutionPromotion_Source ON dbo.SolutionPromotion (SourceKind, SourceID, TargetKind);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_SolutionPromotion_Target' AND object_id = OBJECT_ID('dbo.SolutionPromotion'))
    CREATE INDEX IX_SolutionPromotion_Target ON dbo.SolutionPromotion (TargetKind, TargetID);
GO
IF OBJECT_ID('dbo.SolutionPromotion_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.SolutionPromotion_LOG (
        SolutionPromotion_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SolutionPromotion_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_SolutionPromotion_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_SolutionPromotion_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        SolutionPromotionID INT NULL, SolutionID INT NULL, SourceKind VARCHAR(10) NULL, SourceID INT NULL,
        TargetKind VARCHAR(10) NULL, TargetID INT NULL, PromotedByMemberID INT NULL, CreatedDate DATETIME NULL
    );
END;
GO

-- ---- File versions ----
-- "New version" on a file keeps the file's row (its links, its title, where it is filed) and puts the bytes
-- it had into a version row. The old bytes stay on disk, beside the new ones.
IF OBJECT_ID('dbo.SolutionFileVersion') IS NULL
BEGIN
    CREATE TABLE dbo.SolutionFileVersion (
        SolutionFileVersionID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SolutionFileVersion PRIMARY KEY CLUSTERED,
        SolutionFileID        INT            NOT NULL,
        VersionNumber         INT            NOT NULL,     -- 1 = the first upload
        OriginalFileName      NVARCHAR(300)  NULL,
        StoredFileName        NVARCHAR(400)  NULL,
        ContentType           NVARCHAR(200)  NULL,
        FileSizeBytes         BIGINT         NULL,
        ChangeNote            NVARCHAR(500)  NULL,         -- what the version AFTER this one changed
        UploadedByMemberID    INT            NULL,
        UploadedDate          DATETIME       NULL,         -- when these bytes were uploaded
        CreatedDate           DATETIME       NOT NULL CONSTRAINT DF_SolutionFileVersion_CreatedDate DEFAULT (GETDATE())
    );
END;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_SolutionFileVersion_Number' AND object_id = OBJECT_ID('dbo.SolutionFileVersion'))
    CREATE UNIQUE INDEX UX_SolutionFileVersion_Number ON dbo.SolutionFileVersion (SolutionFileID, VersionNumber);
GO
IF OBJECT_ID('dbo.SolutionFileVersion_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.SolutionFileVersion_LOG (
        SolutionFileVersion_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SolutionFileVersion_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_SolutionFileVersion_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_SolutionFileVersion_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        SolutionFileVersionID INT NULL, SolutionFileID INT NULL, VersionNumber INT NULL, OriginalFileName NVARCHAR(300) NULL,
        StoredFileName NVARCHAR(400) NULL, ContentType NVARCHAR(200) NULL, FileSizeBytes BIGINT NULL, ChangeNote NVARCHAR(500) NULL,
        UploadedByMemberID INT NULL, UploadedDate DATETIME NULL, CreatedDate DATETIME NULL
    );
END;
GO
-- The version number the file's CURRENT bytes are: 1 until a new version is uploaded.
IF COL_LENGTH('dbo.SolutionFile', 'CurrentVersionNumber') IS NULL
    ALTER TABLE dbo.SolutionFile ADD CurrentVersionNumber INT NOT NULL CONSTRAINT DF_SolutionFile_CurrentVersionNumber DEFAULT (1);
GO
IF COL_LENGTH('dbo.SolutionFile_LOG', 'CurrentVersionNumber') IS NULL
    ALTER TABLE dbo.SolutionFile_LOG ADD CurrentVersionNumber INT NULL;
GO

-- ---- Saved views ----
-- A member's named view of a tab: its filters, kept so "my open items in Submit path" is one tap. Each member
-- has their own; ScopeCode says which tab (items for now).
IF OBJECT_ID('dbo.SolutionSavedView') IS NULL
BEGIN
    CREATE TABLE dbo.SolutionSavedView (
        SolutionSavedViewID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SolutionSavedView PRIMARY KEY CLUSTERED,
        SolutionID          INT            NOT NULL,
        SolutionMemberID    INT            NOT NULL,
        ScopeCode           VARCHAR(20)    NOT NULL,     -- items
        ViewName            NVARCHAR(100)  NOT NULL,
        NormalizedName      NVARCHAR(100)  NOT NULL,
        FilterJson          NVARCHAR(2000) NOT NULL,
        SortOrder           INT            NOT NULL CONSTRAINT DF_SolutionSavedView_SortOrder DEFAULT (0),
        CreatedDate         DATETIME       NOT NULL CONSTRAINT DF_SolutionSavedView_CreatedDate DEFAULT (GETDATE()),
        ModifiedDate        DATETIME       NULL
    );
END;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_SolutionSavedView_Name' AND object_id = OBJECT_ID('dbo.SolutionSavedView'))
    CREATE UNIQUE INDEX UX_SolutionSavedView_Name ON dbo.SolutionSavedView (SolutionID, SolutionMemberID, ScopeCode, NormalizedName);
GO
IF OBJECT_ID('dbo.SolutionSavedView_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.SolutionSavedView_LOG (
        SolutionSavedView_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_SolutionSavedView_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_SolutionSavedView_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_SolutionSavedView_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        SolutionSavedViewID INT NULL, SolutionID INT NULL, SolutionMemberID INT NULL, ScopeCode VARCHAR(20) NULL,
        ViewName NVARCHAR(100) NULL, NormalizedName NVARCHAR(100) NULL, FilterJson NVARCHAR(2000) NULL, SortOrder INT NULL,
        CreatedDate DATETIME NULL, ModifiedDate DATETIME NULL
    );
END;
GO

-- ---- Story 5653 (2026-11-06): Reviewed, QA and Automated on every item and sub-item ----
-- Tony: "new checkboxes ... for each item and sub item ... Reviewed, QA (triple check ... pass / fail / not done)",
-- then "Add automated ... checked, unchecked, or the won't do". Each box has three states; NULL is the empty box.
--   ReviewedCode   NULL = not done, 'pass', 'fail'
--   QaCode         NULL = not done, 'pass', 'fail'
--   AutomatedCode  NULL = not done, 'done', 'wontdo' (dealt with: it will not be automated)
-- Nullable with no default, so an export made before these columns imports unchanged.
IF COL_LENGTH('dbo.SolutionProjectItem', 'ReviewedCode')  IS NULL ALTER TABLE dbo.SolutionProjectItem ADD ReviewedCode  VARCHAR(10) NULL;
IF COL_LENGTH('dbo.SolutionProjectItem', 'QaCode')        IS NULL ALTER TABLE dbo.SolutionProjectItem ADD QaCode        VARCHAR(10) NULL;
IF COL_LENGTH('dbo.SolutionProjectItem', 'AutomatedCode') IS NULL ALTER TABLE dbo.SolutionProjectItem ADD AutomatedCode VARCHAR(10) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_SolutionProjectItem_ReviewedCode')
    ALTER TABLE dbo.SolutionProjectItem ADD CONSTRAINT CK_SolutionProjectItem_ReviewedCode CHECK (ReviewedCode IN ('pass', 'fail'));
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_SolutionProjectItem_QaCode')
    ALTER TABLE dbo.SolutionProjectItem ADD CONSTRAINT CK_SolutionProjectItem_QaCode CHECK (QaCode IN ('pass', 'fail'));
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_SolutionProjectItem_AutomatedCode')
    ALTER TABLE dbo.SolutionProjectItem ADD CONSTRAINT CK_SolutionProjectItem_AutomatedCode CHECK (AutomatedCode IN ('done', 'wontdo'));
GO
IF COL_LENGTH('dbo.SolutionProjectItem_LOG', 'ReviewedCode') IS NULL
    ALTER TABLE dbo.SolutionProjectItem_LOG ADD ReviewedCode VARCHAR(10) NULL, QaCode VARCHAR(10) NULL, AutomatedCode VARCHAR(10) NULL;
GO

-- ---- Story 6852 (2026-11-25): Daily Work -- a quick log of what I did at work ----
-- Tony: "Super easy to use ... I need to be able to fill in the least number of fields possible and it
-- still work. I don't want logging work to become a task unto itself." Only WorkDone is required; the
-- date and time fill themselves. Leonardo's 2008 DailyWork tables are a different shape, so these
-- carry names of their own (DailyWorkEntry ...) and the drift tool never pairs them.
--   Team              a team at work (lookup, + Add in place)
--   Contact           a person at work; TeamID is the team they belong to, learned from the entries
--   DailyWorkKind     what kind of work (Jira, support call, meeting ...; lookup, + Add in place)
--   DailyWorkEntry    one thing I did
--   DailyWorkEntryContact  who it was for (many)
--   DailyWorkEntryLink     Confluence (or any) links (many)
IF OBJECT_ID('dbo.Team') IS NULL
BEGIN
    CREATE TABLE dbo.Team (
        TeamID       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Team PRIMARY KEY CLUSTERED,
        TeamName     NVARCHAR(100) NOT NULL,
        IsActive     BIT      NOT NULL CONSTRAINT DF_Team_IsActive DEFAULT (1),
        CreatedDate  DATETIME NOT NULL CONSTRAINT DF_Team_CreatedDate DEFAULT (GETDATE()),
        ModifiedDate DATETIME NULL
    );
    CREATE UNIQUE INDEX UX_Team_TeamName ON dbo.Team (TeamName);
END;
GO
IF OBJECT_ID('dbo.Team_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.Team_LOG (
        Team_LOGID     INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Team_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_Team_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_Team_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        TeamID INT NULL, TeamName NVARCHAR(100) NULL, IsActive BIT NULL, CreatedDate DATETIME NULL, ModifiedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.Contact') IS NULL
BEGIN
    CREATE TABLE dbo.Contact (
        ContactID    INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Contact PRIMARY KEY CLUSTERED,
        ContactName  NVARCHAR(150) NOT NULL,
        TeamID       INT      NULL CONSTRAINT FK_Contact_Team REFERENCES dbo.Team (TeamID),
        IsActive     BIT      NOT NULL CONSTRAINT DF_Contact_IsActive DEFAULT (1),
        CreatedDate  DATETIME NOT NULL CONSTRAINT DF_Contact_CreatedDate DEFAULT (GETDATE()),
        ModifiedDate DATETIME NULL
    );
    CREATE UNIQUE INDEX UX_Contact_ContactName ON dbo.Contact (ContactName);
END;
GO
IF OBJECT_ID('dbo.Contact_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.Contact_LOG (
        Contact_LOGID  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Contact_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_Contact_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_Contact_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        ContactID INT NULL, ContactName NVARCHAR(150) NULL, TeamID INT NULL, IsActive BIT NULL, CreatedDate DATETIME NULL, ModifiedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.DailyWorkKind') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkKind (
        DailyWorkKindID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkKind PRIMARY KEY CLUSTERED,
        KindName     NVARCHAR(100) NOT NULL,
        IsActive     BIT      NOT NULL CONSTRAINT DF_DailyWorkKind_IsActive DEFAULT (1),
        CreatedDate  DATETIME NOT NULL CONSTRAINT DF_DailyWorkKind_CreatedDate DEFAULT (GETDATE()),
        ModifiedDate DATETIME NULL
    );
    CREATE UNIQUE INDEX UX_DailyWorkKind_KindName ON dbo.DailyWorkKind (KindName);
END;
GO
IF OBJECT_ID('dbo.DailyWorkKind_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkKind_LOG (
        DailyWorkKind_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkKind_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_DailyWorkKind_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_DailyWorkKind_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        DailyWorkKindID INT NULL, KindName NVARCHAR(100) NULL, IsActive BIT NULL, CreatedDate DATETIME NULL, ModifiedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.DailyWorkEntry') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkEntry (
        DailyWorkEntryID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkEntry PRIMARY KEY CLUSTERED,
        WorkDate         DATETIME       NOT NULL CONSTRAINT DF_DailyWorkEntry_WorkDate DEFAULT (GETDATE()),
        WorkDone         NVARCHAR(MAX)  NOT NULL,
        StoryRef         NVARCHAR(400)  NULL,
        TeamID           INT            NULL CONSTRAINT FK_DailyWorkEntry_Team REFERENCES dbo.Team (TeamID),
        DailyWorkKindID  INT            NULL CONSTRAINT FK_DailyWorkEntry_Kind REFERENCES dbo.DailyWorkKind (DailyWorkKindID),
        MinutesSpent     INT            NULL,
        IsFollowUp       BIT            NOT NULL CONSTRAINT DF_DailyWorkEntry_IsFollowUp DEFAULT (0),
        Notes            NVARCHAR(MAX)  NULL,
        CreatedBy        NVARCHAR(100)  NULL,
        CreatedDate      DATETIME       NOT NULL CONSTRAINT DF_DailyWorkEntry_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy       NVARCHAR(100)  NULL,
        ModifiedDate     DATETIME       NULL
    );
    CREATE INDEX IX_DailyWorkEntry_WorkDate ON dbo.DailyWorkEntry (WorkDate DESC);
END;
GO
IF OBJECT_ID('dbo.DailyWorkEntry_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkEntry_LOG (
        DailyWorkEntry_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkEntry_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_DailyWorkEntry_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_DailyWorkEntry_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        DailyWorkEntryID INT NULL, WorkDate DATETIME NULL, WorkDone NVARCHAR(MAX) NULL, StoryRef NVARCHAR(400) NULL,
        TeamID INT NULL, DailyWorkKindID INT NULL, MinutesSpent INT NULL, IsFollowUp BIT NULL, Notes NVARCHAR(MAX) NULL,
        CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL, ModifiedBy NVARCHAR(100) NULL, ModifiedDate DATETIME NULL
    );
END;
GO
-- Story 7093 (Story 5653): a story's Description has no length cap (Tony, 2026-12-14: "it will not allow a
-- description greater then 1000 characters. The descrition should be a varchar(max)"). Widens WorkDone and its
-- _LOG mirror where an earlier install made them NVARCHAR(1000). Widening keeps every row.
IF COL_LENGTH('dbo.DailyWorkEntry', 'WorkDone') = 2000 ALTER TABLE dbo.DailyWorkEntry ALTER COLUMN WorkDone NVARCHAR(MAX) NOT NULL;
IF COL_LENGTH('dbo.DailyWorkEntry_LOG', 'WorkDone') = 2000 ALTER TABLE dbo.DailyWorkEntry_LOG ALTER COLUMN WorkDone NVARCHAR(MAX) NULL;
GO
IF OBJECT_ID('dbo.DailyWorkEntryContact') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkEntryContact (
        DailyWorkEntryContactID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkEntryContact PRIMARY KEY CLUSTERED,
        DailyWorkEntryID INT NOT NULL CONSTRAINT FK_DailyWorkEntryContact_Entry REFERENCES dbo.DailyWorkEntry (DailyWorkEntryID),
        ContactID        INT NOT NULL CONSTRAINT FK_DailyWorkEntryContact_Contact REFERENCES dbo.Contact (ContactID),
        SortOrder        INT NOT NULL CONSTRAINT DF_DailyWorkEntryContact_SortOrder DEFAULT (0),
        CreatedDate      DATETIME NOT NULL CONSTRAINT DF_DailyWorkEntryContact_CreatedDate DEFAULT (GETDATE())
    );
    CREATE UNIQUE INDEX UX_DailyWorkEntryContact ON dbo.DailyWorkEntryContact (DailyWorkEntryID, ContactID);
    CREATE INDEX IX_DailyWorkEntryContact_Contact ON dbo.DailyWorkEntryContact (ContactID);
END;
GO
IF OBJECT_ID('dbo.DailyWorkEntryContact_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkEntryContact_LOG (
        DailyWorkEntryContact_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkEntryContact_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_DailyWorkEntryContact_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_DailyWorkEntryContact_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        DailyWorkEntryContactID INT NULL, DailyWorkEntryID INT NULL, ContactID INT NULL, SortOrder INT NULL, CreatedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.DailyWorkEntryLink') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkEntryLink (
        DailyWorkEntryLinkID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkEntryLink PRIMARY KEY CLUSTERED,
        DailyWorkEntryID INT NOT NULL CONSTRAINT FK_DailyWorkEntryLink_Entry REFERENCES dbo.DailyWorkEntry (DailyWorkEntryID),
        LinkUrl          NVARCHAR(1000) NOT NULL,
        SortOrder        INT NOT NULL CONSTRAINT DF_DailyWorkEntryLink_SortOrder DEFAULT (0),
        CreatedDate      DATETIME NOT NULL CONSTRAINT DF_DailyWorkEntryLink_CreatedDate DEFAULT (GETDATE())
    );
    CREATE INDEX IX_DailyWorkEntryLink_Entry ON dbo.DailyWorkEntryLink (DailyWorkEntryID);
END;
GO
IF OBJECT_ID('dbo.DailyWorkEntryLink_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkEntryLink_LOG (
        DailyWorkEntryLink_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkEntryLink_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_DailyWorkEntryLink_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_DailyWorkEntryLink_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        DailyWorkEntryLinkID INT NULL, DailyWorkEntryID INT NULL, LinkUrl NVARCHAR(1000) NULL, SortOrder INT NULL, CreatedDate DATETIME NULL
    );
END;
GO
-- ---- Story 6933 (2026-12-03): Daily Work entries get a short Title, shown when a row is rolled up ----
-- Nullable with no default: old entries keep none (the list shows the first line of WorkDone),
-- and an older export still imports.
IF COL_LENGTH('dbo.DailyWorkEntry', 'Title') IS NULL
    ALTER TABLE dbo.DailyWorkEntry ADD Title NVARCHAR(200) NULL;
GO
IF COL_LENGTH('dbo.DailyWorkEntry_LOG', 'Title') IS NULL
    ALTER TABLE dbo.DailyWorkEntry_LOG ADD Title NVARCHAR(200) NULL;
GO
-- ---- Story 6934 (2026-12-03): Daily Work stories hold many dated notes, and links get a name ----
-- Tony: "each entry needs spots for many notes, each with a date that applies to the note ... reviews
-- get many iterations over many days." The old single Notes column stays as it was (a safety copy);
-- seed.sql copies it once into each entry's first note.
IF OBJECT_ID('dbo.DailyWorkNote') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkNote (
        DailyWorkNoteID  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkNote PRIMARY KEY CLUSTERED,
        DailyWorkEntryID INT NOT NULL CONSTRAINT FK_DailyWorkNote_Entry REFERENCES dbo.DailyWorkEntry (DailyWorkEntryID),
        NoteDate         DATE           NOT NULL,
        NoteText         NVARCHAR(MAX)  NOT NULL,
        CreatedBy        NVARCHAR(100)  NULL,
        CreatedDate      DATETIME       NOT NULL CONSTRAINT DF_DailyWorkNote_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy       NVARCHAR(100)  NULL,
        ModifiedDate     DATETIME       NULL
    );
    CREATE INDEX IX_DailyWorkNote_Entry ON dbo.DailyWorkNote (DailyWorkEntryID, NoteDate);
    CREATE INDEX IX_DailyWorkNote_NoteDate ON dbo.DailyWorkNote (NoteDate) INCLUDE (DailyWorkEntryID);
END;
GO
IF OBJECT_ID('dbo.DailyWorkNote_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkNote_LOG (
        DailyWorkNote_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkNote_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_DailyWorkNote_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_DailyWorkNote_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        DailyWorkNoteID INT NULL, DailyWorkEntryID INT NULL, NoteDate DATE NULL, NoteText NVARCHAR(MAX) NULL,
        CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL, ModifiedBy NVARCHAR(100) NULL, ModifiedDate DATETIME NULL
    );
END;
GO
IF COL_LENGTH('dbo.DailyWorkEntryLink', 'LinkName') IS NULL
    ALTER TABLE dbo.DailyWorkEntryLink ADD LinkName NVARCHAR(200) NULL;
GO
IF COL_LENGTH('dbo.DailyWorkEntryLink_LOG', 'LinkName') IS NULL
    ALTER TABLE dbo.DailyWorkEntryLink_LOG ADD LinkName NVARCHAR(200) NULL;
GO
-- ---- Story 6936 (2026-12-04): a story holds a checklist; stories are numbered (W-142) and resolve ----
-- Tony: "like solutions have ... only it is story, which has list items as options. List items can have
-- sub items. This would allow me to not create a whole solution for each story." A story (DailyWorkEntry)
-- gets ResolvedDate / Resolution; its checklist is DailyWorkItem (ParentItemID nests them). Ticking an item
-- writes a dated "Done: <item>" note on the story (DailyWorkNote.DailyWorkItemID says which item, and the
-- item's DoneNoteID remembers that note so an untick takes it back). Notes written on an item are the
-- story's notes too.
IF COL_LENGTH('dbo.DailyWorkEntry', 'ResolvedDate') IS NULL
    ALTER TABLE dbo.DailyWorkEntry ADD ResolvedDate DATETIME NULL;
GO
IF COL_LENGTH('dbo.DailyWorkEntry', 'Resolution') IS NULL
    ALTER TABLE dbo.DailyWorkEntry ADD Resolution NVARCHAR(400) NULL;
GO
IF COL_LENGTH('dbo.DailyWorkEntry_LOG', 'ResolvedDate') IS NULL
    ALTER TABLE dbo.DailyWorkEntry_LOG ADD ResolvedDate DATETIME NULL;
GO
IF COL_LENGTH('dbo.DailyWorkEntry_LOG', 'Resolution') IS NULL
    ALTER TABLE dbo.DailyWorkEntry_LOG ADD Resolution NVARCHAR(400) NULL;
GO
IF OBJECT_ID('dbo.DailyWorkItem') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkItem (
        DailyWorkItemID  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkItem PRIMARY KEY CLUSTERED,
        DailyWorkEntryID INT NOT NULL CONSTRAINT FK_DailyWorkItem_Entry REFERENCES dbo.DailyWorkEntry (DailyWorkEntryID),
        ParentItemID     INT NULL CONSTRAINT FK_DailyWorkItem_Parent REFERENCES dbo.DailyWorkItem (DailyWorkItemID),
        ItemTitle        NVARCHAR(300) NOT NULL,
        StatusCode       VARCHAR(10)   NOT NULL CONSTRAINT DF_DailyWorkItem_Status DEFAULT ('open')
                                       CONSTRAINT CK_DailyWorkItem_Status CHECK (StatusCode IN ('open', 'done', 'skipped')),
        DueDate          DATE          NULL,
        CompletedDate    DATETIME      NULL,
        DoneNoteID       INT           NULL,
        SortOrder        INT           NOT NULL CONSTRAINT DF_DailyWorkItem_SortOrder DEFAULT (0),
        CreatedBy        NVARCHAR(100) NULL,
        CreatedDate      DATETIME      NOT NULL CONSTRAINT DF_DailyWorkItem_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy       NVARCHAR(100) NULL,
        ModifiedDate     DATETIME      NULL
    );
    CREATE INDEX IX_DailyWorkItem_Entry ON dbo.DailyWorkItem (DailyWorkEntryID, ParentItemID, SortOrder);
END;
GO
IF OBJECT_ID('dbo.DailyWorkItem_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkItem_LOG (
        DailyWorkItem_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkItem_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_DailyWorkItem_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_DailyWorkItem_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        DailyWorkItemID INT NULL, DailyWorkEntryID INT NULL, ParentItemID INT NULL, ItemTitle NVARCHAR(300) NULL,
        StatusCode VARCHAR(10) NULL, DueDate DATE NULL, CompletedDate DATETIME NULL, DoneNoteID INT NULL, SortOrder INT NULL,
        CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL, ModifiedBy NVARCHAR(100) NULL, ModifiedDate DATETIME NULL
    );
END;
GO
IF COL_LENGTH('dbo.DailyWorkNote', 'DailyWorkItemID') IS NULL
    ALTER TABLE dbo.DailyWorkNote ADD DailyWorkItemID INT NULL CONSTRAINT FK_DailyWorkNote_Item REFERENCES dbo.DailyWorkItem (DailyWorkItemID);
GO
IF COL_LENGTH('dbo.DailyWorkNote_LOG', 'DailyWorkItemID') IS NULL
    ALTER TABLE dbo.DailyWorkNote_LOG ADD DailyWorkItemID INT NULL;
GO
-- ---- Story 6947 (2026-12-04): the To Do tab's standing order of open stories ----
-- Tony: "a tab ... that lets me sort stories and then tasks (items) within story ... so I can sequence
-- the order in which I need to address things on a given day." One running order (his choice): TodoRank,
-- lowest first; a story with no rank sorts after the ranked ones, newest first. Items keep their own
-- SortOrder (the checklist's Arrange).
IF COL_LENGTH('dbo.DailyWorkEntry', 'TodoRank') IS NULL
    ALTER TABLE dbo.DailyWorkEntry ADD TodoRank INT NULL;
GO
IF COL_LENGTH('dbo.DailyWorkEntry_LOG', 'TodoRank') IS NULL
    ALTER TABLE dbo.DailyWorkEntry_LOG ADD TodoRank INT NULL;
GO
-- ---- Story 7094 (2026-12-14): who a story is assigned to ----
-- Tony: "put an assignee dropdown, that defaults to Tony Burns, but is a picasso.js style where I can add any
-- assignee I want to it". A person is a contact, so the assignee is a ContactID (+ Add makes a new contact).
IF COL_LENGTH('dbo.DailyWorkEntry', 'AssigneeContactID') IS NULL
    ALTER TABLE dbo.DailyWorkEntry ADD AssigneeContactID INT NULL
        CONSTRAINT FK_DailyWorkEntry_Assignee REFERENCES dbo.Contact (ContactID);
GO
IF COL_LENGTH('dbo.DailyWorkEntry_LOG', 'AssigneeContactID') IS NULL
    ALTER TABLE dbo.DailyWorkEntry_LOG ADD AssigneeContactID INT NULL;
GO
-- ---- Story 6949 (2026-12-04): Daily Work items get what a Solutions item has, on Daily Work's own tables ----
-- Tony: "I want these features all in echo ... For each you can have notes, view modal, copy, etc." and, on
-- sharing Solutions' schema, "projects and stories are not the same thing and I do not want those to share
-- schema." So DailyWorkItem grows its own columns: a Markdown detail, a priority (1 highest .. 5 lowest, 3 normal),
-- an assignee (a person = a ContactID, house rule), the Reviewed / QA / Automated checks, and the two working
-- statuses Solutions has (In progress, Blocked). 'open' stays the code for Not started.
IF COL_LENGTH('dbo.DailyWorkItem', 'ItemDetail') IS NULL
    ALTER TABLE dbo.DailyWorkItem ADD ItemDetail NVARCHAR(MAX) NULL;
GO
IF COL_LENGTH('dbo.DailyWorkItem', 'Priority') IS NULL
    ALTER TABLE dbo.DailyWorkItem ADD Priority INT NOT NULL CONSTRAINT DF_DailyWorkItem_Priority DEFAULT (3)
        CONSTRAINT CK_DailyWorkItem_Priority CHECK (Priority BETWEEN 1 AND 5);
GO
IF COL_LENGTH('dbo.DailyWorkItem', 'AssigneeContactID') IS NULL
    ALTER TABLE dbo.DailyWorkItem ADD AssigneeContactID INT NULL CONSTRAINT FK_DailyWorkItem_Assignee REFERENCES dbo.Contact (ContactID);
GO
IF COL_LENGTH('dbo.DailyWorkItem', 'ReviewedCode') IS NULL
    ALTER TABLE dbo.DailyWorkItem ADD ReviewedCode VARCHAR(10) NULL CONSTRAINT CK_DailyWorkItem_Reviewed CHECK (ReviewedCode IN ('pass', 'fail'));
GO
IF COL_LENGTH('dbo.DailyWorkItem', 'QaCode') IS NULL
    ALTER TABLE dbo.DailyWorkItem ADD QaCode VARCHAR(10) NULL CONSTRAINT CK_DailyWorkItem_Qa CHECK (QaCode IN ('pass', 'fail'));
GO
IF COL_LENGTH('dbo.DailyWorkItem', 'AutomatedCode') IS NULL
    ALTER TABLE dbo.DailyWorkItem ADD AutomatedCode VARCHAR(10) NULL CONSTRAINT CK_DailyWorkItem_Automated CHECK (AutomatedCode IN ('done', 'wontdo'));
GO
-- The status check widens to the five statuses (no row changes: every old code is still allowed).
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_DailyWorkItem_Status'
           AND definition NOT LIKE '%inprogress%')
BEGIN
    ALTER TABLE dbo.DailyWorkItem DROP CONSTRAINT CK_DailyWorkItem_Status;
    ALTER TABLE dbo.DailyWorkItem ADD CONSTRAINT CK_DailyWorkItem_Status CHECK (StatusCode IN ('open', 'inprogress', 'blocked', 'done', 'skipped'));
END;
GO
IF COL_LENGTH('dbo.DailyWorkItem_LOG', 'ItemDetail') IS NULL
    ALTER TABLE dbo.DailyWorkItem_LOG ADD ItemDetail NVARCHAR(MAX) NULL, Priority INT NULL, AssigneeContactID INT NULL,
        ReviewedCode VARCHAR(10) NULL, QaCode VARCHAR(10) NULL, AutomatedCode VARCHAR(10) NULL;
GO

-- ---- Story 6949 (2026-12-04): a note has a label, its rolled-up line ----
-- Tony: "Notes need a label and then rollup to just the label ... If I leave the label field blank, it should
-- just default to the first line of the note." NULL = no label of its own: the page shows the first line.
IF COL_LENGTH('dbo.DailyWorkNote', 'NoteLabel') IS NULL
    ALTER TABLE dbo.DailyWorkNote ADD NoteLabel NVARCHAR(200) NULL;
GO
IF COL_LENGTH('dbo.DailyWorkNote_LOG', 'NoteLabel') IS NULL
    ALTER TABLE dbo.DailyWorkNote_LOG ADD NoteLabel NVARCHAR(200) NULL;
GO

-- ---- Story 6949 (2026-12-04): a story's Files tab, with everything Solutions' Files tab has ----
-- Tony: "We need a files tab also, much like solutions has, with the same features." Its own tables, never
-- Solutions' (SolutionFile / FileCategory): DailyWorkFile (the file, its current bytes), DailyWorkFileVersion
-- (the earlier bytes), DailyWorkFileFiling (category or Staging, Important, document date) and
-- DailyWorkFileCategory (Daily Work's own category list). Tony: "We will need a place to save the files, so
-- this should be configurable." -- the folder is a setting (DailyWorkSetting, key 'FilesFolder'), and every
-- file and version records the folder its bytes went to (StoredFolder), so a changed folder never orphans one.
IF OBJECT_ID('dbo.DailyWorkFileCategory') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkFileCategory (
        DailyWorkFileCategoryID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkFileCategory PRIMARY KEY CLUSTERED,
        CategoryName  NVARCHAR(100) NOT NULL,
        ColorHex      VARCHAR(7)    NULL,
        SortOrder     INT           NOT NULL CONSTRAINT DF_DailyWorkFileCategory_SortOrder DEFAULT (0),
        CreatedDate   DATETIME      NOT NULL CONSTRAINT DF_DailyWorkFileCategory_CreatedDate DEFAULT (GETDATE()),
        ModifiedDate  DATETIME      NULL
    );
    CREATE UNIQUE INDEX UX_DailyWorkFileCategory_Name ON dbo.DailyWorkFileCategory (CategoryName);
END;
GO
IF OBJECT_ID('dbo.DailyWorkFileCategory_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkFileCategory_LOG (
        DailyWorkFileCategory_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkFileCategory_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_DailyWorkFileCategory_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_DailyWorkFileCategory_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        DailyWorkFileCategoryID INT NULL, CategoryName NVARCHAR(100) NULL, ColorHex VARCHAR(7) NULL, SortOrder INT NULL,
        CreatedDate DATETIME NULL, ModifiedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.DailyWorkFile') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkFile (
        DailyWorkFileID      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkFile PRIMARY KEY CLUSTERED,
        DailyWorkEntryID     INT NOT NULL CONSTRAINT FK_DailyWorkFile_Entry REFERENCES dbo.DailyWorkEntry (DailyWorkEntryID),
        FileTitle            NVARCHAR(300)  NOT NULL,
        OriginalFileName     NVARCHAR(300)  NOT NULL,
        StoredFolder         NVARCHAR(400)  NOT NULL,
        StoredFileName       NVARCHAR(400)  NOT NULL,
        ContentType          NVARCHAR(200)  NULL,
        FileSizeBytes        BIGINT         NOT NULL CONSTRAINT DF_DailyWorkFile_Size DEFAULT (0),
        FileNotes            NVARCHAR(MAX)  NULL,   -- Story 6957: no length cap (was 1000)
        CurrentVersionNumber INT            NOT NULL CONSTRAINT DF_DailyWorkFile_Version DEFAULT (1),
        UploadedBy           NVARCHAR(100)  NULL,
        CreatedBy            NVARCHAR(100)  NULL,
        CreatedDate          DATETIME       NOT NULL CONSTRAINT DF_DailyWorkFile_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy           NVARCHAR(100)  NULL,
        ModifiedDate         DATETIME       NULL
    );
    CREATE INDEX IX_DailyWorkFile_Entry ON dbo.DailyWorkFile (DailyWorkEntryID);
END;
GO
IF OBJECT_ID('dbo.DailyWorkFile_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkFile_LOG (
        DailyWorkFile_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkFile_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_DailyWorkFile_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_DailyWorkFile_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        DailyWorkFileID INT NULL, DailyWorkEntryID INT NULL, FileTitle NVARCHAR(300) NULL, OriginalFileName NVARCHAR(300) NULL,
        StoredFolder NVARCHAR(400) NULL, StoredFileName NVARCHAR(400) NULL, ContentType NVARCHAR(200) NULL, FileSizeBytes BIGINT NULL,
        FileNotes NVARCHAR(MAX) NULL, CurrentVersionNumber INT NULL, UploadedBy NVARCHAR(100) NULL,
        CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL, ModifiedBy NVARCHAR(100) NULL, ModifiedDate DATETIME NULL
    );
END;
GO
-- Story 6957 (Story 5653): a file's notes have no length cap, as notes elsewhere (Tony, 2026-12-04: "it will only
-- allow me to save a 1000 characters ... make the note a max/unlimited"). Widens the Daily Work and Solutions file
-- notes, and their _LOG mirrors, where an earlier install made them NVARCHAR(1000). Widening keeps every row.
IF COL_LENGTH('dbo.DailyWorkFile', 'FileNotes') = 2000 ALTER TABLE dbo.DailyWorkFile ALTER COLUMN FileNotes NVARCHAR(MAX) NULL;
IF COL_LENGTH('dbo.DailyWorkFile_LOG', 'FileNotes') = 2000 ALTER TABLE dbo.DailyWorkFile_LOG ALTER COLUMN FileNotes NVARCHAR(MAX) NULL;
IF COL_LENGTH('dbo.SolutionFile', 'FileNotes') = 2000 ALTER TABLE dbo.SolutionFile ALTER COLUMN FileNotes NVARCHAR(MAX) NULL;
IF COL_LENGTH('dbo.SolutionFile_LOG', 'FileNotes') = 2000 ALTER TABLE dbo.SolutionFile_LOG ALTER COLUMN FileNotes NVARCHAR(MAX) NULL;
GO
IF OBJECT_ID('dbo.DailyWorkFileVersion') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkFileVersion (
        DailyWorkFileVersionID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkFileVersion PRIMARY KEY CLUSTERED,
        DailyWorkFileID  INT NOT NULL CONSTRAINT FK_DailyWorkFileVersion_File REFERENCES dbo.DailyWorkFile (DailyWorkFileID),
        VersionNumber    INT            NOT NULL,
        OriginalFileName NVARCHAR(300)  NOT NULL,
        StoredFolder     NVARCHAR(400)  NOT NULL,
        StoredFileName   NVARCHAR(400)  NOT NULL,
        ContentType      NVARCHAR(200)  NULL,
        FileSizeBytes    BIGINT         NOT NULL CONSTRAINT DF_DailyWorkFileVersion_Size DEFAULT (0),
        ChangeNote       NVARCHAR(500)  NULL,
        UploadedBy       NVARCHAR(100)  NULL,
        UploadedDate     DATETIME       NULL,
        CreatedDate      DATETIME       NOT NULL CONSTRAINT DF_DailyWorkFileVersion_CreatedDate DEFAULT (GETDATE())
    );
    CREATE UNIQUE INDEX UX_DailyWorkFileVersion_Number ON dbo.DailyWorkFileVersion (DailyWorkFileID, VersionNumber);
END;
GO
IF OBJECT_ID('dbo.DailyWorkFileVersion_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkFileVersion_LOG (
        DailyWorkFileVersion_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkFileVersion_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_DailyWorkFileVersion_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_DailyWorkFileVersion_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        DailyWorkFileVersionID INT NULL, DailyWorkFileID INT NULL, VersionNumber INT NULL, OriginalFileName NVARCHAR(300) NULL,
        StoredFolder NVARCHAR(400) NULL, StoredFileName NVARCHAR(400) NULL, ContentType NVARCHAR(200) NULL, FileSizeBytes BIGINT NULL,
        ChangeNote NVARCHAR(500) NULL, UploadedBy NVARCHAR(100) NULL, UploadedDate DATETIME NULL, CreatedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.DailyWorkFileFiling') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkFileFiling (
        DailyWorkFileFilingID   INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkFileFiling PRIMARY KEY CLUSTERED,
        DailyWorkFileID         INT NOT NULL CONSTRAINT FK_DailyWorkFileFiling_File REFERENCES dbo.DailyWorkFile (DailyWorkFileID),
        DailyWorkFileCategoryID INT NULL CONSTRAINT FK_DailyWorkFileFiling_Category REFERENCES dbo.DailyWorkFileCategory (DailyWorkFileCategoryID),
        DocumentDate            DATE          NULL,
        IsImportant             BIT           NOT NULL CONSTRAINT DF_DailyWorkFileFiling_Important DEFAULT (0),
        FiledDate               DATETIME      NULL,
        CreatedDate             DATETIME      NOT NULL CONSTRAINT DF_DailyWorkFileFiling_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy              NVARCHAR(100) NULL,
        ModifiedDate            DATETIME      NULL
    );
    CREATE UNIQUE INDEX UX_DailyWorkFileFiling_File ON dbo.DailyWorkFileFiling (DailyWorkFileID);
END;
GO
IF OBJECT_ID('dbo.DailyWorkFileFiling_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkFileFiling_LOG (
        DailyWorkFileFiling_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkFileFiling_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_DailyWorkFileFiling_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_DailyWorkFileFiling_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        DailyWorkFileFilingID INT NULL, DailyWorkFileID INT NULL, DailyWorkFileCategoryID INT NULL, DocumentDate DATE NULL,
        IsImportant BIT NULL, FiledDate DATETIME NULL, CreatedDate DATETIME NULL, ModifiedBy NVARCHAR(100) NULL, ModifiedDate DATETIME NULL
    );
END;
GO
-- Daily Work's own settings (Echo has no settings table; the first is FilesFolder). One row per key.
IF OBJECT_ID('dbo.DailyWorkSetting') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkSetting (
        DailyWorkSettingID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkSetting PRIMARY KEY CLUSTERED,
        SettingKey    VARCHAR(100)   NOT NULL,
        SettingValue  NVARCHAR(1000) NULL,
        CreatedDate   DATETIME       NOT NULL CONSTRAINT DF_DailyWorkSetting_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy    NVARCHAR(100)  NULL,
        ModifiedDate  DATETIME       NULL
    );
    CREATE UNIQUE INDEX UX_DailyWorkSetting_Key ON dbo.DailyWorkSetting (SettingKey);
END;
GO
IF OBJECT_ID('dbo.DailyWorkSetting_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkSetting_LOG (
        DailyWorkSetting_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkSetting_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_DailyWorkSetting_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_DailyWorkSetting_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        DailyWorkSettingID INT NULL, SettingKey VARCHAR(100) NULL, SettingValue NVARCHAR(1000) NULL,
        CreatedDate DATETIME NULL, ModifiedBy NVARCHAR(100) NULL, ModifiedDate DATETIME NULL
    );
END;
GO
-- Story 6961 (Story 5653): Daily Work saved reports. Tony (2026-12-05): "a report that I name and it saves the params
-- I selected for it". One row per report: its name, what it is for, which report it runs (ReportKey) and the choices
-- (ParamsJson: the Reports tab's settings, dates kept as a preset such as "last week" when one was picked).
IF OBJECT_ID('dbo.DailyWorkSavedReport') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkSavedReport (
        DailyWorkSavedReportID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkSavedReport PRIMARY KEY CLUSTERED,
        ReportName        NVARCHAR(100)  NOT NULL,
        NormalizedName    NVARCHAR(100)  NOT NULL,
        ReportDescription NVARCHAR(1000) NULL,
        ReportKey         VARCHAR(40)    NOT NULL,
        ParamsJson        NVARCHAR(4000) NOT NULL,
        SortOrder         INT            NOT NULL CONSTRAINT DF_DailyWorkSavedReport_SortOrder DEFAULT (0),
        CreatedBy         NVARCHAR(100)  NULL,
        CreatedDate       DATETIME       NOT NULL CONSTRAINT DF_DailyWorkSavedReport_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy        NVARCHAR(100)  NULL,
        ModifiedDate      DATETIME       NULL
    );
    CREATE UNIQUE INDEX UX_DailyWorkSavedReport_Name ON dbo.DailyWorkSavedReport (NormalizedName);
END;
GO
IF OBJECT_ID('dbo.DailyWorkSavedReport_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkSavedReport_LOG (
        DailyWorkSavedReport_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkSavedReport_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_DailyWorkSavedReport_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_DailyWorkSavedReport_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        DailyWorkSavedReportID INT NULL, ReportName NVARCHAR(100) NULL, NormalizedName NVARCHAR(100) NULL,
        ReportDescription NVARCHAR(1000) NULL, ReportKey VARCHAR(40) NULL, ParamsJson NVARCHAR(4000) NULL, SortOrder INT NULL,
        CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL, ModifiedBy NVARCHAR(100) NULL, ModifiedDate DATETIME NULL
    );
END;
GO

-- Story 7002 (Echo, Story 5653): a file linked to a Daily Work NOTE. Tony (2026-12-07): "I need a way to link a file to
-- a note and then have all the functionality for it I would have based on linked to only the story ... If I link to a
-- note, it should automatically also link to the story, under a notes link category." A Daily Work file always belongs
-- to its story (DailyWorkFile.DailyWorkEntryID), so it keeps every Files tab feature; this table only says which notes
-- it goes with. Linking files a Staging file under the "Notes" category (stp_DailyWorkNoteFile_Link). Deleting the note
-- or the file takes the link with it (ON DELETE CASCADE, so none of the six procs that delete notes had to change).
IF OBJECT_ID('dbo.DailyWorkNoteFile') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkNoteFile (
        DailyWorkNoteFileID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkNoteFile PRIMARY KEY CLUSTERED,
        DailyWorkNoteID     INT NOT NULL CONSTRAINT FK_DailyWorkNoteFile_Note REFERENCES dbo.DailyWorkNote (DailyWorkNoteID) ON DELETE CASCADE,
        DailyWorkFileID     INT NOT NULL CONSTRAINT FK_DailyWorkNoteFile_File REFERENCES dbo.DailyWorkFile (DailyWorkFileID) ON DELETE CASCADE,
        CreatedBy           NVARCHAR(100) NULL,
        CreatedDate         DATETIME      NOT NULL CONSTRAINT DF_DailyWorkNoteFile_CreatedDate DEFAULT (GETDATE())
    );
    CREATE UNIQUE INDEX UX_DailyWorkNoteFile_NoteFile ON dbo.DailyWorkNoteFile (DailyWorkNoteID, DailyWorkFileID);
    CREATE INDEX IX_DailyWorkNoteFile_File ON dbo.DailyWorkNoteFile (DailyWorkFileID);
END;
GO
IF OBJECT_ID('dbo.DailyWorkNoteFile_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkNoteFile_LOG (
        DailyWorkNoteFile_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkNoteFile_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_DailyWorkNoteFile_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_DailyWorkNoteFile_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        DailyWorkNoteFileID INT NULL, DailyWorkNoteID INT NULL, DailyWorkFileID INT NULL,
        CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL
    );
END;
GO

-- ---- Update times (Leonardo Story 7045, Echo Story 5653, 2026-12-09) ---------------------------------------------------
-- Tony: "start a table in echo and time our updates ... Time each piece ... Time entire update start to entire update
-- end (independent of our timers for each piece) ... a batch number ... a single SQL call to update. If the process
-- failed, it simply would not be updated that time, no problem." One UpdateRun per update (the batch), its pieces in
-- UpdateRunStep. Update-Echo.ps1 keeps every time in memory and saves the lot in ONE call (stp_UpdateRun_Save) at the end.
-- WholeMs is measured on its own clock, from the Update button (or the script's start) to the end; StepsMs is the sum of
-- the steps, so WholeMs - StepsMs is the time between the steps. Settings -> Update Times reads it.
IF OBJECT_ID('dbo.UpdateRun') IS NULL
BEGIN
    CREATE TABLE dbo.UpdateRun (
        UpdateRunID      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_UpdateRun PRIMARY KEY CLUSTERED,
        ReleaseTag       NVARCHAR(100)  NULL,
        ReleaseVersion   NVARCHAR(40)   NULL,
        FromVersion      NVARCHAR(40)   NULL,
        OutcomeCode      VARCHAR(20)    NOT NULL CONSTRAINT CK_UpdateRun_Outcome CHECK (OutcomeCode IN ('done', 'uptodate', 'failed')),
        OutcomeMessage   NVARCHAR(1000) NULL,
        StartedByCode    VARCHAR(20)    NOT NULL CONSTRAINT CK_UpdateRun_StartedBy CHECK (StartedByCode IN ('button', 'window')),
        RequestedDate    DATETIME       NULL,
        ProcessStartDate DATETIME       NOT NULL,
        FinishedDate     DATETIME       NOT NULL,
        WholeMs          INT            NOT NULL,
        StepsMs          INT            NOT NULL,
        ComputerName     NVARCHAR(100)  NULL,
        CreatedDate      DATETIME       NOT NULL CONSTRAINT DF_UpdateRun_CreatedDate DEFAULT (GETDATE())
    );
    CREATE UNIQUE INDEX UX_UpdateRun_ProcessStart ON dbo.UpdateRun (ProcessStartDate, ComputerName);
    CREATE INDEX IX_UpdateRun_Finished ON dbo.UpdateRun (FinishedDate DESC);
END;
GO
IF OBJECT_ID('dbo.UpdateRun_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.UpdateRun_LOG (
        UpdateRun_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_UpdateRun_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate  DATETIME NOT NULL CONSTRAINT DF_UpdateRun_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion     BIT      NOT NULL CONSTRAINT DF_UpdateRun_LOG_INS DEFAULT (0),
        DeletedDate     DATETIME NULL,
        UpdateRunID INT NULL, ReleaseTag NVARCHAR(100) NULL, ReleaseVersion NVARCHAR(40) NULL, FromVersion NVARCHAR(40) NULL,
        OutcomeCode VARCHAR(20) NULL, OutcomeMessage NVARCHAR(1000) NULL, StartedByCode VARCHAR(20) NULL,
        RequestedDate DATETIME NULL, ProcessStartDate DATETIME NULL, FinishedDate DATETIME NULL,
        WholeMs INT NULL, StepsMs INT NULL, ComputerName NVARCHAR(100) NULL, CreatedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.UpdateRunStep') IS NULL
BEGIN
    CREATE TABLE dbo.UpdateRunStep (
        UpdateRunStepID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_UpdateRunStep PRIMARY KEY CLUSTERED,
        UpdateRunID     INT NOT NULL CONSTRAINT FK_UpdateRunStep_Run REFERENCES dbo.UpdateRun (UpdateRunID) ON DELETE CASCADE,
        StepNumber      INT NOT NULL,
        StepName        NVARCHAR(100) NOT NULL,
        StartedDate     DATETIME      NULL,
        StepMs          INT           NOT NULL,
        Detail          NVARCHAR(400) NULL,
        CreatedDate     DATETIME      NOT NULL CONSTRAINT DF_UpdateRunStep_CreatedDate DEFAULT (GETDATE())
    );
    CREATE UNIQUE INDEX UX_UpdateRunStep_RunNumber ON dbo.UpdateRunStep (UpdateRunID, StepNumber);
END;
GO
IF OBJECT_ID('dbo.UpdateRunStep_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.UpdateRunStep_LOG (
        UpdateRunStep_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_UpdateRunStep_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate      DATETIME NOT NULL CONSTRAINT DF_UpdateRunStep_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion         BIT      NOT NULL CONSTRAINT DF_UpdateRunStep_LOG_INS DEFAULT (0),
        DeletedDate         DATETIME NULL,
        UpdateRunStepID INT NULL, UpdateRunID INT NULL, StepNumber INT NULL, StepName NVARCHAR(100) NULL,
        StartedDate DATETIME NULL, StepMs INT NULL, Detail NVARCHAR(400) NULL, CreatedDate DATETIME NULL
    );
END;
GO
-- =====================================================================================================================
-- REVIEWS (Story 7051, Echo / Story 5653, 2026-12-09). Born of SPIKE 7042. Tony (2026-12-09): "Just make it all so if
-- you think it is valuable. I rely on you for first drafts and prototypes." A review (R-12) of someone's work, its
-- rounds (cycle 1, 2, 3, 4) and the findings of each round. Every finding keeps WHY it was asked for in a field of its
-- own, so "Old Tony" always explains himself. A new round carries the last round's open findings in
-- (CarriedFromFindingID points back, OriginFindingID names the first of the chain, PriorStatusCode keeps what the old
-- row said before it was marked carried, so deleting the new round can put it back). Its own tables: a review is not
-- a Daily Work story (Story 6949: different things do not share a schema). People and teams are Daily Work's Contact
-- and Team rows; a review may link to one Daily Work story, and each round with a verdict leaves a note there.
-- =====================================================================================================================
IF OBJECT_ID('dbo.ReviewKind') IS NULL
BEGIN
    CREATE TABLE dbo.ReviewKind (
        ReviewKindID  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ReviewKind PRIMARY KEY CLUSTERED,
        KindCode      VARCHAR(20)    NOT NULL,
        KindName      NVARCHAR(100)  NOT NULL,
        RoundTemplate NVARCHAR(MAX)  NULL,
        SortOrder     INT            NOT NULL CONSTRAINT DF_ReviewKind_SortOrder DEFAULT (0),
        IsActive      BIT            NOT NULL CONSTRAINT DF_ReviewKind_IsActive DEFAULT (1),
        CreatedBy     NVARCHAR(100)  NULL,
        CreatedDate   DATETIME       NOT NULL CONSTRAINT DF_ReviewKind_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy    NVARCHAR(100)  NULL,
        ModifiedDate  DATETIME       NULL
    );
    CREATE UNIQUE INDEX UX_ReviewKind_Code ON dbo.ReviewKind (KindCode);
END;
GO
IF OBJECT_ID('dbo.ReviewKind_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.ReviewKind_LOG (
        ReviewKind_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ReviewKind_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_ReviewKind_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_ReviewKind_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        ReviewKindID INT NULL, KindCode VARCHAR(20) NULL, KindName NVARCHAR(100) NULL, RoundTemplate NVARCHAR(MAX) NULL,
        SortOrder INT NULL, IsActive BIT NULL, CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL,
        ModifiedBy NVARCHAR(100) NULL, ModifiedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.Review') IS NULL
BEGIN
    CREATE TABLE dbo.Review (
        ReviewID                INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Review PRIMARY KEY CLUSTERED,
        Title                   NVARCHAR(200)  NOT NULL,
        SubjectKey              NVARCHAR(100)  NULL,
        SubjectUrl              NVARCHAR(1000) NULL,
        ReviewKindID            INT            NOT NULL CONSTRAINT FK_Review_Kind REFERENCES dbo.ReviewKind (ReviewKindID),
        AuthorContactID         INT            NULL CONSTRAINT FK_Review_Author REFERENCES dbo.Contact (ContactID),
        SecondReviewerContactID INT            NULL CONSTRAINT FK_Review_Second REFERENCES dbo.Contact (ContactID),
        TeamID                  INT            NULL CONSTRAINT FK_Review_Team REFERENCES dbo.Team (TeamID),
        StatusCode              VARCHAR(20)    NOT NULL CONSTRAINT DF_Review_Status DEFAULT ('open')
                                CONSTRAINT CK_Review_Status CHECK (StatusCode IN ('open', 'changes', 'approved', 'closed')),
        Description             NVARCHAR(MAX)  NULL,
        DailyWorkEntryID        INT            NULL CONSTRAINT FK_Review_Story REFERENCES dbo.DailyWorkEntry (DailyWorkEntryID) ON DELETE SET NULL,
        ClosedDate              DATETIME       NULL,
        CreatedBy               NVARCHAR(100)  NULL,
        CreatedDate             DATETIME       NOT NULL CONSTRAINT DF_Review_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy              NVARCHAR(100)  NULL,
        ModifiedDate            DATETIME       NULL
    );
    CREATE INDEX IX_Review_Subject ON dbo.Review (SubjectKey);
    CREATE INDEX IX_Review_Author ON dbo.Review (AuthorContactID);
END;
GO
IF OBJECT_ID('dbo.Review_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.Review_LOG (
        Review_LOGID   INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Review_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_Review_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_Review_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        ReviewID INT NULL, Title NVARCHAR(200) NULL, SubjectKey NVARCHAR(100) NULL, SubjectUrl NVARCHAR(1000) NULL,
        ReviewKindID INT NULL, AuthorContactID INT NULL, SecondReviewerContactID INT NULL, TeamID INT NULL,
        StatusCode VARCHAR(20) NULL, Description NVARCHAR(MAX) NULL, DailyWorkEntryID INT NULL, ClosedDate DATETIME NULL,
        CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL, ModifiedBy NVARCHAR(100) NULL, ModifiedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.ReviewRound') IS NULL
BEGIN
    CREATE TABLE dbo.ReviewRound (
        ReviewRoundID   INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ReviewRound PRIMARY KEY CLUSTERED,
        ReviewID        INT           NOT NULL CONSTRAINT FK_ReviewRound_Review REFERENCES dbo.Review (ReviewID),
        RoundNumber     INT           NOT NULL,
        RoundDate       DATE          NOT NULL,
        VerdictCode     VARCHAR(20)   NULL
                        CONSTRAINT CK_ReviewRound_Verdict CHECK (VerdictCode IS NULL OR VerdictCode IN ('changes', 'approved-comments', 'approved')),
        Summary         NVARCHAR(MAX) NULL,
        DailyWorkNoteID INT           NULL,
        CreatedBy       NVARCHAR(100) NULL,
        CreatedDate     DATETIME      NOT NULL CONSTRAINT DF_ReviewRound_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy      NVARCHAR(100) NULL,
        ModifiedDate    DATETIME      NULL
    );
    CREATE UNIQUE INDEX UX_ReviewRound_Number ON dbo.ReviewRound (ReviewID, RoundNumber);
END;
GO
IF OBJECT_ID('dbo.ReviewRound_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.ReviewRound_LOG (
        ReviewRound_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ReviewRound_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_ReviewRound_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_ReviewRound_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        ReviewRoundID INT NULL, ReviewID INT NULL, RoundNumber INT NULL, RoundDate DATE NULL, VerdictCode VARCHAR(20) NULL,
        Summary NVARCHAR(MAX) NULL, DailyWorkNoteID INT NULL, CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL,
        ModifiedBy NVARCHAR(100) NULL, ModifiedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.ReviewFinding') IS NULL
BEGIN
    CREATE TABLE dbo.ReviewFinding (
        ReviewFindingID      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ReviewFinding PRIMARY KEY CLUSTERED,
        ReviewID             INT            NOT NULL CONSTRAINT FK_ReviewFinding_Review REFERENCES dbo.Review (ReviewID),
        ReviewRoundID        INT            NOT NULL CONSTRAINT FK_ReviewFinding_Round REFERENCES dbo.ReviewRound (ReviewRoundID),
        CarriedFromFindingID INT            NULL,
        OriginFindingID      INT            NULL,
        SeverityCode         VARCHAR(20)    NOT NULL
                             CONSTRAINT CK_ReviewFinding_Severity CHECK (SeverityCode IN ('must', 'should', 'nit', 'question', 'praise')),
        Location             NVARCHAR(400)  NULL,
        WhatText             NVARCHAR(MAX)  NOT NULL,
        WhyText              NVARCHAR(MAX)  NULL,
        AnswerText           NVARCHAR(MAX)  NULL,
        StatusCode           VARCHAR(20)    NOT NULL CONSTRAINT DF_ReviewFinding_Status DEFAULT ('open')
                             CONSTRAINT CK_ReviewFinding_Status CHECK (StatusCode IN ('open', 'fixed', 'wontfix', 'disputed', 'carried')),
        PriorStatusCode      VARCHAR(20)    NULL,
        SortOrder            INT            NOT NULL CONSTRAINT DF_ReviewFinding_SortOrder DEFAULT (0),
        CreatedBy            NVARCHAR(100)  NULL,
        CreatedDate          DATETIME       NOT NULL CONSTRAINT DF_ReviewFinding_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy           NVARCHAR(100)  NULL,
        ModifiedDate         DATETIME       NULL
    );
    CREATE INDEX IX_ReviewFinding_Review ON dbo.ReviewFinding (ReviewID, ReviewRoundID);
    CREATE INDEX IX_ReviewFinding_Origin ON dbo.ReviewFinding (OriginFindingID);
END;
GO
IF OBJECT_ID('dbo.ReviewFinding_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.ReviewFinding_LOG (
        ReviewFinding_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ReviewFinding_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_ReviewFinding_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_ReviewFinding_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        ReviewFindingID INT NULL, ReviewID INT NULL, ReviewRoundID INT NULL, CarriedFromFindingID INT NULL,
        OriginFindingID INT NULL, SeverityCode VARCHAR(20) NULL, Location NVARCHAR(400) NULL, WhatText NVARCHAR(MAX) NULL,
        WhyText NVARCHAR(MAX) NULL, AnswerText NVARCHAR(MAX) NULL, StatusCode VARCHAR(20) NULL, PriorStatusCode VARCHAR(20) NULL,
        SortOrder INT NULL, CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL, ModifiedBy NVARCHAR(100) NULL,
        ModifiedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.ReviewLink') IS NULL
BEGIN
    CREATE TABLE dbo.ReviewLink (
        ReviewLinkID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ReviewLink PRIMARY KEY CLUSTERED,
        ReviewID     INT            NOT NULL CONSTRAINT FK_ReviewLink_Review REFERENCES dbo.Review (ReviewID),
        Url          NVARCHAR(1000) NOT NULL,
        LinkName     NVARCHAR(200)  NULL,
        CreatedBy    NVARCHAR(100)  NULL,
        CreatedDate  DATETIME       NOT NULL CONSTRAINT DF_ReviewLink_CreatedDate DEFAULT (GETDATE())
    );
    CREATE INDEX IX_ReviewLink_Review ON dbo.ReviewLink (ReviewID);
END;
GO
IF OBJECT_ID('dbo.ReviewLink_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.ReviewLink_LOG (
        ReviewLink_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ReviewLink_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_ReviewLink_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_ReviewLink_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        ReviewLinkID INT NULL, ReviewID INT NULL, Url NVARCHAR(1000) NULL, LinkName NVARCHAR(200) NULL,
        CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL
    );
END;
GO
-- ---- Story 7091 (2026-12-13): a review's Files tab, as Daily Work stories have ----
-- Tony: "reviews needs a 'files' group like other things in echo have." Review's own tables (never Daily Work's),
-- copied from the DailyWorkFile* tables: ReviewFile, ReviewFileVersion, ReviewFileFiling and ReviewFileCategory
-- (Reviews' own category list). The bytes go to the Daily Work files folder (Echo -> Settings), under reviews\.
IF OBJECT_ID('dbo.ReviewFileCategory') IS NULL
BEGIN
    CREATE TABLE dbo.ReviewFileCategory (
        ReviewFileCategoryID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ReviewFileCategory PRIMARY KEY CLUSTERED,
        CategoryName  NVARCHAR(100) NOT NULL,
        ColorHex      VARCHAR(7)    NULL,
        SortOrder     INT           NOT NULL CONSTRAINT DF_ReviewFileCategory_SortOrder DEFAULT (0),
        CreatedDate   DATETIME      NOT NULL CONSTRAINT DF_ReviewFileCategory_CreatedDate DEFAULT (GETDATE()),
        ModifiedDate  DATETIME      NULL
    );
    CREATE UNIQUE INDEX UX_ReviewFileCategory_Name ON dbo.ReviewFileCategory (CategoryName);
END;
GO
IF OBJECT_ID('dbo.ReviewFileCategory_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.ReviewFileCategory_LOG (
        ReviewFileCategory_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ReviewFileCategory_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_ReviewFileCategory_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_ReviewFileCategory_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        ReviewFileCategoryID INT NULL, CategoryName NVARCHAR(100) NULL, ColorHex VARCHAR(7) NULL, SortOrder INT NULL,
        CreatedDate DATETIME NULL, ModifiedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.ReviewFile') IS NULL
BEGIN
    CREATE TABLE dbo.ReviewFile (
        ReviewFileID      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ReviewFile PRIMARY KEY CLUSTERED,
        ReviewID     INT NOT NULL CONSTRAINT FK_ReviewFile_Review REFERENCES dbo.Review (ReviewID),
        FileTitle            NVARCHAR(300)  NOT NULL,
        OriginalFileName     NVARCHAR(300)  NOT NULL,
        StoredFolder         NVARCHAR(400)  NOT NULL,
        StoredFileName       NVARCHAR(400)  NOT NULL,
        ContentType          NVARCHAR(200)  NULL,
        FileSizeBytes        BIGINT         NOT NULL CONSTRAINT DF_ReviewFile_Size DEFAULT (0),
        FileNotes            NVARCHAR(MAX)  NULL,   -- Story 6957: no length cap (was 1000)
        CurrentVersionNumber INT            NOT NULL CONSTRAINT DF_ReviewFile_Version DEFAULT (1),
        UploadedBy           NVARCHAR(100)  NULL,
        CreatedBy            NVARCHAR(100)  NULL,
        CreatedDate          DATETIME       NOT NULL CONSTRAINT DF_ReviewFile_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy           NVARCHAR(100)  NULL,
        ModifiedDate         DATETIME       NULL
    );
    CREATE INDEX IX_ReviewFile_Review ON dbo.ReviewFile (ReviewID);
END;
GO
IF OBJECT_ID('dbo.ReviewFile_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.ReviewFile_LOG (
        ReviewFile_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ReviewFile_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_ReviewFile_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_ReviewFile_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        ReviewFileID INT NULL, ReviewID INT NULL, FileTitle NVARCHAR(300) NULL, OriginalFileName NVARCHAR(300) NULL,
        StoredFolder NVARCHAR(400) NULL, StoredFileName NVARCHAR(400) NULL, ContentType NVARCHAR(200) NULL, FileSizeBytes BIGINT NULL,
        FileNotes NVARCHAR(MAX) NULL, CurrentVersionNumber INT NULL, UploadedBy NVARCHAR(100) NULL,
        CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL, ModifiedBy NVARCHAR(100) NULL, ModifiedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.ReviewFileVersion') IS NULL
BEGIN
    CREATE TABLE dbo.ReviewFileVersion (
        ReviewFileVersionID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ReviewFileVersion PRIMARY KEY CLUSTERED,
        ReviewFileID  INT NOT NULL CONSTRAINT FK_ReviewFileVersion_File REFERENCES dbo.ReviewFile (ReviewFileID),
        VersionNumber    INT            NOT NULL,
        OriginalFileName NVARCHAR(300)  NOT NULL,
        StoredFolder     NVARCHAR(400)  NOT NULL,
        StoredFileName   NVARCHAR(400)  NOT NULL,
        ContentType      NVARCHAR(200)  NULL,
        FileSizeBytes    BIGINT         NOT NULL CONSTRAINT DF_ReviewFileVersion_Size DEFAULT (0),
        ChangeNote       NVARCHAR(500)  NULL,
        UploadedBy       NVARCHAR(100)  NULL,
        UploadedDate     DATETIME       NULL,
        CreatedDate      DATETIME       NOT NULL CONSTRAINT DF_ReviewFileVersion_CreatedDate DEFAULT (GETDATE())
    );
    CREATE UNIQUE INDEX UX_ReviewFileVersion_Number ON dbo.ReviewFileVersion (ReviewFileID, VersionNumber);
END;
GO
IF OBJECT_ID('dbo.ReviewFileVersion_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.ReviewFileVersion_LOG (
        ReviewFileVersion_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ReviewFileVersion_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_ReviewFileVersion_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_ReviewFileVersion_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        ReviewFileVersionID INT NULL, ReviewFileID INT NULL, VersionNumber INT NULL, OriginalFileName NVARCHAR(300) NULL,
        StoredFolder NVARCHAR(400) NULL, StoredFileName NVARCHAR(400) NULL, ContentType NVARCHAR(200) NULL, FileSizeBytes BIGINT NULL,
        ChangeNote NVARCHAR(500) NULL, UploadedBy NVARCHAR(100) NULL, UploadedDate DATETIME NULL, CreatedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.ReviewFileFiling') IS NULL
BEGIN
    CREATE TABLE dbo.ReviewFileFiling (
        ReviewFileFilingID   INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ReviewFileFiling PRIMARY KEY CLUSTERED,
        ReviewFileID         INT NOT NULL CONSTRAINT FK_ReviewFileFiling_File REFERENCES dbo.ReviewFile (ReviewFileID),
        ReviewFileCategoryID INT NULL CONSTRAINT FK_ReviewFileFiling_Category REFERENCES dbo.ReviewFileCategory (ReviewFileCategoryID),
        DocumentDate            DATE          NULL,
        IsImportant             BIT           NOT NULL CONSTRAINT DF_ReviewFileFiling_Important DEFAULT (0),
        FiledDate               DATETIME      NULL,
        CreatedDate             DATETIME      NOT NULL CONSTRAINT DF_ReviewFileFiling_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy              NVARCHAR(100) NULL,
        ModifiedDate            DATETIME      NULL
    );
    CREATE UNIQUE INDEX UX_ReviewFileFiling_File ON dbo.ReviewFileFiling (ReviewFileID);
END;
GO
IF OBJECT_ID('dbo.ReviewFileFiling_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.ReviewFileFiling_LOG (
        ReviewFileFiling_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ReviewFileFiling_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_ReviewFileFiling_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_ReviewFileFiling_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        ReviewFileFilingID INT NULL, ReviewFileID INT NULL, ReviewFileCategoryID INT NULL, DocumentDate DATE NULL,
        IsImportant BIT NULL, FiledDate DATETIME NULL, CreatedDate DATETIME NULL, ModifiedBy NVARCHAR(100) NULL, ModifiedDate DATETIME NULL
    );
END;
GO

-- ---- Leonardo Story 7099 (2026-12-15): a Daily Work story linked to other stories ----
-- Tony: "Daily Work in Echo needs a way to link one or more stories to other daily work stories."
-- One row per pair, both ways at once: the lower story id is always DailyWorkEntryID (CHECK), so a pair can
-- never be stored twice. Named Relation, not Link: DailyWorkEntryLink holds a story's web links.
IF OBJECT_ID('dbo.DailyWorkEntryRelation') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkEntryRelation (
        DailyWorkEntryRelationID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkEntryRelation PRIMARY KEY CLUSTERED,
        DailyWorkEntryID INT NOT NULL CONSTRAINT FK_DailyWorkEntryRelation_Entry REFERENCES dbo.DailyWorkEntry (DailyWorkEntryID),
        RelatedEntryID   INT NOT NULL CONSTRAINT FK_DailyWorkEntryRelation_Related REFERENCES dbo.DailyWorkEntry (DailyWorkEntryID),
        CreatedBy        NVARCHAR(100) NULL,
        CreatedDate      DATETIME NOT NULL CONSTRAINT DF_DailyWorkEntryRelation_CreatedDate DEFAULT (GETDATE()),
        CONSTRAINT CK_DailyWorkEntryRelation_Order CHECK (DailyWorkEntryID < RelatedEntryID)
    );
    CREATE UNIQUE INDEX UX_DailyWorkEntryRelation_Pair ON dbo.DailyWorkEntryRelation (DailyWorkEntryID, RelatedEntryID);
    CREATE INDEX IX_DailyWorkEntryRelation_Related ON dbo.DailyWorkEntryRelation (RelatedEntryID);
END;
GO
IF OBJECT_ID('dbo.DailyWorkEntryRelation_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.DailyWorkEntryRelation_LOG (
        DailyWorkEntryRelation_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_DailyWorkEntryRelation_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_DailyWorkEntryRelation_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_DailyWorkEntryRelation_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        DailyWorkEntryRelationID INT NULL, DailyWorkEntryID INT NULL, RelatedEntryID INT NULL,
        CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL
    );
END;
GO

-- ---- Leonardo Story 7101 (2026-12-15): a story's status, and soft delete ----
-- Tony: "Can we have these states, and a toggle button of some kind that scrolls through them and saves after idle
-- for 2 seconds: Open, In Progress, Done, Closed" and "Can we change to a soft delete instead of hard deletes?"
-- Closed stays in step with ResolvedDate (Resolve sets Closed; a story already resolved becomes Closed, Tony's
-- answer, done once in seed.sql). Done = finished, not yet checked. A deleted story keeps every row; IsDeleted hides
-- it and Deleted stories lists it with Restore. DeletedOn / DeletedBy, because _LOG tables have their own DeletedDate.
IF COL_LENGTH('dbo.DailyWorkEntry', 'StatusCode') IS NULL
    ALTER TABLE dbo.DailyWorkEntry ADD StatusCode VARCHAR(12) NOT NULL
        CONSTRAINT DF_DailyWorkEntry_StatusCode DEFAULT ('open')
        CONSTRAINT CK_DailyWorkEntry_StatusCode CHECK (StatusCode IN ('open', 'inprogress', 'done', 'closed'));
GO
IF COL_LENGTH('dbo.DailyWorkEntry', 'IsDeleted') IS NULL
    ALTER TABLE dbo.DailyWorkEntry ADD IsDeleted BIT NOT NULL CONSTRAINT DF_DailyWorkEntry_IsDeleted DEFAULT (0);
GO
IF COL_LENGTH('dbo.DailyWorkEntry', 'DeletedOn') IS NULL
    ALTER TABLE dbo.DailyWorkEntry ADD DeletedOn DATETIME NULL;
GO
IF COL_LENGTH('dbo.DailyWorkEntry', 'DeletedBy') IS NULL
    ALTER TABLE dbo.DailyWorkEntry ADD DeletedBy NVARCHAR(100) NULL;
GO
IF COL_LENGTH('dbo.DailyWorkEntry_LOG', 'StatusCode') IS NULL
    ALTER TABLE dbo.DailyWorkEntry_LOG ADD StatusCode VARCHAR(12) NULL, IsDeleted BIT NULL, DeletedOn DATETIME NULL, DeletedBy NVARCHAR(100) NULL;
GO

-- ---- Leonardo Story 7114 (2026-12-17): Daily Work's Meetings tab ----
-- Tony: "Daily Work Needs a meetings tab ... All reports that show work done, work to do, etc. will include meetings
-- the same way that a note or an action item is considered work done. A meeting will be considered done on the day the
-- meeting is due, unless I say it was cancelled, which will have to be provided." Plus "a star rating, 1 to 5, listing
-- their value", "A meeting type in a picasso.js style dropdown", and no list of who was there ("I do not have the
-- capacity to list the members of meetings"). So:
--   MeetingType   the kinds of meeting (stand-up, planning, one on one ...; find-or-create, + Add in place)
--   Meeting       one meeting (M-12): its day and start time, type, team, rating, notes, the story it is about,
--                 whether it was cancelled and why (a cancelled meeting needs its reason), and soft delete.
--                 FromEntryID names the story it was made from (Bring in from stories); that story is soft-deleted.
IF OBJECT_ID('dbo.MeetingType') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingType (
        MeetingTypeID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingType PRIMARY KEY CLUSTERED,
        TypeName      NVARCHAR(100) NOT NULL,
        IsActive      BIT           NOT NULL CONSTRAINT DF_MeetingType_IsActive DEFAULT (1),
        CreatedBy     NVARCHAR(100) NULL,
        CreatedDate   DATETIME      NOT NULL CONSTRAINT DF_MeetingType_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy    NVARCHAR(100) NULL,
        ModifiedDate  DATETIME      NULL
    );
END;
GO
IF OBJECT_ID('dbo.MeetingType_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingType_LOG (
        MeetingType_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingType_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_MeetingType_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_MeetingType_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        MeetingTypeID INT NULL, TypeName NVARCHAR(100) NULL, IsActive BIT NULL, CreatedBy NVARCHAR(100) NULL,
        CreatedDate DATETIME NULL, ModifiedBy NVARCHAR(100) NULL, ModifiedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.Meeting') IS NULL
BEGIN
    CREATE TABLE dbo.Meeting (
        MeetingID        INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Meeting PRIMARY KEY CLUSTERED,
        Title            NVARCHAR(200) NOT NULL,
        MeetingDate      DATE          NOT NULL,
        StartTime        VARCHAR(5)    NULL,
        MeetingTypeID    INT           NULL CONSTRAINT FK_Meeting_Type REFERENCES dbo.MeetingType (MeetingTypeID),
        TeamID           INT           NULL CONSTRAINT FK_Meeting_Team REFERENCES dbo.Team (TeamID),
        Rating           TINYINT       NULL CONSTRAINT CK_Meeting_Rating CHECK (Rating IS NULL OR Rating BETWEEN 1 AND 5),
        IsCancelled      BIT           NOT NULL CONSTRAINT DF_Meeting_IsCancelled DEFAULT (0),
        CancelledReason  NVARCHAR(500) NULL,
        Notes            NVARCHAR(MAX) NULL,
        DailyWorkEntryID INT           NULL CONSTRAINT FK_Meeting_Story REFERENCES dbo.DailyWorkEntry (DailyWorkEntryID),
        FromEntryID      INT           NULL,
        IsDeleted        BIT           NOT NULL CONSTRAINT DF_Meeting_IsDeleted DEFAULT (0),
        DeletedOn        DATETIME      NULL,
        DeletedBy        NVARCHAR(100) NULL,
        CreatedBy        NVARCHAR(100) NULL,
        CreatedDate      DATETIME      NOT NULL CONSTRAINT DF_Meeting_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy       NVARCHAR(100) NULL,
        ModifiedDate     DATETIME      NULL,
        CONSTRAINT CK_Meeting_CancelledReason CHECK (IsCancelled = 0 OR LEN(ISNULL(CancelledReason, N'')) > 0)
    );
    CREATE INDEX IX_Meeting_Date ON dbo.Meeting (MeetingDate, IsDeleted);
    CREATE INDEX IX_Meeting_Story ON dbo.Meeting (DailyWorkEntryID);
END;
GO
IF OBJECT_ID('dbo.Meeting_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.Meeting_LOG (
        Meeting_LOGID  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Meeting_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_Meeting_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_Meeting_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        MeetingID INT NULL, Title NVARCHAR(200) NULL, MeetingDate DATE NULL, StartTime VARCHAR(5) NULL,
        MeetingTypeID INT NULL, TeamID INT NULL, Rating TINYINT NULL, IsCancelled BIT NULL,
        CancelledReason NVARCHAR(500) NULL, Notes NVARCHAR(MAX) NULL, DailyWorkEntryID INT NULL, FromEntryID INT NULL,
        IsDeleted BIT NULL, DeletedOn DATETIME NULL, DeletedBy NVARCHAR(100) NULL,
        CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL, ModifiedBy NVARCHAR(100) NULL, ModifiedDate DATETIME NULL
    );
END;
GO
-- ---- Leonardo Story 7115 (2026-12-17): a meeting's Files tab ----
-- Tony: "Meetings need files attached. Almost all of them will have one." Meeting's own tables, copied from the
-- ReviewFile* tables (themselves Daily Work's): MeetingFile, MeetingFileVersion, MeetingFileFiling, MeetingFileCategory.
-- The bytes go to the Daily Work files folder (Echo -> Settings), under meetings\.
IF OBJECT_ID('dbo.MeetingFileCategory') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingFileCategory (
        MeetingFileCategoryID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingFileCategory PRIMARY KEY CLUSTERED,
        CategoryName  NVARCHAR(100) NOT NULL,
        ColorHex      VARCHAR(7)    NULL,
        SortOrder     INT           NOT NULL CONSTRAINT DF_MeetingFileCategory_SortOrder DEFAULT (0),
        CreatedDate   DATETIME      NOT NULL CONSTRAINT DF_MeetingFileCategory_CreatedDate DEFAULT (GETDATE()),
        ModifiedDate  DATETIME      NULL
    );
    CREATE UNIQUE INDEX UX_MeetingFileCategory_Name ON dbo.MeetingFileCategory (CategoryName);
END;
GO
IF OBJECT_ID('dbo.MeetingFileCategory_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingFileCategory_LOG (
        MeetingFileCategory_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingFileCategory_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_MeetingFileCategory_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_MeetingFileCategory_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        MeetingFileCategoryID INT NULL, CategoryName NVARCHAR(100) NULL, ColorHex VARCHAR(7) NULL, SortOrder INT NULL,
        CreatedDate DATETIME NULL, ModifiedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.MeetingFile') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingFile (
        MeetingFileID      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingFile PRIMARY KEY CLUSTERED,
        MeetingID     INT NOT NULL CONSTRAINT FK_MeetingFile_Meeting REFERENCES dbo.Meeting (MeetingID),
        FileTitle            NVARCHAR(300)  NOT NULL,
        OriginalFileName     NVARCHAR(300)  NOT NULL,
        StoredFolder         NVARCHAR(400)  NOT NULL,
        StoredFileName       NVARCHAR(400)  NOT NULL,
        ContentType          NVARCHAR(200)  NULL,
        FileSizeBytes        BIGINT         NOT NULL CONSTRAINT DF_MeetingFile_Size DEFAULT (0),
        FileNotes            NVARCHAR(MAX)  NULL,   -- Story 6957: no length cap (was 1000)
        CurrentVersionNumber INT            NOT NULL CONSTRAINT DF_MeetingFile_Version DEFAULT (1),
        UploadedBy           NVARCHAR(100)  NULL,
        CreatedBy            NVARCHAR(100)  NULL,
        CreatedDate          DATETIME       NOT NULL CONSTRAINT DF_MeetingFile_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy           NVARCHAR(100)  NULL,
        ModifiedDate         DATETIME       NULL
    );
    CREATE INDEX IX_MeetingFile_Meeting ON dbo.MeetingFile (MeetingID);
END;
GO
IF OBJECT_ID('dbo.MeetingFile_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingFile_LOG (
        MeetingFile_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingFile_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_MeetingFile_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_MeetingFile_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        MeetingFileID INT NULL, MeetingID INT NULL, FileTitle NVARCHAR(300) NULL, OriginalFileName NVARCHAR(300) NULL,
        StoredFolder NVARCHAR(400) NULL, StoredFileName NVARCHAR(400) NULL, ContentType NVARCHAR(200) NULL, FileSizeBytes BIGINT NULL,
        FileNotes NVARCHAR(MAX) NULL, CurrentVersionNumber INT NULL, UploadedBy NVARCHAR(100) NULL,
        CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL, ModifiedBy NVARCHAR(100) NULL, ModifiedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.MeetingFileVersion') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingFileVersion (
        MeetingFileVersionID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingFileVersion PRIMARY KEY CLUSTERED,
        MeetingFileID  INT NOT NULL CONSTRAINT FK_MeetingFileVersion_File REFERENCES dbo.MeetingFile (MeetingFileID),
        VersionNumber    INT            NOT NULL,
        OriginalFileName NVARCHAR(300)  NOT NULL,
        StoredFolder     NVARCHAR(400)  NOT NULL,
        StoredFileName   NVARCHAR(400)  NOT NULL,
        ContentType      NVARCHAR(200)  NULL,
        FileSizeBytes    BIGINT         NOT NULL CONSTRAINT DF_MeetingFileVersion_Size DEFAULT (0),
        ChangeNote       NVARCHAR(500)  NULL,
        UploadedBy       NVARCHAR(100)  NULL,
        UploadedDate     DATETIME       NULL,
        CreatedDate      DATETIME       NOT NULL CONSTRAINT DF_MeetingFileVersion_CreatedDate DEFAULT (GETDATE())
    );
    CREATE UNIQUE INDEX UX_MeetingFileVersion_Number ON dbo.MeetingFileVersion (MeetingFileID, VersionNumber);
END;
GO
IF OBJECT_ID('dbo.MeetingFileVersion_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingFileVersion_LOG (
        MeetingFileVersion_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingFileVersion_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_MeetingFileVersion_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_MeetingFileVersion_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        MeetingFileVersionID INT NULL, MeetingFileID INT NULL, VersionNumber INT NULL, OriginalFileName NVARCHAR(300) NULL,
        StoredFolder NVARCHAR(400) NULL, StoredFileName NVARCHAR(400) NULL, ContentType NVARCHAR(200) NULL, FileSizeBytes BIGINT NULL,
        ChangeNote NVARCHAR(500) NULL, UploadedBy NVARCHAR(100) NULL, UploadedDate DATETIME NULL, CreatedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.MeetingFileFiling') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingFileFiling (
        MeetingFileFilingID   INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingFileFiling PRIMARY KEY CLUSTERED,
        MeetingFileID         INT NOT NULL CONSTRAINT FK_MeetingFileFiling_File REFERENCES dbo.MeetingFile (MeetingFileID),
        MeetingFileCategoryID INT NULL CONSTRAINT FK_MeetingFileFiling_Category REFERENCES dbo.MeetingFileCategory (MeetingFileCategoryID),
        DocumentDate            DATE          NULL,
        IsImportant             BIT           NOT NULL CONSTRAINT DF_MeetingFileFiling_Important DEFAULT (0),
        FiledDate               DATETIME      NULL,
        CreatedDate             DATETIME      NOT NULL CONSTRAINT DF_MeetingFileFiling_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy              NVARCHAR(100) NULL,
        ModifiedDate            DATETIME      NULL
    );
    CREATE UNIQUE INDEX UX_MeetingFileFiling_File ON dbo.MeetingFileFiling (MeetingFileID);
END;
GO
IF OBJECT_ID('dbo.MeetingFileFiling_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingFileFiling_LOG (
        MeetingFileFiling_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingFileFiling_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_MeetingFileFiling_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_MeetingFileFiling_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        MeetingFileFilingID INT NULL, MeetingFileID INT NULL, MeetingFileCategoryID INT NULL, DocumentDate DATE NULL,
        IsImportant BIT NULL, FiledDate DATETIME NULL, CreatedDate DATETIME NULL, ModifiedBy NVARCHAR(100) NULL, ModifiedDate DATETIME NULL
    );
END;
GO


-- ---- Leonardo Story 7115 (2026-12-17): a meeting's notes, minutes, who was there, links and files on a note ----
-- Tony: "They need notes. I need to be able to record what minutes of a meeting with contacts if I choose to." and
-- "Also, make a place to put web links". His answers: many dated notes like a story's (the old one Notes box becomes the
-- first note, done once in seed.sql), and minutes = an optional list of who was there plus minute lines (a note, a
-- decision or an action item), each optionally tied to a contact (who said it, or who owns the action).
--   MeetingNote      a dated note with an optional label (formatted text)
--   MeetingAttendee  who was there (a person is a ContactID), optional
--   MeetingMinute    one line of the minutes: KindCode note | decision | action, the words, an optional contact, and for an
--                    action its due day and whether it is done
--   MeetingLink      a web link (any address but javascript: / vbscript: / data:), with an optional name
--   MeetingNoteFile  a meeting file linked to one of its notes (both sides cascade)
IF OBJECT_ID('dbo.MeetingNote') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingNote (
        MeetingNoteID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingNote PRIMARY KEY CLUSTERED,
        MeetingID     INT           NOT NULL CONSTRAINT FK_MeetingNote_Meeting REFERENCES dbo.Meeting (MeetingID),
        NoteDate      DATE          NOT NULL,
        NoteLabel     NVARCHAR(200) NULL,
        NoteText      NVARCHAR(MAX) NOT NULL,
        CreatedBy     NVARCHAR(100) NULL,
        CreatedDate   DATETIME      NOT NULL CONSTRAINT DF_MeetingNote_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy    NVARCHAR(100) NULL,
        ModifiedDate  DATETIME      NULL
    );
    CREATE INDEX IX_MeetingNote_Meeting ON dbo.MeetingNote (MeetingID, NoteDate);
END;
GO
IF OBJECT_ID('dbo.MeetingNote_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingNote_LOG (
        MeetingNote_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingNote_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_MeetingNote_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_MeetingNote_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        MeetingNoteID INT NULL, MeetingID INT NULL, NoteDate DATE NULL, NoteLabel NVARCHAR(200) NULL, NoteText NVARCHAR(MAX) NULL,
        CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL, ModifiedBy NVARCHAR(100) NULL, ModifiedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.MeetingAttendee') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingAttendee (
        MeetingAttendeeID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingAttendee PRIMARY KEY CLUSTERED,
        MeetingID         INT           NOT NULL CONSTRAINT FK_MeetingAttendee_Meeting REFERENCES dbo.Meeting (MeetingID),
        ContactID         INT           NOT NULL CONSTRAINT FK_MeetingAttendee_Contact REFERENCES dbo.Contact (ContactID),
        CreatedBy         NVARCHAR(100) NULL,
        CreatedDate       DATETIME      NOT NULL CONSTRAINT DF_MeetingAttendee_CreatedDate DEFAULT (GETDATE())
    );
    CREATE UNIQUE INDEX UX_MeetingAttendee_Pair ON dbo.MeetingAttendee (MeetingID, ContactID);
END;
GO
IF OBJECT_ID('dbo.MeetingAttendee_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingAttendee_LOG (
        MeetingAttendee_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingAttendee_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_MeetingAttendee_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_MeetingAttendee_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        MeetingAttendeeID INT NULL, MeetingID INT NULL, ContactID INT NULL, CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.MeetingMinute') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingMinute (
        MeetingMinuteID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingMinute PRIMARY KEY CLUSTERED,
        MeetingID       INT            NOT NULL CONSTRAINT FK_MeetingMinute_Meeting REFERENCES dbo.Meeting (MeetingID),
        KindCode        VARCHAR(10)    NOT NULL CONSTRAINT DF_MeetingMinute_Kind DEFAULT ('note')
                        CONSTRAINT CK_MeetingMinute_Kind CHECK (KindCode IN ('note', 'decision', 'action')),
        MinuteText      NVARCHAR(2000) NOT NULL,
        ContactID       INT            NULL CONSTRAINT FK_MeetingMinute_Contact REFERENCES dbo.Contact (ContactID),
        DueDate         DATE           NULL,
        IsDone          BIT            NOT NULL CONSTRAINT DF_MeetingMinute_IsDone DEFAULT (0),
        SortOrder       INT            NOT NULL CONSTRAINT DF_MeetingMinute_SortOrder DEFAULT (0),
        CreatedBy       NVARCHAR(100)  NULL,
        CreatedDate     DATETIME       NOT NULL CONSTRAINT DF_MeetingMinute_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy      NVARCHAR(100)  NULL,
        ModifiedDate    DATETIME       NULL
    );
    CREATE INDEX IX_MeetingMinute_Meeting ON dbo.MeetingMinute (MeetingID, SortOrder);
END;
GO
IF OBJECT_ID('dbo.MeetingMinute_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingMinute_LOG (
        MeetingMinute_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingMinute_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_MeetingMinute_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_MeetingMinute_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        MeetingMinuteID INT NULL, MeetingID INT NULL, KindCode VARCHAR(10) NULL, MinuteText NVARCHAR(2000) NULL, ContactID INT NULL,
        DueDate DATE NULL, IsDone BIT NULL, SortOrder INT NULL, CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL,
        ModifiedBy NVARCHAR(100) NULL, ModifiedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.MeetingLink') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingLink (
        MeetingLinkID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingLink PRIMARY KEY CLUSTERED,
        MeetingID     INT            NOT NULL CONSTRAINT FK_MeetingLink_Meeting REFERENCES dbo.Meeting (MeetingID),
        LinkUrl       NVARCHAR(1000) NOT NULL,
        LinkName      NVARCHAR(200)  NULL,
        SortOrder     INT            NOT NULL CONSTRAINT DF_MeetingLink_SortOrder DEFAULT (0),
        CreatedBy     NVARCHAR(100)  NULL,
        CreatedDate   DATETIME       NOT NULL CONSTRAINT DF_MeetingLink_CreatedDate DEFAULT (GETDATE()),
        ModifiedBy    NVARCHAR(100)  NULL,
        ModifiedDate  DATETIME       NULL
    );
    CREATE INDEX IX_MeetingLink_Meeting ON dbo.MeetingLink (MeetingID, SortOrder);
END;
GO
IF OBJECT_ID('dbo.MeetingLink_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingLink_LOG (
        MeetingLink_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingLink_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_MeetingLink_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_MeetingLink_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        MeetingLinkID INT NULL, MeetingID INT NULL, LinkUrl NVARCHAR(1000) NULL, LinkName NVARCHAR(200) NULL, SortOrder INT NULL,
        CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL, ModifiedBy NVARCHAR(100) NULL, ModifiedDate DATETIME NULL
    );
END;
GO
IF OBJECT_ID('dbo.MeetingNoteFile') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingNoteFile (
        MeetingNoteFileID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingNoteFile PRIMARY KEY CLUSTERED,
        MeetingNoteID     INT           NOT NULL CONSTRAINT FK_MeetingNoteFile_Note REFERENCES dbo.MeetingNote (MeetingNoteID) ON DELETE CASCADE,
        MeetingFileID     INT           NOT NULL CONSTRAINT FK_MeetingNoteFile_File REFERENCES dbo.MeetingFile (MeetingFileID) ON DELETE CASCADE,
        CreatedBy         NVARCHAR(100) NULL,
        CreatedDate       DATETIME      NOT NULL CONSTRAINT DF_MeetingNoteFile_CreatedDate DEFAULT (GETDATE())
    );
    CREATE UNIQUE INDEX UX_MeetingNoteFile_Pair ON dbo.MeetingNoteFile (MeetingNoteID, MeetingFileID);
    CREATE INDEX IX_MeetingNoteFile_File ON dbo.MeetingNoteFile (MeetingFileID);
END;
GO
IF OBJECT_ID('dbo.MeetingNoteFile_LOG') IS NULL
BEGIN
    CREATE TABLE dbo.MeetingNoteFile_LOG (
        MeetingNoteFile_LOGID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MeetingNoteFile_LOG PRIMARY KEY CLUSTERED,
        LogCreatedDate DATETIME NOT NULL CONSTRAINT DF_MeetingNoteFile_LOG_LCD DEFAULT (GETDATE()),
        IsInsertion    BIT      NOT NULL CONSTRAINT DF_MeetingNoteFile_LOG_INS DEFAULT (0),
        DeletedDate    DATETIME NULL,
        MeetingNoteFileID INT NULL, MeetingNoteID INT NULL, MeetingFileID INT NULL, CreatedBy NVARCHAR(100) NULL, CreatedDate DATETIME NULL
    );
END;
GO
-- Leonardo Story 7115: a note brought in from a story remembers the story note it came from, so the files linked to
-- that note follow it (stp_Meeting_FromStory, stp_Meeting_FromStoryFiles).
IF COL_LENGTH('dbo.MeetingNote', 'FromDailyWorkNoteID') IS NULL
    ALTER TABLE dbo.MeetingNote ADD FromDailyWorkNoteID INT NULL;
GO
IF COL_LENGTH('dbo.MeetingNote_LOG', 'FromDailyWorkNoteID') IS NULL
    ALTER TABLE dbo.MeetingNote_LOG ADD FromDailyWorkNoteID INT NULL;
GO

-- ---- Leonardo Story 7118 (2026-12-17): did I attend? ----
-- Tony: "a meeting resolved link or something, which means I attended the meeting. I also need a declined something,
-- meaning I did not attend it after all. Only resolved meetings or open meetings would show on reports. If open, you
-- would assume I did attend." AttendanceCode: NULL = open (taken as attended once its day comes), 'attended', 'declined'.
-- A declined meeting counts as nothing, like a cancelled one. A cancelled meeting has no attendance.
IF COL_LENGTH('dbo.Meeting', 'AttendanceCode') IS NULL
    ALTER TABLE dbo.Meeting ADD AttendanceCode VARCHAR(10) NULL
        CONSTRAINT CK_Meeting_Attendance CHECK (AttendanceCode IS NULL OR AttendanceCode IN ('attended', 'declined'));
GO
IF COL_LENGTH('dbo.Meeting_LOG', 'AttendanceCode') IS NULL
    ALTER TABLE dbo.Meeting_LOG ADD AttendanceCode VARCHAR(10) NULL;
GO
