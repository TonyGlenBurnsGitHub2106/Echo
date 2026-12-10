SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.stp_ReviewKind_List') IS NOT NULL DROP PROCEDURE dbo.stp_ReviewKind_List
GO
CREATE PROCEDURE dbo.stp_ReviewKind_List
AS

/*

TEST
----

    EXEC stp_ReviewKind_List

VERSION HISTORY

Date        Developer    Description
----------  -----------  ------------------------------------------------------------------------------------------
12/09/2026  Felix        Story 7051 (Echo, Story 5653): the kinds of review (pull request, design, test plan,
                         document ...) with the template each one starts a round with. Active ones first.

*/

SET NOCOUNT ON

SELECT  ReviewKindID, KindCode, KindName, RoundTemplate, SortOrder, IsActive
FROM    dbo.ReviewKind
ORDER BY IsActive DESC, SortOrder, KindName

GO
