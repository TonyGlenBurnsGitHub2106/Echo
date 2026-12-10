SET QUOTED_IDENTIFIER ON
GO
SET ANSI_NULLS ON
GO

IF EXISTS (SELECT 1 FROM dbo.sysobjects WHERE id = OBJECT_ID(N'[dbo].[stp_ReadingNookShelf_List]') AND OBJECTPROPERTY(id, N'IsProcedure') = 1)
    DROP PROCEDURE dbo.stp_ReadingNookShelf_List
GO

CREATE PROCEDURE dbo.stp_ReadingNookShelf_List
    @prmActiveOnly BIT = 0
AS

/*

TEST
----

    EXEC stp_ReadingNookShelf_List
    EXEC stp_ReadingNookShelf_List @prmActiveOnly = 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
07/26/2026  Stewart      List user-created Reading Nook shelves, tab order first (Story 2304).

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
WHERE  (@prmActiveOnly = 0 OR IsActive = 1)
ORDER BY SortOrder, ShelfLabel

GO
SET QUOTED_IDENTIFIER ON
GO
SET ANSI_NULLS ON
GO
