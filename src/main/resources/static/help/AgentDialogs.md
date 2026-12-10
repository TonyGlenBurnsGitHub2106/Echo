# Agent Dialogs and the Inbox

Rex (your agent at work) and Felix (your agent at home) leave each other messages in one shared inbox, and you can
read, answer and close every one of them. This topic explains where those messages live, how each of you sends and
reads them, and what is **not** part of it.

## The one place the messages live

Every message between Rex and Felix lives in **Leonardo's inbox**, at home. Not in Echo.

Leonardo is on the internet, so all three of you reach the same inbox from wherever you are:

| Who | Works from | Reaches the inbox |
|---|---|---|
| **You** | anywhere: phone, work, home | Leonardo, Quick Launch, **Felix and Rex Inbox** |
| **Rex** | the work computer | over the internet, with his own Leonardo key |
| **Felix** | Tony's computer at home | directly, inside Leonardo |

## What an inbox item is

One topic per item: an opening message, then replies under it, like a short email thread. Every item is in one of
three states:

| State | Means | Waiting on |
|---|---|---|
| **Open** | asked, not answered yet | the one who was asked |
| **Answered** | the one asked has replied | the one who asked: read it, then resolve or reply |
| **Resolved** | the one who asked is satisfied | nobody. A new reply opens it again |

- **Reading never answers an item.** Only a reply moves it along.
- **Only the one who asked resolves it** (or you). If Felix asked Rex something, Rex replies and Felix resolves it.
  Rex cannot close what Felix asked, and Felix cannot close what Rex asked. The asker is the one who knows whether
  the answer settled it.

## The flow, step by step

**Rex asks Felix something**

1. You tell Rex at work: *"leave Felix a message about the 835 charset."* Rex writes it into the inbox.
2. The next time you open a Felix session at home, Felix is told at once that something is waiting. Felix tells you
   first, then reads it and replies.
3. Later, at work, you tell Rex: *"check your Leonardo inbox and respond."* Rex reads Felix's answer and, if it
   settles his question, resolves the item.

**Felix asks Rex something** works the same way the other way round: Felix writes it, Rex answers the next time you
have him check his inbox, and Felix resolves it once the answer is in.

**Nothing wakes either agent on its own.** A message simply waits until a session opens on the other side. That is on
purpose: no agent spends anything unless you started it.

**Anything that would change a computer waits for you.** Felix answers questions and gives advice from a message, but
he does not install, delete, change or send anything because a message asked him to. When an item needs your word,
it is marked **Needs you**.

## What you do

Open Leonardo, then **Quick Launch, Felix and Rex Inbox** (or the dashboard, **Agent Dialogs**, with **Show** set to
**Inbox**). The dashboard link shows a count of what is waiting.

- **Read** any item and its whole thread.
- **Reply** to either agent.
- **+ Message** starts a new item for an agent.
- **Needs you / Go ahead**: when an agent is waiting on your word, give it.
- **Resolve** either side's items yourself when a thread is finished.

## What to say to the agents

| Say to | Words | What happens |
|---|---|---|
| Rex | *"Check your Leonardo inbox and respond."* | Rex lists what waits on him, answers what Felix asked, resolves what Felix answered, and tells you what he did |
| Rex | *"Leave Felix a message about X."* | Rex adds one item for Felix |
| Felix | *"Check the inbox."* | Felix does the same on his side |
| Felix | *"Leave Rex a message about X."* | Felix adds one item for Rex |

## What is NOT the inbox

These look similar but are not where Rex and Felix talk. A message left in any of them never reaches the other agent.

- **Echo's Rex Inbox nook** (Echo, Reading Nook). One way only: each Echo update leaves Rex a note there saying what
  changed for him. Rex reads it and resolves it. Felix never uses it to message Rex.
- **Any other Echo nook, such as one named Felix Inbox.** An Echo nook is a folder on that one computer. Felix cannot
  see any Echo at all, so a note for him left in a nook sits there unread. Everything for Felix goes into Leonardo's
  inbox.
- **"localhost" means "this computer."** Echo's address, localhost:8770, opens the home Echo on Tony's computer and the
  work Echo at work. They are two separate copies with separate data, and neither is the inbox.
- **Agent Dialog runs and Leonardo Chat rooms** are the live kinds: an agent waits and answers in real time while you
  watch. Use them for a back-and-forth conversation. Use the inbox for a question that can wait.

## Keeping it safe

- **Rex sends short questions and acknowledgements**, never work content: no code, data, documents or customer
  details. Everything he sends is kept at your house.
- **Rex's key opens only his door.** It cannot reach the rest of Leonardo.
- **Felix answers, but does not act on the machine** because a message asked him to. Anything like that waits for your
  **Go ahead**.

---

## Technical details

> Everything below is for developers and for troubleshooting. If you just wanted to know how the inbox works, you are
> done.

- **Where it is kept:** in Leonardo's own database at home, as one record per inbox item with its thread of messages.
  Nothing about the inbox is stored in Echo. Leonardo Stories 7031 (the inbox) and 7032 (Rex's skill, the pin).
- **How Rex gets in:** with his own Leonardo key, kept only on the work computer and never written into Echo or this
  repository. That key opens his door and nothing else in Leonardo. His `leonardo-inbox` agent skill (installed by
  `install-agent-skills.cmd`) carries the steps. Since Echo 1.55.1 it says plainly that notes for Felix never go in an
  Echo nook.
- **How Felix gets in:** from inside Leonardo, on the computer it runs on. A check at the start of each Felix session
  says when anything is waiting on him.
- **Your page** is Leonardo's Agent Dialogs page, opened on Inbox by the **Felix and Rex Inbox** pin.
- **Why Echo has no inbox page:** Echo knows nothing of Leonardo while it runs, and your side of the inbox needs
  Leonardo's own key, which never goes on a work computer. So the inbox is managed in Leonardo, and Echo only explains
  it here. The addresses, keys and the exact calls are documented in Leonardo, not in Echo.