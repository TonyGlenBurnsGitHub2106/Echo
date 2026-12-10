package com.echo;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * Settings -> Update Times (Leonardo Story 7045, Echo Story 5653): what one update took, piece by piece.
 * Update-Echo.ps1 writes them (stp_UpdateRun_Save, one call per update); Echo only reads them.
 */
public final class UpdateRunModels {

    private UpdateRunModels() { }

    /** One step of an update. */
    public record Step(int runId, int number, String name, LocalDateTime started, int ms, String detail) {
        static Step of(Map<String, Object> r) {
            return new Step(SolutionRows.intOf(r, "UpdateRunID"), SolutionRows.intOf(r, "StepNumber"),
                SolutionRows.strOf(r, "StepName"), SolutionRows.dateOf(r, "StartedDate"),
                SolutionRows.intOf(r, "StepMs"), SolutionRows.strOf(r, "Detail"));
        }
    }

    /**
     * One update. wholeMs is the wall clock from the Update button (or the script's start) to the end; stepsMs the sum
     * of the steps; betweenMs the difference, the time no step accounts for.
     */
    public record Run(int id, String releaseTag, String releaseVersion, String fromVersion, String outcome,
                      String message, String startedBy, LocalDateTime requested, LocalDateTime processStart,
                      LocalDateTime finished, int wholeMs, int stepsMs, int betweenMs, String computer, int totalCount,
                      List<Step> steps) {
        static Run of(Map<String, Object> r) {
            return new Run(SolutionRows.intOf(r, "UpdateRunID"), SolutionRows.strOf(r, "ReleaseTag"),
                SolutionRows.strOf(r, "ReleaseVersion"), SolutionRows.strOf(r, "FromVersion"),
                SolutionRows.strOf(r, "OutcomeCode"), SolutionRows.strOf(r, "OutcomeMessage"),
                SolutionRows.strOf(r, "StartedByCode"), SolutionRows.dateOf(r, "RequestedDate"),
                SolutionRows.dateOf(r, "ProcessStartDate"), SolutionRows.dateOf(r, "FinishedDate"),
                SolutionRows.intOf(r, "WholeMs"), SolutionRows.intOf(r, "StepsMs"), SolutionRows.intOf(r, "BetweenMs"),
                SolutionRows.strOf(r, "ComputerName"), SolutionRows.intOf(r, "TotalCount"), List.of());
        }

        Run withSteps(List<Step> s) {
            return new Run(id, releaseTag, releaseVersion, fromVersion, outcome, message, startedBy, requested,
                processStart, finished, wholeMs, stepsMs, betweenMs, computer, totalCount, s);
        }
    }

    /**
     * Where the time goes over the last finished updates: kind is "step", "between" (the time between the steps) or
     * "whole" (the whole update).
     */
    public record Average(String kind, String name, int order, int avgMs, int maxMs, int runCount, int ofRuns) {
        static Average of(Map<String, Object> r) {
            return new Average(SolutionRows.strOf(r, "RowKind"), SolutionRows.strOf(r, "StepName"),
                SolutionRows.intOf(r, "StepOrder"), SolutionRows.intOf(r, "AvgMs"), SolutionRows.intOf(r, "MaxMs"),
                SolutionRows.intOf(r, "RunCount"), SolutionRows.intOf(r, "OfRuns"));
        }
    }
}
