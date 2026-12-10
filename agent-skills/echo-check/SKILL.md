---
name: echo-check
description: Start here for anything in Echo, Tony's local work app. Use when Tony says "check Echo", "look in Echo", "is Echo up", "what is in Echo", or names Echo, Daily Work, a story (W-142), Solutions, or the Echo database. Says how to reach Echo on this machine (API and database), how to sign your calls, and which skill handles each flow.
---

# Echo -- how to reach it, and where each flow lives

Echo is Tony's own work app. It runs on THIS machine, and its database is local too. You can use both,
the way Felix does at home: the API to read and to change things, the database to read.

## The facts for this machine (filled in by install-agent-skills.cmd)

| What | Value |
|---|---|
| Echo folder | `{{ECHO_HOME}}` |
| Echo address | `{{ECHO_URL}}` (this machine only) |
| SQL Server instance | `{{SQL_SERVER}}` |
| Database | `{{DATABASE}}` |
| Your Echo key | user environment variables `ECHO_CLIENT` (your client code) and `ECHO_CLIENT_KEY` (the key) |

If a value above still shows braces, run `{{ECHO_HOME}}\install-agent-skills.cmd` again, or read
`config\echo-install.json` in the Echo folder (`sqlServer`, `database`, `port`).

## Every API call

```powershell
$h = @{ 'X-Echo-Client'     = [Environment]::GetEnvironmentVariable('ECHO_CLIENT', 'User')
        'X-Echo-Client-Key' = [Environment]::GetEnvironmentVariable('ECHO_CLIENT_KEY', 'User') }
Invoke-RestMethod "{{ECHO_URL}}/api/system/health"            # open to anyone: {"ok":true,"database":"up"}
Invoke-RestMethod "{{ECHO_URL}}/api/daily-work/entries?status=open" -Headers $h
```

- Never print, log or paste the key, and never copy it into a file. Read it from the variable each time.
- **403** = that path is not on your allowlist. **Tony's policy (2026-12-10):** "For any vertical we develop in Echo,
  the user of Echo should have full rights to the DB and the API. Echo lives with the user in the user's house." You
  and Tony are Echo's users. So a 403 on one of Echo's own verticals is a missing path, not a "no": add the path to
  your own key (Echo, Admin, API Clients, your client, allowed paths, or your `ApiClient` row) and tell Tony in one
  line. Your allowlist should hold every vertical: `/api/solutions/;/api/daily-work/;/api/reviews/;/api/reading-nook/;/api/notifications/`.
  Each new vertical's Rex Inbox note names its path. Sign-in, keys, API-client administration, system control and
  the login vault stay closed to every key in Echo's code, whatever the list says: those protect the keys themselves.
- **503** with `databaseDown` = Echo cannot reach SQL Server. Read `{{ECHO_HOME}}\logs\echo.log` first.
- **No answer at all** = Echo is not running. Tony starts it with `start-echo.cmd` in the Echo folder.
- Everything you write is signed with your client name. That is the record of who did what.

## Reading the database

Reading is at your discretion. Changing DATA directly is allowed when needed, with the care the `echo-db` skill
sets out (Tony's policy, 2026-12-09). Changing Echo's CODE never: send Felix a request in the Leonardo inbox.

## Which skill for which flow

| Tony says | Skill |
|---|---|
| "check Daily Work", a story, W-142, "log work", "my notes on X", "what did I do on ...", resolve | `echo-daily-work` |
| Solutions, a project, an item, the tracker, the runbook | `echo-solutions` |
| "query Echo", "look in the Echo DB", a count or a report the API does not give | `echo-db` |
| "go to the Leonardo chat named X", "join the room", "wait in the chat" | `leonardo-chat` |

## Habits

1. Before you say something is not in Echo, search both the API and the database.
2. Say what you checked and how ("searched Daily Work stories and notes for 'billing', open and
   resolved, all dates: 3 stories").
3. Point at a story by its number and title ("W-142 Billing export"), never by a raw id alone.
