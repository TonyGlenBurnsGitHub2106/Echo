SET QUOTED_IDENTIFIER ON
GO
SET ANSI_NULLS ON
GO

IF EXISTS (SELECT 1 FROM sys.triggers WHERE name = 'trg_ReadingNookShelf_Delete')
    DROP TRIGGER dbo.trg_ReadingNookShelf_Delete
GO
/*

Trigger trg_ReadingNookShelf_Delete on dbo.ReadingNookShelf.

VERSION HISTORY

Date        Developer      Description
----------  -------------  ----------------------------------------------------------
2026-09-11  Stewart Vance  Scripted out of the live database (Story 3487). The object
                           existed only inside the server; this file is now its source.

*/


CREATE TRIGGER dbo.trg_ReadingNookShelf_Delete ON dbo.ReadingNookShelf AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.ReadingNookShelf_LOG (IsInsertion, DeletedDate, ReadingNookShelfID, ShelfKey, ShelfLabel, Description, SortOrder, IsActive,
        AllowUpload, AllowMoveIn, AllowMoveOut, AllowRename, AllowEdit, AllowDelete, AllowPrint, AllowEmail,
        IsWebVisible, IncludeInSearch, AutoPurgeDays, CreatedDate, ModifiedDate, ModifiedBy)
    SELECT 0, GETDATE(), ReadingNookShelfID, ShelfKey, ShelfLabel, Description, SortOrder, IsActive,
        AllowUpload, AllowMoveIn, AllowMoveOut, AllowRename, AllowEdit, AllowDelete, AllowPrint, AllowEmail,
        IsWebVisible, IncludeInSearch, AutoPurgeDays, CreatedDate, ModifiedDate, ModifiedBy FROM Deleted; END;

GO
