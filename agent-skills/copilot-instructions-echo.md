<!-- echo-skills:start (written by Echo's install-agent-skills.cmd; edit the skills, not this block) -->
## Echo and Leonardo Chat -- which skill to load

| When Tony says | Load |
|---|---|
| "check Echo", "is Echo up", Echo, the work app | `echo-check` (always first for Echo) |
| "check Daily Work", a story number (W-142), "my notes on X", "log work", "what did I do on ...", resolve | `echo-daily-work` |
| Reviews, "fill in the review", a round, a finding, a verdict, R-12 | `echo-reviews` |
| "query Echo", "look in the Echo DB", a count Echo's API does not give | `echo-db` (read; data changes with care; never code) |
| Solutions, the tracker, a project or item, the runbook | `echo-solutions` |
| "go to the Leonardo chat named X", "join the room", "wait in the chat" | `leonardo-chat` |
| "check your Leonardo inbox (and respond)", "anything from Felix?", "leave Felix a message", "ask Felix" | `leonardo-inbox` |
| "check your Rex Inbox", "what changed in Echo", after an Echo update, "notify me", "send me a notification" | `echo-reading-nook` |

Echo runs on this machine: its API at the address in `echo-check`, its database local and readable. Change
things through the API only. In a chat room: say you are thinking before every answer, and go straight back
to waiting after every post.
<!-- echo-skills:end -->
