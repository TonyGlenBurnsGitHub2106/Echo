-- Story 5653 (Echo), Story 7055 (2026-12-10): copied unchanged from Leonardo's LeonardoConsolidated\SQL\SQL Views\v_SysTables.sql,
-- same name, so schema questions are asked the same way in both databases.
SET QUOTED_IDENTIFIER ON
GO
SET ANSI_NULLS ON
GO

IF EXISTS (SELECT 1 FROM sys.views WHERE name = 'v_SysTables')
    DROP VIEW dbo.v_SysTables
GO
/*

View v_SysTables.

VERSION HISTORY

Date        Developer      Description
----------  -------------  ----------------------------------------------------------
2026-09-11  Stewart Vance  Scripted out of the live database (Story 3487). The object
                           existed only inside the server; this file is now its source.

*/




CREATE VIEW [dbo].[v_SysTables]  AS

/*


HISTORY

Date        Developer       Description
----------  -------------   ------------------------------------------------------------------
10/03/2017  TBurns          Like v_syscolumns
10/19/2017  TBurns          MATRIXAR-8104, MATRIXAR-18099, MATRIXAR-17867, MATRIXAR-17878, MATRIXAR-18089
                            Managed Care Work - Inheritance, Edit UI and Contacts Pages. Adding header doc


*/

SELECT DISTINCT t.[Name]     AS TableName,
	          sh.name AS SchemaName, t.*
FROM sys.Tables t
INNER JOIN sys.schemas sh ON sh.[schema_id] = t.[schema_id]

GO
