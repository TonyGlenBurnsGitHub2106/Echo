SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.vw_MeetingFileFiled') IS NOT NULL DROP VIEW dbo.vw_MeetingFileFiled
GO
CREATE VIEW dbo.vw_MeetingFileFiled
AS

/*

Story 6949: one row per file on a meeting, with everything the meeting's Files tab groups, sorts and
filters on: the file, its filing (category, Important, document date; no filing row = Staging), the category's
name, color and order, the extension and its type family. The twin of vw_SolutionFileFiled, on Daily Work's own
tables (MeetingFile / MeetingFileFiling / MeetingFileCategory). FileNotes is a 300-character pmeeting only.

TEST
----

    SELECT TOP 20 * FROM dbo.vw_MeetingFileFiled

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------
2026-12-04  Felix        New (Story 6949: Daily Work Files tab, Solutions' Files tab duplicated on its own tables).
2026-12-13  Felix        New (Story 7091: Reviews Files tab, copied from vw_DailyWorkFileFiled onto Review's own tables).
2026-12-17  Felix        New (Leonardo Story 7115: a meeting's Files tab, copied from vw_ReviewFileFiled onto Meeting's own tables).

*/

SELECT  f.MeetingFileID,
        f.MeetingID,
        ISNULL(f.FileTitle, '')                     AS FileTitle,
        ISNULL(f.OriginalFileName, '')              AS OriginalFileName,
        f.ContentType,
        ISNULL(f.FileSizeBytes, 0)                  AS FileSizeBytes,
        LEFT(ISNULL(f.FileNotes, ''), 300)          AS NotesPmeeting,
        f.UploadedBy                                AS UploadedByCode,
        f.UploadedBy                                AS UploadedByName,
        f.CurrentVersionNumber,
        f.CreatedDate,
        f.ModifiedDate,
        fl.MeetingFileCategoryID                  AS FileCategoryID,
        c.CategoryName,
        ISNULL(c.ColorHex, '')                      AS CategoryColor,
        ISNULL(c.SortOrder, 0)                      AS CategorySortOrder,
        CAST(CASE WHEN fl.MeetingFileCategoryID IS NULL THEN 1 ELSE 0 END AS BIT) AS IsStaged,
        fl.DocumentDate,
        ISNULL(fl.IsImportant, CAST(0 AS BIT))      AS IsImportant,
        fl.FiledDate,
        ISNULL(fl.DocumentDate, CAST(f.CreatedDate AS DATE)) AS EffectiveDate,
        e.Ext,
        CASE WHEN e.Ext = 'PDF'                                                 THEN 'PDF'
             WHEN e.Ext IN ('JPG','JPEG','PNG','GIF','HEIC','WEBP','BMP','TIF','TIFF','SVG') THEN 'Images'
             WHEN e.Ext IN ('DOC','DOCX','RTF','TXT','MD','ODT','LOG')           THEN 'Documents'
             WHEN e.Ext IN ('XLS','XLSX','CSV','ODS')                            THEN 'Spreadsheets'
             WHEN e.Ext IN ('HTML','HTM','MHT')                                  THEN 'Web pages'
             WHEN e.Ext IN ('MP3','M4A','WAV','MP4','MOV','AVI','WEBM')          THEN 'Audio and video'
             ELSE 'Other' END                       AS TypeFamily,
        CASE WHEN e.Ext = 'PDF'                                                 THEN 1
             WHEN e.Ext IN ('JPG','JPEG','PNG','GIF','HEIC','WEBP','BMP','TIF','TIFF','SVG') THEN 2
             WHEN e.Ext IN ('DOC','DOCX','RTF','TXT','MD','ODT','LOG')           THEN 3
             WHEN e.Ext IN ('XLS','XLSX','CSV','ODS')                            THEN 4
             WHEN e.Ext IN ('HTML','HTM','MHT')                                  THEN 5
             WHEN e.Ext IN ('MP3','M4A','WAV','MP4','MOV','AVI','WEBM')          THEN 6
             ELSE 9 END                             AS TypeFamilyRank
FROM    dbo.MeetingFile f
        LEFT JOIN dbo.MeetingFileFiling fl    ON fl.MeetingFileID = f.MeetingFileID
        LEFT JOIN dbo.MeetingFileCategory c   ON c.MeetingFileCategoryID = fl.MeetingFileCategoryID
        CROSS APPLY (SELECT ISNULL(f.OriginalFileName, '') AS Leaf) l
        CROSS APPLY (SELECT CASE WHEN CHARINDEX('.', l.Leaf) > 0
                                 THEN UPPER(RIGHT(l.Leaf, CHARINDEX('.', REVERSE(l.Leaf)) - 1))
                                 ELSE '' END AS Ext) e

GO
