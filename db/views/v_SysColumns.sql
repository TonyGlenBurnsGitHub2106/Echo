-- Story 5653 (Echo), Story 7055 (2026-12-10): copied unchanged from Leonardo's LeonardoConsolidated\SQL\SQL Views\v_SysColumns.sql,
-- same name, so schema questions are asked the same way in both databases.
IF EXISTS (SELECT * FROM sys.views WHERE object_id = OBJECT_ID(N'[dbo].[v_SysColumns]'))
DROP VIEW [dbo].[v_SysColumns]
GO

SET ANSI_NULLS ON
GO

SET QUOTED_IDENTIFIER ON
GO


CREATE VIEW [dbo].[v_SysColumns] AS

/*

TEST
----

  SELECT alf.IsPrimaryKeyColumn, alf.IsClusteredIndexColumn, alf.*
  FROM v_SysColumns alf
  WHERE alf.TableName = 'GL_Account'

HISTORY

Date Developer Description
---------- ------------- ------------------------------------------------------------------
01/01/2003 TBurns column view 

*/

WITH cons AS (
  SELECT c.parent_object_id, c.[definition] AS DefaultValue, c.parent_column_id, c.[name] AS DefaultConstraintName
  FROM sys.default_constraints c
)
SELECT t.[Name] AS TableName,
  c.[Name] AS ColumnName,
  tt.[Name] AS TypeName,
  c.max_length AS ColumnLength,
  c.Is_Nullable, c.Is_Identity, c.Is_Computed, c.max_length, c.Precision, c.Scale,
  cons.DefaultValue,
  cons.DefaultConstraintName,
  cons2.CONSTRAINT_NAME,
  sh.name AS SchemaName,
  ep.value AS ExtendedPropertyValue,
  c.column_id, c.[object_id],
  t.create_date AS TableCreatedDate,
  CASE
  WHEN EXISTS (
  SELECT 1
  FROM sys.index_columns ic
  INNER JOIN sys.indexes i ON i.index_id = ic.index_id AND i.object_id = ic.object_id
  WHERE i.is_primary_key = 1 AND ic.object_id = c.[object_id] AND ic.column_id = c.column_id
  ) THEN 1
  ELSE 0
  END AS IsPrimaryKeyColumn,
  CASE
  WHEN EXISTS (
  SELECT 1
  FROM sys.index_columns ic
  INNER JOIN sys.indexes i ON i.index_id = ic.index_id AND i.object_id = ic.object_id
  WHERE i.[type] = 1 AND ic.object_id = c.[object_id] AND ic.column_id = c.column_id
  ) THEN 1
  ELSE 0
  END AS IsClusteredIndexColumn
FROM Sys.Columns c
INNER JOIN sys.Tables t ON t.[object_id] = c.[Object_id]
INNER JOIN sys.Types tt ON tt.user_type_id = c.user_type_id
INNER JOIN sys.schemas sh ON sh.[schema_id] = t.[schema_id]
LEFT JOIN cons ON cons.parent_object_id = c.[object_id] AND cons.parent_column_id = c.column_id
OUTER APPLY (
  SELECT straint.CONSTRAINT_NAME
  FROM INFORMATION_SCHEMA.CONSTRAINT_COLUMN_USAGE straint
  WHERE straint.TABLE_NAME = t.[Name] AND straint.COLUMN_NAME = c.[Name]
) cons2
LEFT JOIN sys.extended_properties ep ON ep.major_id = c.object_id
  AND ep.minor_id = c.column_id
  AND ep.class = 1
  AND ep.name = 'MS_Description'


GO
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
