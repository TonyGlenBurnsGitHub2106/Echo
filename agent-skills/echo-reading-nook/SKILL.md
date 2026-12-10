---
name: echo-reading-nook
description: Echo's Reading Nook -- Tony's Inbox, Notifications, Archive, the nooks he adds, Trash -- and YOUR Rex Inbox, where every Echo update leaves you a note saying what changed and which of your skills to use. Use when Tony says "check your Rex Inbox", "read your notes", "what changed in Echo", "send me a notification", "notify Tony", "drop it in my notifications", "put it in my inbox", after Tony updates Echo, or at the start of a session to see what waits for you.
---

# Echo Reading Nook -- your Rex Inbox and Tony's notifications

Read `echo-check` once for the address, the key headers (`$h` below) and the 403 / 503 rules.
`$E` below is `{{ECHO_URL}}`. Echo 1.49.0 and later (Stories 7043 / 7047 / 7048).

## What it is

Echo's Reading Nook is files in folders, like Leonardo's. Each **nook** is a folder under
`{{ECHO_HOME}}\EchoFiles\reading-nook\`:

| Nook (key) | What goes there |
|---|---|
| `inbox` | Tony's notes and files to read later |
| `notifications` | Things Echo or you tell Tony. **Unread while they sit here**; the count shows on Echo's main menu and its Quick Launch tile |
| `archive` | What Tony has read and kept |
| `rex-inbox` | **Yours.** Every Echo update leaves a note here: "Echo 1.49.0: what Rex needs" |
| nooks Tony adds | `GET $E/api/reading-nook/nooks` lists every nook with its key |
| `trash` | Deleted files, until Tony empties it |

## Every session, and after every Echo update: read your Rex Inbox

1. `GET $E/api/reading-nook?view=rex-inbox` lists your notes, newest first (`files[].name`, `title`, `modified`,
   `resolved`). Work only the ones with `"resolved": false`: a resolved note is already handled.
2. `GET $E/api/reading-nook/file?view=rex-inbox&name=<name>` returns `{file, text}` (Markdown).
3. Do what each note says: it names the skills to re-read, re-install (`install-agent-skills.cmd` in the Echo
   folder) or start using.
4. When done, RESOLVE it (Story 7052; Tony: "messages once read and handled, need to be resolved"):
   `POST $E/api/reading-nook/resolve` with `{"view":"rex-inbox","name":"<name>","resolved":true}`. It stays in the
   Rex Inbox, out of the open list and the count. `"resolved": false` opens it again. Do not move it to Archive.
5. Tell Tony in one line what changed for you.

No API access yet (403)? The files are plain Markdown on disk: read
`{{ECHO_HOME}}\EchoFiles\reading-nook\rex-inbox\*.md` directly, and add `/api/reading-nook/;/api/notifications/` to your own key's allowed paths yourself (Tony's policy, 2026-12-10: Echo's users have full rights to every Echo vertical; see `echo-check`). **Never move or edit the files on disk
yourself**: only through the API, or leave them for Tony.

## Send Tony a notification

When Tony asks you to "notify me", or you finish something he is waiting on:

```powershell
$body = @{ title = 'Short title, outcome first'; body = "Markdown body.`n`n- what you did`n- what he should check"; source = 'Rex' } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri "$E/api/notifications" -Headers $h -ContentType 'application/json' -Body $body
```

- `title` is required. `body` is Markdown. `source` shows as "From Rex - <date time>".
- It lands in Notifications, unread, and the count on Echo's menu goes up.
- `GET $E/api/notifications/unread-count` answers `{count}`.
- **Never** mark Tony's notifications read (`/mark-all-read`) or move his files: that is his.

## Other calls (rarely yours)

| Want | Call |
|---|---|
| Every nook with counts | `GET $E/api/reading-nook/nooks` |
| Put a note in a nook | `POST $E/api/reading-nook/note` `{view, title, body}` |
| Resolve a note (handled) or reopen it | `POST $E/api/reading-nook/resolve` `{view, name, resolved}` |
| Search every nook | `GET $E/api/reading-nook/search?q=words` |
| Download a file | `GET $E/api/reading-nook/download?view=&name=` |

Delete moves a file to Trash; Empty Trash is Tony's alone. Adding, renaming or removing nooks is Tony's.
