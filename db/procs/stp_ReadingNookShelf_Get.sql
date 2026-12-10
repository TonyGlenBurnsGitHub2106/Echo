SET QUOTED_IDENTIFIER ON
GO
SET ANSI_NULLS ON
GO

IF EXISTS (SELECT 1 FROM dbo.sysobjects WHERE id = OBJECT_ID(N'[dbo].[stp_ReadingNookShelf_Get]') AND OBJECTPROPERTY(id, N'IsProcedure') = 1)
    DROP PROCEDURE dbo.stp_ReadingNookShelf_Get
GO

CREATE PROCEDURE dbo.stp_ReadingNookShelf_Get
    @prmReadingNookShelfID INT        = 0,
    @prmShelfKey           VARCHAR(40) = NULL
AS

/*

Fetch one shelf by id, or by key when the id is 0. The key lookup is what the
web service uses to resolve an API "view" name to its folder and feature flags.

TEST
----

    EXEC stp_ReadingNookShelf_Get @prmReadingNookShelfID = 1
    EXEC stp_ReadingNookShelf_Get 0, 'recipes'

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
07/26/2026  Stewart      Get one Reading Nook shelf by id or key (Story 2304).

*/

SET NOCOUNT ON

SELECT ReadingNookShelfID,
       ShelfKey,
       ShelfLabel,
       Description,
       SortOrder,
       IsActive,
       AllowUpload,
       AllowMoveIn,
       AllowMoveOut,
       AllowRename,
       AllowEdit,
       AllowDelete,
       AllowPrint,
       AllowEmail,
       IsWebVisible,
       IncludeInSearch,
       AutoPurgeDays,
       CreatedDate,
       ModifiedDate,
       ModifiedBy
FROM   dbo.ReadingNookShelf
WHERE  (@prmReadingNookShelfID > 0 AND ReadingNookShelfID = @prmReadingNookShelfID)
    OR (@prmReadingNookShelfID = 0 AND @prmShelfKey IS NOT NULL AND ShelfKey = @prmShelfKey)

GO
SET QUOTED_IDENTIFIER ON
GO
SET ANSI_NULLS ON
GO
