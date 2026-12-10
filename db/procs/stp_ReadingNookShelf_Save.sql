SET QUOTED_IDENTIFIER ON
GO
SET ANSI_NULLS ON
GO

IF EXISTS (SELECT 1 FROM dbo.sysobjects WHERE id = OBJECT_ID(N'[dbo].[stp_ReadingNookShelf_Save]') AND OBJECTPROPERTY(id, N'IsProcedure') = 1)
    DROP PROCEDURE dbo.stp_ReadingNookShelf_Save
GO

CREATE PROCEDURE dbo.stp_ReadingNookShelf_Save
    @prmReadingNookShelfID INT,
    @prmShelfKey           VARCHAR(40),
    @prmShelfLabel         NVARCHAR(60),
    @prmDescription        NVARCHAR(400),
    @prmSortOrder          INT,
    @prmIsActive           BIT,
    @prmAllowUpload        BIT,
    @prmAllowMoveIn        BIT,
    @prmAllowMoveOut       BIT,
    @prmAllowRename        BIT,
    @prmAllowEdit          BIT,
    @prmAllowDelete        BIT,
    @prmAllowPrint         BIT,
    @prmAllowEmail         BIT,
    @prmIsWebVisible       BIT,
    @prmIncludeInSearch    BIT,
    @prmAutoPurgeDays      INT,
    @prmModifiedBy         VARCHAR(100)
AS

/*

Insert (id = 0) or update a user-created Reading Nook shelf.

The key doubles as the on-disk folder name and the API view name, so it is
validated here rather than trusted: lowercase letters / digits / hyphen only,
never one of the built-in view names, never already taken. The key of an
existing shelf is never changed by an update -- the folder on disk is named
after it, and renaming that folder is not something a save should do silently.

Returns one row: ReadingNookShelfID (0 when rejected) and ErrorMessage (NULL on
success) so the caller can show the reason without a thrown exception.

TEST
----

    EXEC stp_ReadingNookShelf_Save 0, 'recipes', 'Recipes', 'Things to cook', 10, 1,
         1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 'stewart'

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
07/26/2026  Stewart      Save a Reading Nook shelf with key validation (Story 2304).
11/13/2026  Felix        Story 5766 (files-3): reserve the sibling folders of other features for new nooks.

*/

SET NOCOUNT ON

DECLARE @Error NVARCHAR(400) = NULL

SET @prmShelfKey   = LOWER(LTRIM(RTRIM(ISNULL(@prmShelfKey, ''))))
SET @prmShelfLabel = LTRIM(RTRIM(ISNULL(@prmShelfLabel, '')))

IF @prmShelfLabel = ''
    SET @Error = 'A nook name is required.'
ELSE IF @prmShelfKey = ''
    SET @Error = 'A nook key is required.'
ELSE IF @prmShelfKey LIKE '%[^a-z0-9-]%' COLLATE Latin1_General_BIN
    SET @Error = 'The nook key may only contain lowercase letters, digits and hyphens.'
ELSE IF @prmShelfKey IN ('inbox', 'archive', 'leonardo', 'trash', 'secure', 'notifications', 'felix', 'leonardofiles', 'email-sent')
    SET @Error = 'That name is reserved by a built-in nook.'
-- Story 5766 (files-3): folders beside the nooks that belong to other features (the readable
-- Secure Files, filled PDF forms, Solutions, Codex files, scratch). Only a NEW nook is checked,
-- so an existing row is never locked out of its own updates. Kept in step with
-- ReadingNookShelfService.RESERVED_FOLDER_KEYS.
ELSE IF @prmReadingNookShelfID <= 0
     AND @prmShelfKey IN ('leonardosecurefiles', 'pdfforms', 'solutions', 'codex-files', 'temp', 'smoke-test-nook')
    SET @Error = 'That name is reserved by a Leonardo folder.'
ELSE IF EXISTS (SELECT 1 FROM dbo.ReadingNookShelf
                WHERE ShelfKey = @prmShelfKey
                  AND ReadingNookShelfID <> @prmReadingNookShelfID)
    SET @Error = 'Another nook already uses that name.'

IF @Error IS NOT NULL BEGIN
    SELECT 0 AS ReadingNookShelfID, @Error AS ErrorMessage
    RETURN
END

IF @prmAutoPurgeDays IS NULL OR @prmAutoPurgeDays < 0 SET @prmAutoPurgeDays = 0

IF @prmReadingNookShelfID > 0 BEGIN
    -- ShelfKey is deliberately NOT updated: it names the folder on disk.
    UPDATE dbo.ReadingNookShelf
    SET ShelfLabel      = @prmShelfLabel,
        Description     = @prmDescription,
        SortOrder       = @prmSortOrder,
        IsActive        = @prmIsActive,
        AllowUpload     = @prmAllowUpload,
        AllowMoveIn     = @prmAllowMoveIn,
        AllowMoveOut    = @prmAllowMoveOut,
        AllowRename     = @prmAllowRename,
        AllowEdit       = @prmAllowEdit,
        AllowDelete     = @prmAllowDelete,
        AllowPrint      = @prmAllowPrint,
        AllowEmail      = @prmAllowEmail,
        IsWebVisible    = @prmIsWebVisible,
        IncludeInSearch = @prmIncludeInSearch,
        AutoPurgeDays   = @prmAutoPurgeDays,
        ModifiedDate    = GETDATE(),
        ModifiedBy      = @prmModifiedBy
    WHERE ReadingNookShelfID = @prmReadingNookShelfID

    IF @@ROWCOUNT = 0 BEGIN
        SELECT 0 AS ReadingNookShelfID, 'That nook no longer exists.' AS ErrorMessage
        RETURN
    END
END ELSE BEGIN
    INSERT INTO dbo.ReadingNookShelf
        (ShelfKey, ShelfLabel, Description, SortOrder, IsActive,
         AllowUpload, AllowMoveIn, AllowMoveOut, AllowRename, AllowEdit,
         AllowDelete, AllowPrint, AllowEmail, IsWebVisible, IncludeInSearch,
         AutoPurgeDays, CreatedDate, ModifiedDate, ModifiedBy)
    VALUES
        (@prmShelfKey, @prmShelfLabel, @prmDescription, @prmSortOrder, @prmIsActive,
         @prmAllowUpload, @prmAllowMoveIn, @prmAllowMoveOut, @prmAllowRename, @prmAllowEdit,
         @prmAllowDelete, @prmAllowPrint, @prmAllowEmail, @prmIsWebVisible, @prmIncludeInSearch,
         @prmAutoPurgeDays, GETDATE(), GETDATE(), @prmModifiedBy)

    SET @prmReadingNookShelfID = SCOPE_IDENTITY()
END

SELECT @prmReadingNookShelfID AS ReadingNookShelfID, NULL AS ErrorMessage

GO
SET QUOTED_IDENTIFIER ON
GO
SET ANSI_NULLS ON
GO
