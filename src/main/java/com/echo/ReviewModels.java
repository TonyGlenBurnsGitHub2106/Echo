package com.echo;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Story 7051 (Echo, Story 5653): Reviews. Born of SPIKE 7042. A review (R-12) of someone's work, its rounds (cycle 1,
 * 2, 3, 4) and the findings of each round, each finding with WHY it was asked for in a field of its own. Tony
 * (2026-12-09): "Just make it all so if you think it is valuable. I rely on you for first drafts and prototypes."
 */
public final class ReviewModels {

    private ReviewModels() { }

    /** A kind of review (pull request, design, test plan, document ...) and the template a new round starts from. */
    public record Kind(int id, String code, String name, String roundTemplate, int sortOrder, boolean active) { }

    /** One review with its counts, as a list row or the head of the review page. */
    public record Review(int id, String title, String subjectKey, String subjectUrl, int kindId, String kindName,
                         String kindCode, Integer authorContactId, String authorName, Integer secondReviewerContactId,
                         String secondReviewerName, Integer teamId, String teamName, String status, String description,
                         Integer dailyWorkEntryId, String storyTitle, LocalDateTime closedDate, String createdBy,
                         LocalDateTime createdDate, String modifiedBy, LocalDateTime modifiedDate, int roundCount,
                         int findingCount, int openFindings, int openMust, Integer lastRoundNumber,
                         LocalDate lastRoundDate, String lastVerdict) { }

    /** One round (cycle) of a review. verdict: null while it is under way, else changes | approved-comments | approved. */
    public record Round(int id, int reviewId, int number, LocalDate roundDate, String verdict, String summary,
                        Integer dailyWorkNoteId, String createdBy, LocalDateTime createdDate, String modifiedBy,
                        LocalDateTime modifiedDate, int findingCount, int openCount) { }

    /** One finding in one round. originId names the first of a chain carried round to round; status "carried" marks
     *  a row whose live copy is in the next round. */
    public record Finding(int id, int reviewId, int roundId, int roundNumber, Integer carriedFromId, int originId,
                          String severity, String location, String what, String why, String answer, String status,
                          String priorStatus, int sortOrder, String createdBy, LocalDateTime createdDate,
                          String modifiedBy, LocalDateTime modifiedDate) { }

    /** A finding found by the search across every review ("why did I ask for X"). */
    public record FindingHit(int id, int reviewId, String reviewTitle, String subjectKey, String reviewStatus,
                             int roundId, int roundNumber, LocalDate roundDate, String verdict, int originId,
                             Integer firstRoundNumber, String severity, String location, String what, String why,
                             String answer, String status, Integer authorContactId, String authorName, String kindName,
                             LocalDateTime createdDate, LocalDateTime modifiedDate) { }

    public record Link(int id, int reviewId, String url, String name, String createdBy, LocalDateTime createdDate) { }

    /** A review related to another, with why: the same subject, the same person's work, or the same area. */
    public record Related(int id, String title, String subjectKey, String status, String authorName, String kindName,
                          LocalDateTime createdDate, String reason) { }

    /** Everything the review page shows. */
    public record Detail(Review review, List<Round> rounds, List<Finding> findings, List<Link> links) { }

    // ---- what the page sends (boxed types: Jackson refuses a missing primitive) --------------------------------------

    public record ReviewDraft(String title, String subjectKey, String subjectUrl, Integer kindId, Integer authorContactId,
                              Integer secondReviewerContactId, Integer teamId, String description,
                              Integer dailyWorkEntryId) { }

    /** roundDate as yyyy-mm-dd; blank = today. verdict blank = still under way. */
    public record RoundDraft(String roundDate, String verdict, String summary) { }

    public record FindingDraft(String severity, String location, String what, String why, String answer, String status) { }

    public record LinkDraft(String url, String name) { }

    public record KindDraft(String name, String roundTemplate, Boolean active) { }

    public record StatusRequest(String status) { }
}
