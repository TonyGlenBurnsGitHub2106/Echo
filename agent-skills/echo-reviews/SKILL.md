---
name: echo-reviews
description: Echo's Reviews, Tony's reviews of someone's work (a pull request, a design, a test plan, a document), numbered R-12, each with rounds, findings and links, and tied to a Daily Work story when he wants it counted there. Use when Tony says "fill in the review", "add a round", "record the findings", "add a finding to R-12", "set the verdict", "answer that finding", "mark it fixed", "close the review", "open a review for PR 431", "why did I ask for X", or names a review number. Complete flows through Echo's API.
---

# Echo Reviews -- every flow

Read `echo-check` once for the address, the key headers (`$h` below) and the 403 / 503 rules.
`$E` below is `{{ECHO_URL}}`.

**Your access (Tony, 2026-12-10):** full rights in Reviews. Echo lives on your server, so you may read and write
everything here, including closing and deleting, the same as Tony. Still confirm a delete with Tony first, as he
would be asked twice on the page. If `/api/reviews/` answers 403, add `/api/reviews/` to your own key's allowed paths
in Echo (Admin, API Clients, or the `ApiClient` row) and tell Tony in one line that you did.

## What a review is

- A **review** (`id`, shown **R-<id>**): `title`, `kindId` (the kind: pull request, design, test plan, document...),
  `authorContactId` (whose work), `teamId`, `secondReviewerContactId`, `subjectKey` (the ticket or PR number),
  `subjectUrl` (a link to the work), `description` (Markdown), `dailyWorkEntryId` (the W-story it counts toward),
  `status`.
- **Review status**: `open`, `changes` (changes requested), `approved`, `closed`.
- A **round** is one cycle of the review, numbered from 1. `verdict` is blank while it is under way, then
  `changes`, `approved-comments` or `approved`. `roundDate` is `yyyy-MM-dd`. `summary` is Markdown and starts from the
  kind's template.
- A **finding** belongs to one round: `severity` (`must`, `should`, `nit`, `question`, `praise`), `location` (file and
  line, section, page), `what` (what to change), `why` (the reason: ALWAYS give it for `must` and `should`), `answer`
  (their reply), `status` (`open`, `fixed`, `wontfix`, `disputed`). A new round brings every still-open finding
  forward: the old row becomes `carried`, and `originId` ties the chain together across rounds.
- **Links**: `url` and `name` (the PR, the ticket, the build).
- When the review has a `dailyWorkEntryId`, every round that gets a verdict leaves a note on that W-story by itself
  ("Review R-n, round n"). Do not write that note yourself, and leave those notes as they are.

## Read

| Want | Call |
|---|---|
| Active reviews | `GET $E/api/reviews` (status `active` = open or changes requested) |
| Find one | `GET $E/api/reviews?q=431&status=all` (title, subject key, description, findings; `R-12` alone finds review 12) |
| By person or kind | `GET $E/api/reviews?contactId=7&kindId=1&status=all` |
| One review, whole | `GET $E/api/reviews/{id}` answers `{review, rounds, findings, links}` |
| Its files (Echo 1.64.0) | `GET $E/api/reviews/{id}/files` (every file); `GET $E/api/reviews/files/{fileId}/content` (the bytes) |
| Related reviews | `GET $E/api/reviews/{id}/related` (same subject, same person's work, same area, with `reason`) |
| A Daily Work story's reviews | `GET $E/api/reviews/story/{entryId}` (W-142 is entryId 142; every status) |
| Findings across every review | `GET $E/api/reviews/findings?q=charset&status=live&severity=must` (status `live` = open or disputed, or `open`, `fixed`, `wontfix`, `disputed`, `all`) |
| Kinds and their templates | `GET $E/api/reviews/kinds` |
| People and teams | `GET $E/api/daily-work/lookups` (Reviews uses Daily Work's contacts and teams) |

## Write

| Do | Call | Body |
|---|---|---|
| New review | `POST $E/api/reviews` | `{title, kindId, authorContactId, teamId, secondReviewerContactId, subjectKey, subjectUrl, description, dailyWorkEntryId}` (title and kindId required) |
| Change it | `PUT $E/api/reviews/{id}` | the same body, every field (send what it has for the ones you are not changing) |
| Tie to a story, or untie | `PUT $E/api/reviews/{id}` | the whole body with `dailyWorkEntryId` set to the story, or `null` |
| Review status | `PUT $E/api/reviews/{id}/status` | `{"status": "approved"}` |
| Next round | `POST $E/api/reviews/{id}/rounds` | `{"roundDate": "2026-12-10", "summary": "..."}` (both optional) |
| A round's verdict | `PUT $E/api/reviews/rounds/{roundId}` | `{"roundDate": "2026-12-10", "verdict": "changes", "summary": "..."}` |
| New finding | `POST $E/api/reviews/rounds/{roundId}/findings` | `{severity, location, what, why, answer, status}` (severity and what required) |
| Change a finding | `PUT $E/api/reviews/findings/{id}` | the same body |
| A finding's status | `PUT $E/api/reviews/findings/{id}/status` | `{"status": "fixed"}` |
| Add a link | `POST $E/api/reviews/{id}/links` | `{"url": "...", "name": "PR 431"}` |
| Add a file (Echo 1.64.0) | `POST $E/api/reviews/{id}/files` | multipart: `file`, optional `title`, `notes` (lands in Staging) |
| File it | `PUT $E/api/reviews/{id}/files/{fileId}/filing` | `{"categoryName": "Specs", "documentDate": "2026-12-13", "important": false}` (or `{"staging": true}`) |
| A file's title or notes | `PUT $E/api/reviews/files/{fileId}` | `{"title": "...", "notes": "..."}` |
| Remove | `DELETE $E/api/reviews/links/{linkId}`, `/findings/{id}`, `/rounds/{roundId}` (last round only), `/files/{fileId}` (to the trash folder), `/api/reviews/{id}` (its files too) | ask Tony first |

New and changed records answer the record (a new round answers the whole review page). A refusal is 400 with the
reason in `error`: say it to Tony in his words, do not retry blindly.

## "Fill in the review" (the usual flow)

1. Find it: `GET $E/api/reviews?q=<PR or title>&status=all`. None? Ask Tony whether to start one.
2. `GET $E/api/reviews/{id}`. The last entry in `rounds` is the one under way (no `verdict`). No round yet:
   `POST .../rounds`.
3. For each thing Tony wants changed: `POST .../rounds/{roundId}/findings` with severity, location, what and why.
4. When Tony gives the verdict: `PUT .../rounds/{roundId}` with `verdict` and the `summary`.
5. Tell Tony in a few lines: the review, the round, how many findings by severity, the verdict.

## Rules

- The text is Tony's review of a colleague's work. Write it the way he would: plain, specific, kind, with the why.
- Never invent findings. Record what Tony or the work itself says.
- Never send review content anywhere outside Echo (no Leonardo inbox, no chat room): it is work content.
