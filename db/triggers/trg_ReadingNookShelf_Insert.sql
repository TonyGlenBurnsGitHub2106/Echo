SET QUOTED_IDENTIFIER ON
GO
SET ANSI_NULLS ON
GO

IF EXISTS (SELECT 1 FROM sys.triggers WHERE name = 'trg_ReadingNookShelf_Insert')
    DROP TRIGGER dbo.trg_ReadingNookShelf_Insert
GO
/*

Trigger trg_ReadingNookShelf_Insert on dbo.ReadingNookShelf.

VERSION HISTORY

Date        Developer      Description
----------  -------------  ----------------------------------------------------------
2026-09-11  Stewart Vance  Scripted out of the live database (Story 3487). The object
                           existed only inside the server; this file is now its source.

*/


CREATE TRIGGER dbo.trg_ReadingNookShelf_Insert ON dbo.ReadingNookShelf AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.ReadingNookShelf_LOG (IsInsertion, ReadingNookShelfID, ShelfKey, ShelfLabel, Description, SortOrder, IsActive,
        AllowUpload, AllowMoveIn, AllowMoveOut, AllowRename, AllowEdit, AllowDelete, AllowPrint, AllowEmail,
        IsWebVisible, IncludeInSearch, AutoPurgeDays, CreatedDate, ModifiedDate, ModifiedBy)
    SELECT 1, ReadingNookShelfID, ShelfKey, ShelfLabel, Description, SortOrder, IsActive,
        AllowUpload, AllowMoveIn, AllowMoveOut, AllowRename, AllowEdit, AllowDelete, AllowPrint, AllowEmail,
        IsWebVisible, IncludeInSearch, AutoPurgeDays, CreatedDate, ModifiedDate, ModifiedBy FROM Inserted; END;

GO
