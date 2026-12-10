SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_ReviewFinding_Delete') IS NOT NULL DROP TRIGGER dbo.trg_ReviewFinding_Delete
GO
/*

Trigger trg_ReviewFinding_Delete on dbo.ReviewFinding.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-09  Felix        Story 7051 (Echo, Story 5653): audit row into ReviewFinding_LOG.

*/

CREATE TRIGGER dbo.trg_ReviewFinding_Delete ON dbo.ReviewFinding AFTER DELETE AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.ReviewFinding_LOG (IsInsertion, DeletedDate, ReviewFindingID, ReviewID, ReviewRoundID, CarriedFromFindingID, OriginFindingID, SeverityCode, Location, WhatText, WhyText, AnswerText, StatusCode, PriorStatusCode, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 0, GETDATE(), ReviewFindingID, ReviewID, ReviewRoundID, CarriedFromFindingID, OriginFindingID, SeverityCode, Location, WhatText, WhyText, AnswerText, StatusCode, PriorStatusCode, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Deleted; END;

GO
