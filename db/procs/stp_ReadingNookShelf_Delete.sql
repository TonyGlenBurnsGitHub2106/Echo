SET QUOTED_IDENTIFIER ON
GO
SET ANSI_NULLS ON
GO

IF EXISTS (SELECT 1 FROM dbo.sysobjects WHERE id = OBJECT_ID(N'[dbo].[stp_ReadingNookShelf_Delete]') AND OBJECTPROPERTY(id, N'IsProcedure') = 1)
    DROP PROCEDURE dbo.stp_ReadingNookShelf_Delete
GO

CREATE PROCEDURE dbo.stp_ReadingNookShelf_Delete
    @prmReadingNookShelfID INT
AS

/*

Remove a user-created Reading Nook shelf row. The folder on disk is NOT touched
by this proc -- the caller (the web service) refuses the delete unless the
folder is empty, and the folder itself is left in place afterwards so no file
can ever be lost through this path. The delete trigger keeps a full copy of the
row in ReadingNookShelf_LOG.

TEST
----

    EXEC stp_ReadingNookShelf_Delete @prmReadingNookShelfID = 1

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
07/26/2026  Stewart      Delete a Reading Nook shelf row (Story 2304).

*/

SET NOCOUNT ON

DELETE FROM dbo.ReadingNookShelf
WHERE ReadingNookShelfID = @prmReadingNookShelfID

GO
SET QUOTED_IDENTIFIER ON
GO
SET ANSI_NULLS ON
GO
