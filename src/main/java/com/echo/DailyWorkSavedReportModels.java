package com.echo;

import java.time.LocalDateTime;

/**
 * Story 6961 (Echo, Story 5653): a Daily Work report saved under a name. Tony (2026-12-05): "It will be a report that
 * I name and it saves the params I selected for it ... That report would show on the Saved Reports Tab and if I
 * wanted to run it, I could select it from the menu to print."
 */
public final class DailyWorkSavedReportModels {

    private DailyWorkSavedReportModels() { }

    /** One saved report. params: the Reports tab's choices as a JSON object (the page reads and writes it). */
    public record SavedReport(int id, String name, String description, String reportKey, String params, int sortOrder,
                              String createdBy, LocalDateTime createdDate, String modifiedBy, LocalDateTime modifiedDate) { }

    /** What a save sends: a name, what it is for (optional), the report it runs and its choices. */
    public record SavedReportDraft(String name, String description, String reportKey, String params) { }
}
