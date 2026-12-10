SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
IF OBJECT_ID('dbo.trg_ReviewFinding_Insert') IS NOT NULL DROP TRIGGER dbo.trg_ReviewFinding_Insert
GO
/*

Trigger trg_ReviewFinding_Insert on dbo.ReviewFinding.

VERSION HISTORY

Date        Developer    Description
----------  -----------  ----------------------------------------------------------
2026-12-09  Felix        Story 7051 (Echo, Story 5653): audit row into ReviewFinding_LOG.

*/

CREATE TRIGGER dbo.trg_ReviewFinding_Insert ON dbo.ReviewFinding AFTER INSERT AS
BEGIN SET NOCOUNT ON;
    INSERT INTO dbo.ReviewFinding_LOG (IsInsertion, ReviewFindingID, ReviewID, ReviewRoundID, CarriedFromFindingID, OriginFindingID, SeverityCode, Location, WhatText, WhyText, AnswerText, StatusCode, PriorStatusCode, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate)
    SELECT 1, ReviewFindingID, ReviewID, ReviewRoundID, CarriedFromFindingID, OriginFindingID, SeverityCode, Location, WhatText, WhyText, AnswerText, StatusCode, PriorStatusCode, SortOrder, CreatedBy, CreatedDate, ModifiedBy, ModifiedDate FROM Inserted; END;

GO
