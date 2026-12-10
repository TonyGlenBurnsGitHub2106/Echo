package com.echo;

import com.echo.ReviewModels.Finding;
import com.echo.ReviewModels.FindingDraft;
import com.echo.ReviewModels.FindingHit;
import com.echo.ReviewModels.Kind;
import com.echo.ReviewModels.Link;
import com.echo.ReviewModels.Related;
import com.echo.ReviewModels.Review;
import com.echo.ReviewModels.ReviewDraft;
import com.echo.ReviewModels.Round;

import java.time.LocalDate;
import java.util.List;

/** Story 7051 (Echo, Story 5653): Reviews, through the stp_Review* procs. A proc refusal is a SaveRefusedException. */
public interface ReviewRepository {

    List<Kind> kinds();

    int saveKind(int id, String name, String roundTemplate, boolean active, String user);

    /** status: active (not closed) | open | changes | approved | closed | all. Null filters are ignored. */
    List<Review> search(String text, String status, Integer contactId, Integer kindId, int top);

    /** Story 7061: the reviews tied to one Daily Work story, every status. */
    List<Review> forStory(int entryId);

    /** One review by id, whatever its status; null when it is gone. */
    Review get(int id);

    int save(int id, ReviewDraft draft, String user);

    boolean setStatus(int id, String status, String user);

    boolean delete(int id);

    List<Related> related(int id);

    List<Round> rounds(int reviewId);

    /** Starts the next round, carrying the last round's open findings in. Answers the new round's id. */
    int startRound(int reviewId, LocalDate day, String summary, String user);

    boolean saveRound(int roundId, LocalDate day, String verdict, String summary, String user);

    boolean deleteRound(int roundId, String user);

    List<Finding> findings(int reviewId);

    /** Adds (id 0, to roundId) or changes a finding. Answers its id. */
    int saveFinding(int id, int roundId, FindingDraft draft, String user);

    boolean setFindingStatus(int id, String status, String user);

    boolean deleteFinding(int id, String user);

    /** status: live (default) | open | fixed | wontfix | disputed | all. */
    List<FindingHit> searchFindings(String text, String status, String severity, Integer contactId, int top);

    List<Link> links(int reviewId);

    int addLink(int reviewId, String url, String name, String user);

    boolean deleteLink(int linkId);
}
