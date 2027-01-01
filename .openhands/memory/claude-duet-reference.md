# Claude Duet — reference notes (researched 2026-12-24)

The product Flag is modelled on. Anthropic's proactive agent app, announced 21 Oct 2026 as a
research preview, generally available since 10 Dec 2026 on Pro/Max/Ultra/Team (not EEA/UK/CH;
Enterprise by request). Runs on the same account, memory, skills and connectors as Claude; separate
app from Claude, at claude.ai/duet plus iPhone, Android and Mac.

## Sources
- Product page (best UI spec — the marketing "film" is textual mockups of the real screens):
  https://claude.com/product/claude-duet
- Announcement: https://claude.com/resources/articles/claude-duet
- Help centre "Get started with Claude Duet" (features, limits, delete, pause):
  https://support.claude.com/en/articles/17631495-get-started-with-claude-duet
- Academy tutorial (workflows, tabs, pause): https://academy.claude.com/tutorials/use-claude-duet
- Mac app: https://support.claude.com/en/articles/18942477-install-and-use-claude-duet-for-mac
- Verge hands-on (paywalled, tone only): "a little neurotic and surprisingly helpful", 13 Nov 2026.

## The interface, as drawn on the product page
Bottom tabs: **Chat / Tasks / Make**. Composer above them reads "Message", with a **Talk** toggle
beside it.

Sidebar (Topics): **All channels**, then per-channel groups with counts ("Important · 2",
"Ready for review 1", "Needs input 1", "Suggested · 1", "Changed today 1", "Pinned 1"), a "New
channel" row, then **Sessions / New session**, then **Computers** ("MacBook Pro · On · 3 folders",
"Checked at 8:30 AM · Check again", "In the cloud · Claude's own computer · Always on", "Add a
computer"), then **Your Claude account**: Memory, Skills, Connectors, each "In use".

Morning brief plate: date and greeting, then a deck of rows — each with a source icon
(mail/Slack/calendar), a title ("Reply to 3 emails"), and one line of why ("The vendor renewal,
Ines, and Legal"). A row can be marked "Prep open". A second section, **Can wait**, lists the rest
("The expense report and the newsletter draft"). The brief's card carries buttons **Hide** and
**Start**, and after starting, a line says what it did ("The prep is open. The 3 replies are next.")
Every such card ends with "Claude Duet is AI and can make mistakes."

Chat: the Bot's message with a bold ask ("**Start with the 10 am review**") and a sub-line, then
Hide/Start. A draft to another app renders as a card: app mark, "Message · To: Tomas in #launch",
the draft text, then **Edit** and **Send**, under a line "Nothing goes out until you send it" and a
"Draft · not sent" label.

Tasks tab: groups with counts — Important, Ready for review, Needs input, Suggested, Changed today,
Pinned — each row a title plus a one-line state ("*Ready for review* · The pre-read and who is in
the room") and an age ("now", "1h"). A finished variant shows "Working · Building an artifact".
"Add a task…" at the foot of a group.

Make tab: a finished artifact opening as a page — title, "Tab 1", "Today", "First draft by Claude
Duet · from your message", then the content (a table, a chart), then "Tell me what to change." A
document being edited shows "Claude Duet is editing · Edited by Claude Duet · just now" with
tracked changes ("Phase / Scope / When" table edited in place).

Also on the page: statuses ("Claude Duet is working", "is drafting", "is editing"), relative ages,
and the reminder format "You told Tomas you'd send the launch update by 2 PM. It hasn't gone out
yet, so I can draft one for you."

## Feature list (help centre + academy)
- One ongoing main thread; separate **channels** for topics sharing the same memory.
- Type or **voice message**; **Talk** to converse.
- **Morning brief** each morning with priorities and prep; **check-ins** every few hours across
  connected apps; follows up quiet threads.
- **Tasks** shared with the agent: add, accept suggested, needs-input highlighted; it closes tasks
  it can see are over, and the person can reopen one.
- **Make** holds finished work: research brief, financial model, slide deck, dashboard.
- **Cloud computer** with its own browser; **take control** to finish a step, hand back and it
  carries on; secure sign-in form for passwords that never enters the chat.
- **Routines** and reminders ("Every Friday at 3 pm, list what I committed to this week").
- **Plugins**, **skills**, **connectors** (6,000 in the marketplace), **projects**, Claude Code
  **sessions**, Cowork tasks; configurable access per source.
- **Approvals**: a card with its recommendation and **Allow once**; standing **Rules** in Settings;
  auto-mode classifier on important actions; some actions off-limits even with approval (trading,
  moving money).
- **Settings**: model and effort level (defaults for briefs/check-ins vs the person's asks),
  notifications, access, **Pause all scheduled tasks** (briefs, check-ins, scheduled tasks stop;
  messages and one-time reminders keep working; running work continues), **Turn off Claude Duet**,
  **Delete data**.
- Search past chats; voice editing of an open page (beta); usage limits shared with the plan, with
  proactive work counting to the weekly but not the five-hour limit.

## Where Flag stands (audit at `aa483b0` + `9a012d8`)
Matches: Chat/Tasks/Make tabs (`components/shell/tab-bar.tsx`); channels with shared memory; morning
brief with "Can wait" and per-row Start (`components/duet/morning-brief-card.tsx`); task groups
Ready for review / Needs input / Suggested (`lib/tasks/groups.ts`); approvals with "Allow once"
(`components/approvals/`); approval rules in Settings; computers with take-control
(`components/computer/`); sessions; plugins/skills/connectors; routines; model + effort
(`components/shell/menu-sheet.tsx`); pause of background work (migrations 0069, `aa483b0`); macOS
desktop app (`desktop/`); voice libs (`lib/voice/`).

Gaps worth closing, in the order they show up in use:
1. No search across past conversations (Duet searches its chats and Claude's).
2. No "Turn off / Delete data" flow — data can only be removed by hand.
3. Sidebar has no "Changed today" group and no per-channel counts in the reference's shape.
4. No voice editing of an open page (beta upstream; likely out of scope).
5. Purchases (Link/Shop Pay) — third-party and US-only; deliberately out of scope for a free,
   self-hosted product.
