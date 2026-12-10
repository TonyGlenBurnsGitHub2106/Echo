package com.echo;

import com.echo.ReviewModels.Detail;
import com.echo.ReviewModels.Finding;
import com.echo.ReviewModels.FindingDraft;
import com.echo.ReviewModels.FindingHit;
import com.echo.ReviewModels.Kind;
import com.echo.ReviewModels.KindDraft;
import com.echo.ReviewModels.Link;
import com.echo.ReviewModels.LinkDraft;
import com.echo.ReviewModels.Related;
import com.echo.ReviewModels.Review;
import com.echo.ReviewModels.ReviewDraft;
import com.echo.ReviewModels.Round;
import com.echo.ReviewModels.RoundDraft;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Set;

/**
 * Story 7051 (Echo, Story 5653): Reviews. This checks what is sent (sizes, the codes a field takes, dates); the procs
 * check that the records it names are there, refuse double posts, carry findings round to round and write the round's
 * note on a linked Daily Work story.
 */
@Service
public class ReviewService {

    static final int TITLE_MAX = 200;
    static final int KEY_MAX = 100;
    static final int URL_MAX = 1000;
    static final int LOCATION_MAX = 400;
    static final int LINK_NAME_MAX = 200;
    static final int KIND_NAME_MAX = 100;
    static final int TEXT_MAX = 100_000;

    static final Set<String> REVIEW_STATUSES = Set.of("open", "changes", "approved", "closed");
    static final Set<String> SEARCH_STATUSES = Set.of("active", "open", "changes", "approved", "closed", "all");
    static final Set<String> VERDICTS = Set.of("changes", "approved-comments", "approved");
    static final Set<String> SEVERITIES = Set.of("must", "should", "nit", "question", "praise");
    static final Set<String> FINDING_STATUSES = Set.of("open", "fixed", "wontfix", "disputed");
    static final Set<String> FINDING_SEARCH_STATUSES = Set.of("live", "open", "fixed", "wontfix", "disputed", "all");

    private final ReviewRepository repo;

    public ReviewService(ReviewRepository repo) { this.repo = repo; }

    // ---- kinds (the templates) ---------------------------------------------------------------------------------------

    public List<Kind> kinds() { return repo.kinds(); }

    public Kind saveKind(int id, KindDraft d, String user) {
        if (d == null) throw new IllegalArgumentException("Nothing to save.");
        String name = trim(d.name());
        if (name.isEmpty()) throw new IllegalArgumentException("Give the kind of review a name.");
        if (name.length() > KIND_NAME_MAX) throw new IllegalArgumentException("A kind's name holds " + KIND_NAME_MAX + " characters at most.");
        String tpl = trim(d.roundTemplate());
        if (tpl.length() > TEXT_MAX) throw new IllegalArgumentException("That template is too long.");
        int saved = repo.saveKind(Math.max(id, 0), name, tpl.isEmpty() ? null : tpl, d.active() == null || d.active(), user);
        return repo.kinds().stream().filter(k -> k.id() == saved).findFirst()
            .orElseThrow(() -> new SaveRefusedException("That kind of review is no longer in Echo. Nothing was saved."));
    }

    // ---- reviews -----------------------------------------------------------------------------------------------------

    public List<Review> search(String text, String status, Integer contactId, Integer kindId, int top) {
        String st = trim(status).toLowerCase();
        if (st.isEmpty()) st = "active";
        if (!SEARCH_STATUSES.contains(st)) throw new IllegalArgumentException("Show active, open, changes, approved, closed or all reviews.");
        String q = trim(text);
        if (q.length() > 200) q = q.substring(0, 200);
        return repo.search(q.isEmpty() ? null : q, st, positive(contactId), positive(kindId), top <= 0 || top > 2000 ? 500 : top);
    }

    /** Story 7061: the reviews tied to one Daily Work story (W-n), closed ones too. */
    public List<Review> forStory(int entryId) {
        if (entryId <= 0) throw new IllegalArgumentException("Name the story.");
        return repo.forStory(entryId);
    }

    /** The review page: the review, its rounds, every finding (carried rows included) and its links. Null when gone. */
    public Detail detail(int id) {
        Review r = id > 0 ? repo.get(id) : null;
        if (r == null) return null;
        return new Detail(r, repo.rounds(id), repo.findings(id), repo.links(id));
    }

    public Review save(int id, ReviewDraft draft, String user) {
        ReviewDraft d = check(draft);
        int saved = repo.save(Math.max(id, 0), d, user);
        Review r = repo.get(saved);
        if (r == null) throw new SaveRefusedException("That review is no longer in Echo. Nothing was saved.");
        return r;
    }

    static ReviewDraft check(ReviewDraft d) {
        if (d == null) throw new IllegalArgumentException("Nothing to save.");
        String title = trim(d.title());
        if (title.isEmpty()) throw new IllegalArgumentException("Give the review a title.");
        if (title.length() > TITLE_MAX) throw new IllegalArgumentException("A title holds " + TITLE_MAX + " characters at most.");
        String key = trim(d.subjectKey());
        if (key.length() > KEY_MAX) throw new IllegalArgumentException("A subject key holds " + KEY_MAX + " characters at most.");
        String url = trim(d.subjectUrl());
        if (url.length() > URL_MAX) throw new IllegalArgumentException("An address holds " + URL_MAX + " characters at most.");
        if (!url.isEmpty()) refuseScript(url);
        if (d.kindId() == null || d.kindId() <= 0) throw new IllegalArgumentException("Pick the kind of review.");
        String desc = trim(d.description());
        if (desc.length() > TEXT_MAX) throw new IllegalArgumentException("That description is too long.");
        return new ReviewDraft(title, key.isEmpty() ? null : key, url.isEmpty() ? null : url, d.kindId(),
            positive(d.authorContactId()), positive(d.secondReviewerContactId()), positive(d.teamId()),
            desc.isEmpty() ? null : desc, positive(d.dailyWorkEntryId()));
    }

    public Review setStatus(int id, String status, String user) {
        String st = trim(status).toLowerCase();
        if (!REVIEW_STATUSES.contains(st)) throw new IllegalArgumentException("A review is open, changes requested, approved or closed.");
        if (!repo.setStatus(id, st, user)) return null;
        return repo.get(id);
    }

    public boolean delete(int id) { return id > 0 && repo.delete(id); }

    public List<Related> related(int id) { return repo.related(id); }

    // ---- rounds ------------------------------------------------------------------------------------------------------

    /** Starts the next round. A blank summary takes the kind's template. Answers the review page. */
    public Detail startRound(int reviewId, RoundDraft draft, String user) {
        Review r = repo.get(reviewId);
        if (r == null) return null;
        LocalDate day = day(draft == null ? null : draft.roundDate());
        String summary = trim(draft == null ? null : draft.summary());
        if (summary.length() > TEXT_MAX) throw new IllegalArgumentException("That summary is too long.");
        if (summary.isEmpty()) {
            summary = repo.kinds().stream().filter(k -> k.id() == r.kindId()).map(Kind::roundTemplate)
                .filter(t -> t != null && !t.isBlank()).findFirst().orElse("");
        }
        repo.startRound(reviewId, day, summary.isEmpty() ? null : summary, user);
        return detail(reviewId);
    }

    public boolean saveRound(int roundId, RoundDraft draft, String user) {
        if (draft == null) throw new IllegalArgumentException("Nothing to save.");
        LocalDate day = day(draft.roundDate());
        String v = trim(draft.verdict()).toLowerCase();
        if (!v.isEmpty() && !VERDICTS.contains(v)) throw new IllegalArgumentException("A verdict is changes requested, approved with comments or approved.");
        String summary = trim(draft.summary());
        if (summary.length() > TEXT_MAX) throw new IllegalArgumentException("That summary is too long.");
        return repo.saveRound(roundId, day, v.isEmpty() ? null : v, summary.isEmpty() ? null : summary, user);
    }

    public boolean deleteRound(int roundId, String user) { return roundId > 0 && repo.deleteRound(roundId, user); }

    // ---- findings ----------------------------------------------------------------------------------------------------

    public int saveFinding(int id, int roundId, FindingDraft draft, String user) {
        FindingDraft d = check(draft);
        return repo.saveFinding(Math.max(id, 0), roundId, d, user);
    }

    static FindingDraft check(FindingDraft d) {
        if (d == null) throw new IllegalArgumentException("Nothing to save.");
        String sev = trim(d.severity()).toLowerCase();
        if (!SEVERITIES.contains(sev)) throw new IllegalArgumentException("Pick how much it matters: must fix, should, nit, question or praise.");
        String st = trim(d.status()).toLowerCase();
        if (st.isEmpty()) st = "open";
        if (!FINDING_STATUSES.contains(st)) throw new IllegalArgumentException("A finding is open, fixed, won't fix or disputed.");
        String what = trim(d.what());
        if (what.isEmpty()) throw new IllegalArgumentException("Say what to change.");
        String why = trim(d.why());
        if (why.isEmpty() && (sev.equals("must") || sev.equals("should")))
            throw new IllegalArgumentException("Say why. A must fix or a should always carries its reason.");
        String loc = trim(d.location());
        if (loc.length() > LOCATION_MAX) throw new IllegalArgumentException("Where holds " + LOCATION_MAX + " characters at most.");
        String ans = trim(d.answer());
        if (what.length() > TEXT_MAX || why.length() > TEXT_MAX || ans.length() > TEXT_MAX)
            throw new IllegalArgumentException("That finding is too long.");
        return new FindingDraft(sev, loc.isEmpty() ? null : loc, what, why.isEmpty() ? null : why, ans.isEmpty() ? null : ans, st);
    }

    public boolean setFindingStatus(int id, String status, String user) {
        String st = trim(status).toLowerCase();
        if (!FINDING_STATUSES.contains(st)) throw new IllegalArgumentException("A finding is open, fixed, won't fix or disputed.");
        return repo.setFindingStatus(id, st, user);
    }

    public boolean deleteFinding(int id, String user) { return id > 0 && repo.deleteFinding(id, user); }

    public List<FindingHit> searchFindings(String text, String status, String severity, Integer contactId, int top) {
        String st = trim(status).toLowerCase();
        if (st.isEmpty()) st = "live";
        if (!FINDING_SEARCH_STATUSES.contains(st)) throw new IllegalArgumentException("Show live, open, fixed, won't fix, disputed or all findings.");
        String sev = trim(severity).toLowerCase();
        if (!sev.isEmpty() && !SEVERITIES.contains(sev)) throw new IllegalArgumentException("Pick must fix, should, nit, question or praise.");
        String q = trim(text);
        if (q.length() > 200) q = q.substring(0, 200);
        return repo.searchFindings(q.isEmpty() ? null : q, st, sev.isEmpty() ? null : sev, positive(contactId),
            top <= 0 || top > 2000 ? 500 : top);
    }

    /** The finding the page just saved, by id, from its review. */
    public Finding finding(int reviewId, int findingId) {
        return repo.findings(reviewId).stream().filter(f -> f.id() == findingId).findFirst().orElse(null);
    }

    // ---- links -------------------------------------------------------------------------------------------------------

    public List<Link> addLink(int reviewId, LinkDraft d, String user) {
        if (d == null) throw new IllegalArgumentException("Nothing to save.");
        String url = trim(d.url());
        if (url.isEmpty()) throw new IllegalArgumentException("Give the link its address.");
        if (url.length() > URL_MAX) throw new IllegalArgumentException("An address holds " + URL_MAX + " characters at most.");
        refuseScript(url);
        String name = trim(d.name());
        if (name.length() > LINK_NAME_MAX) throw new IllegalArgumentException("A link's name holds " + LINK_NAME_MAX + " characters at most.");
        repo.addLink(reviewId, url, name.isEmpty() ? null : name, user);
        return repo.links(reviewId);
    }

    public boolean deleteLink(int linkId) { return linkId > 0 && repo.deleteLink(linkId); }

    // ---- helpers -----------------------------------------------------------------------------------------------------

    static LocalDate day(String s) {
        String t = trim(s);
        if (t.isEmpty()) return LocalDate.now();
        try { return LocalDate.parse(t.length() > 10 ? t.substring(0, 10) : t); }
        catch (DateTimeParseException e) { throw new IllegalArgumentException("That day could not be read. Use the date picker."); }
    }

    static void refuseScript(String url) {
        String low = url.replace(" ", "").toLowerCase();
        if (low.startsWith("javascript:") || low.startsWith("vbscript:") || low.startsWith("data:"))
            throw new IllegalArgumentException("That kind of address cannot be a link.");
    }

    private static Integer positive(Integer v) { return v == null || v <= 0 ? null : v; }
    private static String trim(String s) { return s == null ? "" : s.strip(); }
}
