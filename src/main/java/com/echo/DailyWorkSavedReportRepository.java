package com.echo;

import com.echo.DailyWorkSavedReportModels.SavedReport;
import com.echo.DailyWorkSavedReportModels.SavedReportDraft;

import java.util.List;

/** Story 6961 (Echo, Story 5653): the saved Daily Work reports, through the stp_DailyWorkSavedReport_* procs. */
public interface DailyWorkSavedReportRepository {

    /** Every saved report, in the order kept. */
    List<SavedReport> list();

    /** Saves a report (id 0 = a new one) and answers its id. A proc refusal is a SaveRefusedException. */
    int save(int id, SavedReportDraft draft, String user);

    /** True when the report was there to delete. */
    boolean delete(int id);
}
