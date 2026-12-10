package com.echo;

import com.echo.UpdateRunModels.Average;
import com.echo.UpdateRunModels.Run;
import com.echo.UpdateRunModels.Step;

import java.util.List;

/** Reads the update times Update-Echo.ps1 saves (Leonardo Story 7045, Echo Story 5653). */
public interface UpdateRunRepository {

    /** One page of updates, newest first; each carries TotalCount. */
    List<Run> list(int offset, int pageSize);

    /** The steps of the updates on the same page, in step order. */
    List<Step> stepsForPage(int offset, int pageSize);

    /** Average and longest time of each step over the last {@code lastN} finished updates. */
    List<Average> averages(int lastN);
}
