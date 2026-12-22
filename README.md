# NOAN Agent Pack

Open-source agents that run against **your** NOAN fact layer. You supply
environment variables; you do not change code.

Each agent reads its operating instructions from facts stored in your own NOAN
project. Edit one of those facts in the NOAN app and that agent behaves
differently on its next run — no deploy, no pull request, no engineer. That is
not a configuration convenience bolted on the side; it is the whole idea.

> **Status: beta.** All seven agents are here — workers, workflows, starter
> Config and Playbook facts, and the tests that travel with them — cut from our
> production fleet by a one-way export. Every agent starts in safe mode. Treat
> your first run as a rehearsal: read the dry run before switching anything
> live, and tell us what breaks. Because this tree is an export, changes to
> anything other than the docs, the seed scripts and the workflows belong
> upstream; CI's provenance check says so on the pull request.

## The agents

| Agent | What it does | Beyond the baseline |
|---|---|---|
| **weekly activity report** | Narrates a week of your NOAN activity — tasks, facts, assets, notes — as a retrospective digest | — |
| **fact alignment** | Audits your fact base for gaps, contradictions and overlap. Recommends; never writes a business fact | — |
| **market research refresh** | Researches your market and refreshes your Market Research facts | Firecrawl |
| **customer support** | Answers inbound email from your facts, or escalates to a human. Can also book meetings | Google Workspace, only for booking (see *Scheduling meetings*) |
| **sales deck** | Builds a personalised deck for a named prospect, renders a PDF, sends it or parks it for approval | headless Chrome, object storage |
| **newsletter** | Sends a NOAN asset to every contact carrying a tag, exactly once each | — |
| **results report** | Writes an earnings release, trading update or results call remarks from your reported figures, checks every figure against them, and saves it as an asset once a person approves | no email |

Baseline for everything: a NOAN API key minted under your **NOAN agent** (an Owner
creates the agent once under Settings → Team → Agent; its keys are under
Settings → API → Agent API Keys), a key for whichever model you want
answering, and a Resend API key for email. The model does not have to be
Anthropic's — see *Which model answers* below.

### Web-facing agents live in their own repos

Two more agents run as always-on web services on your own domain, not as scheduled
jobs, so they are released separately. Each deploys as one service and has an
`INSTALL.md` written for your coding agent to follow; step 0 runs locally with no keys.

| Repo | What it does |
|---|---|
| [**verity-meetings**](https://github.com/getnoan/verity-meetings) | Booking pages on your own domain. Meeting types and availability are facts you edit in NOAN; bookings write calendar events and land as tasks |
| [**verity-chat**](https://github.com/getnoan/verity-chat) | A chat widget for your website — one script tag — that answers only from your facts, files support cases as tasks, and caps its own daily spend |

## Start here

**The quickest way is the NOAN wizard.** One command takes your NOAN key, and with
`--agents` it forks this repository to your account, stores your keys as repository
secrets, runs the seed scripts, records the block slugs as variables, and triggers one
dry run. Safe mode stays on; the switch is yours.

```bash
npx -y @getnoan/wizard@latest --agents
```

Use wizard 0.1.5 or later (`@latest` is): earlier versions look for the seed scripts
where they used to live, before `agents/` was grouped by agent, and seed nothing.

**By hand, run the market research agent first.** It is the only one that needs no
database, so you can watch an agent do real work before setting anything else
up. Four keys and you are going: NOAN, your model, Resend and Firecrawl.

```bash
cp .env.example .env      # add your keys
node --env-file=.env agents/market-research-refresh/seed-market-research-refresh.mjs
# add the two lines the seed script prints to .env, then:
MARKET_RESEARCH_FORCE_RUN=1 DRY_RUN=1 node --env-file=.env agents/market-research-refresh/market-research-refresh-worker.mjs
```

The seed script writes that agent's starter instructions into your NOAN project and
prints two `.env` lines, the Config and Playbook block slugs. Add them before the dry
run, which stops without them. It also creates the `needs-human` tag if your project
has none: an agent puts it on a task it hands to a person, and moves that task to the
board's Needs Human column. The stack the agent refreshes is the one titled
"Market Research", and the seed script creates it with its four blocks when your
project has none. If yours has another name, set `MARKET_RESEARCH_STACK_SLUG` before
seeding and the seed leaves that stack alone. The seed also adds the managed stacks
holding the blocks the agent grounds its research in, such as Strategy and Target
Market, when your project has not added them yet. The worker then shows you exactly what it
would post, without posting anything.

Keep `MARKET_RESEARCH_FORCE_RUN=1` for a run by hand. Without it the agent does nothing
unless the day of the month is 1 to 7, and it still exits cleanly. That is its monthly
cadence: the workflow fires every Monday and only the first Monday does any work. Starting
the workflow yourself from the Actions tab runs on any date.

**Give the agent's key read and write, and leave its stacks on "All stacks".** The
seed creates the Agent Config stack and its blocks, so the key needs write access to
facts, and a key limited to specific stacks can't reach a stack made after it.

When you are happy, run it with `DRY_RUN=0` in front instead. Dropping `DRY_RUN=1` from
the command is not enough: `.env` sets it too, and that copy still holds.

### Set up with a coding agent

Using Claude Code, Codex, Cursor or similar? Tell it: *"Set up the weekly activity
report from https://github.com/getnoan/agent-pack by following the 'Set up with a coding
agent' section of its README."* The rest of this section is written for that agent.

The weekly activity report is the easiest agent to start with. It only reads the
workspace, saves one note and, once turned on, sends one email. It never changes a
business fact. Work through the steps in order, check each one, and tell the person in a
sentence what you did.

**Ground rules**

- Never ask for a key in the chat, and never print one. The person types keys into `.env`
  themselves. Check a key by its length only:
  `node --env-file=.env -e 'console.log((process.env.NOAN_PERSONAL_API_KEY||"").length)'`.
- Every run is a dry run until the person says, in their own words, to send for real.
- Don't edit anything under `agents/`. If something looks broken, report it.
- `.env` is gitignored. Don't commit it or copy it anywhere.

**Steps**

1. **Check the machine.** `node --version` must be 22 or later, and `git` must work.
   Nothing needs installing: the agents use only Node's standard library.
2. **Get the code.** Clone this repository if you are not already in a clone, then
   `cp .env.example .env`, unless `.env` already exists.
3. **The person creates two keys**, in the NOAN app and a browser:
   - The agent's key: Settings → Team → Agent creates their NOAN agent (once, as an
     Owner), and Settings → API → Agent API Keys creates its key, with read and write on
     every resource and stacks left on "All stacks". It goes in `NOAN_PERSONAL_API_KEY`.
   - A model key, in `ANTHROPIC_API_KEY`. For another provider, see *Which model answers*.
4. **Fill in `.env`.** Set `STATE_BACKEND=local` and delete the `DATABASE_URL` line, so
   past runs are tracked in a file and no database is needed. Ask the person to paste
   their two keys in, then check each one's length.
5. **Seed:** `node --env-file=.env agents/weekly-activity-report/seed-weekly-activity-report.mjs`.
   It creates the Agent Config stack and prints two `ACTIVITY_REPORT_…` lines. Copy them
   into `.env`; they are not secret. Running it again is safe.
6. **Dry run:**
   `DRY_RUN=1 node --env-file=.env agents/weekly-activity-report/weekly-activity-report-worker.mjs`.
   Show the person the report. A first run says it has no earlier week to compare
   against; that is expected.
7. **Send for real, only when asked.** The person needs a [Resend](https://resend.com)
   key; set `RESEND_API_KEY`. To send only to themselves, they need no domain: set
   `MAIL_FROM=Weekly Report <onboarding@resend.dev>`, which Resend delivers only to the
   address their Resend account was created with. To send to anyone else, they verify a
   domain in Resend and set `MAIL_FROM` to an address on it. They put a NOAN tag (for
   example `Weekly Report`) on each recipient's contact; set `REPORT_RECIPIENT_TAG` to its
   name. Then run step 6 with `DRY_RUN=0` in front.
8. **Finish** by telling them: the report is saved as a note and emailed to the tagged
   contacts; editing the two facts in the Agent Config stack changes the next run; and
   *Running it on GitHub Actions* below makes it weekly, with a Postgres database
   (Supabase's free tier is enough). Offer to walk them through it.

**If something fails**

| You see | Fix |
|---|---|
| `403 MissingPermission` while seeding | The agent's key needs write access to facts and its stacks left on "All stacks". Edit the key or create a new one |
| `Unauthenticated` / `API Key missing` | A NOAN key did not load: check its length, and remove quotes or spaces around it |
| `Missing required env var: …` | Fill in that line. For a dry run, `RESEND_API_KEY` and `MAIL_FROM` can keep their placeholders |
| State or `DATABASE_URL` errors | Step 4 was skipped: `STATE_BACKEND=local`, no `DATABASE_URL` |
| A near-empty report | A quiet week in the workspace. Say so; it is not a fault |

### Where things are

Each agent has a folder under `agents/` holding its worker, its seed script and
its tests. Code that two or more agents use lives in `agents/shared/`:
the NOAN client, email, Slack, state and the model client.

```
agents/
  customer-support/         reply-worker.mjs and the support, scheduling and command lanes
  fact-alignment/
  market-research-refresh/  including scripts/ (the Firecrawl search and scrape helpers)
  newsletter/
  results-report/           the worker, the figure check and the drafting call
  weekly-activity-report/
  sales-deck/               its seed script; the deck itself is Python, in design/
  shared/
  pack-layout.json          which file is where, generated
design/                     the sales deck
```

The grouping is generated, not curated. When a second agent starts using a
module, the next export moves it to `shared/`.

## Safe mode

**Every agent ships dry-run by default.** A first run shows you what it would
do instead of doing it, and you turn that off deliberately, one agent at a
time.

This matters more for some than others. The market research agent writes facts
to your project unattended. The newsletter agent emails your contact list. The
support agent replies to real customers. Read a dry run before you let any of
those go live.

The support agent also honours `TEST_RECIPIENT`: while it is set, every reply
*and* every escalation forward goes to that address instead of the real sender.

## State

Five of the six agents keep a small ledger — what they have already done, so
they do not do it twice. That ledger has to outlive a CI run.

```bash
STATE_BACKEND=postgres
DATABASE_URL=postgres://…      # any Postgres: Supabase, Neon, RDS, your own
```

The agents reach it through `psql`, which GitHub's runners already have; install it
if you run them anywhere else. The first save creates one table, `agent_state`, with
row level security on, so a Supabase REST API does not publish it.

No database? Supabase's free tier fits comfortably — the ledgers are a few
kilobytes against a 500 MB limit. One thing to know: **free Supabase projects
pause after a week of inactivity**, so if you only run the weekly agents,
enable the keepalive workflow in this repo. It does one cheap read every few
days and costs nothing.

Self-hosting on a machine with a real disk? `STATE_BACKEND=local` writes a
file and needs no database at all.

A missing ledger is treated as an error, never as a first run. That is
deliberate: a lost ledger that looked like day one would re-send everything.
The customer support and newsletter agents need theirs created first: run
`seed-customer-support.mjs` and `seed-newsletter.mjs` with `STATE_BACKEND` and
`DATABASE_URL` set. A run that finds none stops and says so.

## Running it on GitHub Actions

Each agent has a workflow in `.github/workflows/`. Fork or clone this repo, add
the secrets and variables below in **Settings → Secrets and variables →
Actions**, and the schedules start themselves.

Enabled Actions before the secrets are in? Each run then prints
`not configured yet: <SECRET>` for whatever is missing and stops, green, with
nothing run — until the secrets are there.

**Secrets** (encrypted, never printed):

| Secret | Needed by |
|---|---|
| `NOAN_PERSONAL_API_KEY` | every agent: the **agent's** key (Settings → API → Agent API Keys), so what the agents write is theirs. |
| `RESEND_API_KEY` | every agent except results report |
| `ANTHROPIC_API_KEY` **or** `LLM_API_KEY` | every agent except the newsletter — either name works, see *Which model answers* |
| `DATABASE_URL` | every agent except market research |
| `FIRECRAWL_API_KEY` | market research |
| `NEWSLETTER_UNSUB_SECRET` | newsletter: signs each unsubscribe link, and your site checks it with the same value |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | sales deck, only if you want send-later |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | customer support, only to book meetings (see *Scheduling meetings*) |

**Variables** (plain configuration): `MAIL_FROM`, `REPLY_TO`, `ESCALATE_TO`,
`STATE_BACKEND`, `ANTHROPIC_BASE_URL` and the `*_MODEL` ids (see *Which model
answers*), the block slugs each seed script prints when you run it, and
the identity set under *Whose agents these are* below: `AGENT_NAME`,
`COMPANY_NAME`, `AGENT_IDENTITY_IDS`, `COMMANDERS`, `TEAMMATE_DOMAIN`,
`AGENT_ALLOWED_LINKS`, `REPORT_RECIPIENT_TAG`, plus `MARKET_RESEARCH_STACK_SLUG`
for market research if your stack is not titled "Market Research", and the people work is handed to: `PARK_ASSIGNEES_CS`,
`PARK_ASSIGNEES_SALES`, `PARK_ASSIGNEES_ENG`, `HUMAN_IDENTITIES`,
`FACT_ALIGNMENT_REVIEW_ASSIGNEES` and `REPLY_HUMAN_ASSIGNEES`. For the newsletter:
`NEWSLETTER_UNSUB_BASE` and `NEWSLETTER_TEST_RECIPIENT`, both required to send,
`NEWSLETTER_REPORT_TO` for a report after each send, and `NEWSLETTER_POLL` to send from NOAN. For results report:
`RESULTS_REPORT_STACKS` and `PARK_ASSIGNEES_RESULTS_REPORT`. Every workflow forwards them; leave one unset and that
agent takes the cautious default.

### Sending a newsletter

An issue is one NOAN asset tagged `Newsletter`: its title is the subject, its
description the headline, its text the body. The audience is everyone carrying a
contact tag, minus anyone tagged `Unsubscribed`. Run `seed-newsletter.mjs` once
first; it creates the tags and the ledger.

There are two ways to send: from NOAN, or with the button in GitHub.

**From NOAN.** Set the variable `NEWSLETTER_POLL` to `1` and `DRY_RUN` to `0`. The
agent then checks once an hour.

| Step | In NOAN | What happens |
|---|---|---|
| 1 | Tag the asset `Newsletter`, `Test` and one contact tag, the audience | Within the hour a test copy goes to `NEWSLETTER_TEST_RECIPIENT`, and a `[Newsletter] ready to send` task appears on the board |
| 2 | Read the test, then publish the issue, now or scheduled for later | The next check after it is published sends to the audience, once per contact |

- **The email follows the publish by up to an hour,** plus any delay in GitHub's timer.
- **To stop a send,** clear the schedule before its time, unpublish the issue before the next
  check, or comment `no` on the task before you publish.
- **Publish after the test.** A publish made, or scheduled, before the test went out does not
  send. Publish again, or schedule it for another time.
- **An edit needs a new test.** With `Test` still on the asset, the next check sends one.
- **Send the test before the issue has a slug.** The test send checks that the agent's key
  cannot publish, and it needs an unpublished asset with no slug to check against.
- **The agent's key must have Publish assets off** (Settings → API → Agent API Keys). With it
  on, a publish does not send, because it could be the agent's own.
- Adding the `Send` tag after the test sends at the next check without publishing. So does a
  comment starting with `approve` on the task, from an address in `COMMANDERS`.

**With the button: Actions → Newsletter → Run workflow.** It sends the asset's latest version,
so the issue does not need to be published.

| Step | Set | What happens |
|---|---|---|
| 1 | `mode` dry-run | Counts the audience and shows the issue. Sends nothing |
| 2 | `mode` test, `dry_run` 0 | Sends it to `NEWSLETTER_TEST_RECIPIENT`. Read it in your inbox |
| 3 | `mode` live, `dry_run` 0 | Sends to the audience, once per contact. Refused unless this exact version had a test in the last 7 days |

**You need an unsubscribe page before any test.** Every issue carries a link, the pack
does not host one, and the agent refuses to send without `NEWSLETTER_UNSUB_BASE`.
Your site at that address must handle:

- `GET /unsubscribe?c=<contact id>&t=<token>`, the link in the email
- `POST /api/public/unsubscribe?c=<contact id>&t=<token>`, the one-click button in
  mail clients, answering 200

Both check that `t` is the first 32 hex characters of
`hmac_sha256(NEWSLETTER_UNSUB_SECRET, contact id)`, then add the `Unsubscribed` tag to
that contact through the NOAN API. `PATCH /contacts/{id}` replaces the tag list, so
send the existing tags with the new one.

### Writing a results report

The results report agent writes from the facts in blocks pinned to the reporting subtypes its
Config lists (reporting period, results summary, income statement and the rest). A line such as
`Period: FY2026 Q3 (ended 2026-09-27)` in a reporting fact, usually the reporting period fact,
sets the period the document reports on.

1. Run `seed-results-report.mjs` once. It writes the starter Config and Playbook and creates
   the ledger, and prints the two block slugs to add as variables.
2. Put each kind of reporting fact in a block pinned to its subtype, in a stack such as
   Financial Results: `POST /stacks/{stackId}/blocks` with `subtype`, or create the stack with
   its blocks in one `POST /stacks`. A block's subtype is set only when it is created, so for
   older unpinned reporting blocks either post their facts into new pinned blocks or set
   `RESULTS_REPORT_STACKS` to the titles of their stacks, comma-separated. Each subtype's write
   guide (`get_fact_guide` on the NOAN MCP server) says how its fact should read.
3. List the words that name a metric in your business (stores, ARR, assets under management)
   in the Config's `[[METRIC WORDS]]` section. The figure check reads a figure by the words
   around it, and a word it does not know is no help.
4. **Actions → results report → Run workflow** with a `report_type` such as `earnings release`
   and `dry_run` 1. The log shows the draft and the figure check.

With `dry_run` 0 it files a task with the draft as a comment. Every figure has been checked
against your facts by value, comparison and metric before that, and a draft that fails twice
becomes a task naming the figures instead. Comment `approve` on the task (people in
`COMMANDERS` only) and the next run saves the draft as an asset, with the ids of the facts it
came from in the asset's prompt. Comment `no` to drop it. When a fact the saved report came
from changes, the scheduled run drafts it again and files a new task, and approving that adds
a version to the same asset. The asset stays a draft in NOAN, so nothing shows it publicly
until someone publishes it there. The schedule runs dry until you set `DRY_RUN` to `0`.

### Scheduling meetings

Customer support can book meetings. A teammate CCs the agent on a thread with
someone outside, or a customer writes asking to meet, and the agent offers free
slots from a calendar, then books the one they pick and sends the invite.

This is the only part of the pack that needs Google, and it is optional. Without
it, every run logs `scheduling lane: not configured yet: GOOGLE_SERVICE_ACCOUNT_JSON`
and support works as usual. A teammate who asks the agent to book is told by email
that scheduling is off, once per request, and a customer's request is answered as
ordinary mail.

To turn it on you need **Google Workspace**: the pack connects through a service
account with domain-wide delegation, which only Workspace can grant.

1. In Google Cloud Console, create a project, enable the **Google Calendar API**,
   create a **service account**, and download its JSON key.
2. In the Workspace Admin console, under **Security → Access and data control → API
   controls → Domain-wide delegation**, add the service account's client id with
   these scopes:
   `https://www.googleapis.com/auth/calendar.events`,
   `https://www.googleapis.com/auth/calendar.freebusy`.
   Optionally add `https://www.googleapis.com/auth/calendar.settings.readonly`, so
   that offered slots follow each person's own Calendar time zone.
   Delegation lets the agent read and book the calendar of whoever asked, so the
   event lands on their calendar with them as the organizer.
3. Add the whole JSON file as the secret `GOOGLE_SERVICE_ACCOUNT_JSON`. Running
   locally instead? Save it as `agents/customer-support/google-service-account.json`;
   `.gitignore` already excludes it.
4. Set the variable `SCHEDULE_DEFAULT_OWNER` to the address whose calendar a
   customer's request is booked on, unless they name someone in `COMMANDERS`.
   Leave it unset and a customer's request is booked only when it names one of
   them; the rest are answered as ordinary mail.
5. Optional: `SCHEDULE_TIMEZONE` (default `UTC`) and `SCHEDULE_CONFIG_BLOCK_SLUG`, a
   NOAN block with your working hours, meeting length and notice. See `.env.example`.

The meeting-booking pages in [verity-meetings](https://github.com/getnoan/verity-meetings)
use the same kind of service account, under the name `GOOGLE_SA_JSON`. One key,
with the scopes above, serves both.

### Which model answers

The agents speak the Anthropic Messages wire format, and `ANTHROPIC_BASE_URL`
points that at whoever you like. You are not tied to one vendor's billing.

| You want | Set |
|---|---|
| Anthropic | nothing — this is the default |
| OpenRouter (no proxy to run) | `ANTHROPIC_BASE_URL=https://openrouter.ai/api`, `LLM_API_KEY=<key>`, and the `*_MODEL` ids it knows |
| Your own gateway | `ANTHROPIC_BASE_URL=http://your-gateway`, e.g. LiteLLM, which translates to OpenAI, Gemini, Bedrock or Azure |

`ANTHROPIC_API_KEY` stays canonical and unchanged; `LLM_API_KEY` is the same
requirement under a name that is not a lie when your endpoint is not Anthropic.
Either satisfies every agent and the configured-check.

Two things worth knowing before you switch:

- **The `claude-*` model defaults will not resolve elsewhere.** Set the
  `*_MODEL` variables for the agents you run (`FACT_ALIGNMENT_MODEL`,
  `MARKET_RESEARCH_MODEL`, `ACTIVITY_REPORT_MODEL`, `CS_MODEL`,
  `REPLY_DRAFT_MODEL`, `COMMAND_MODEL`, `SCHEDULE_MODEL`,
  `AUDIT_EXTRACT_MODEL`, `AUDIT_ANALYSIS_MODEL`, and `DESIGN_MODEL` /
  `COVER_MODEL` for the deck).
- **Prompt caching and extended thinking are Messages-API features your
  endpoint may ignore.** A gateway that drops them still answers `200`, so the
  bill would be the only symptom — the run therefore says once, naming the
  host, that they are unverified there.

Pointing this at a provider's *own* OpenAI-shaped URL (`api.openai.com` and the
like) does not work: those speak a different request format, so a gateway has
to sit in between.

The sales deck is Python with its own client, but it follows the same
variables: `ANTHROPIC_BASE_URL`, either key name, and `DESIGN_MODEL` /
`COVER_MODEL` for its model ids. Its `design/config.json` keeps working and
still wins where a variable is unset.

**Turning safe mode off** is a deliberate act: set the repository variable
`DRY_RUN` to `0`, or leave it and pass `dry_run: 0` on a single manual run to
try one agent live. CI enforces that every agent workflow still defaults to
safe mode, so it cannot be switched off for everyone by accident.

Adding an agent of your own? Give it a folder, `agents/<your-agent>/`, and import
what it shares with the others from `../shared/`. Then copy `templates/agent-workflow.yml`:
it carries the configured-check, the safe-mode default CI enforces, and the identity
variables already forwarded, so only the secrets list, the worker path and the slugs change.

Two workflows are not agents. **Keepalive** touches your database every three
days so a free-tier project is not paused for inactivity — delete it if your
database does not pause. **CI** checks syntax, scans for secrets, and enforces
the safe-mode default.

Nothing needs installing: Node, Python and Chrome are all preinstalled on
GitHub's Ubuntu runners.

## Editing what the agents do

After the seed scripts run, open your NOAN project and find the **Agent
Config** stack. Each agent has two facts:

- **Agent Config** — what it does: what to fetch, how to decide, what to judge.
- **Playbook** — how it reads: tone, structure, output shape.

They are separate on purpose. Retuning how a report *reads* should never mean
touching the decision logic, and vice versa.

The text we ship is a **starting point**, not a default to be preserved. Each
Config ends by naming the judgement calls most worth changing for your
business. Change them. The next run picks them up.

Re-running a seed script never overwrites your edits: it writes a fact only
when it created the block in that same run.

## What each agent reads

The Config and Playbook facts say how an agent behaves. The agents also ground
their work in your **business** facts, and those start empty. Every block below
is a managed block, so nothing needs creating, only filling. A new project starts
with only some managed stacks in use and the rest on the Explore page, and a block
shows its fact only once its stack is added. An agent grounded in an empty block fails quietly, so the seed scripts
run a **grounding check** after seeding: for every block an agent reads that
holds no fact, it files one task on your NOAN board saying which agent needs it
and why, and never files the same one twice.

| Agent | Reads | If empty |
|---|---|---|
| **customer support** | FAQs, Features, Products and Services | escalates most questions to a human |
| **market research** | Company Overview, Products and Services, Features, Roadmap, FAQs, Business Model, Mission and Values, Positioning, Goals, Launches and Announcements; Ideal Customer, Customer Segments, Customer Problems, How Customers Buy, Common Objections | researches with no anchor in what you already know |
| **sales deck** | Visual Style, Tone of Voice, Positioning, Company Overview, Ideal Customer, Customer Segments, plus your design-system block and the `## Slide design` section of the Deck Playbook | thin decks in no particular visual system |
| **results report** | blocks pinned to the reporting subtypes in its Config, or the stacks named in `RESULTS_REPORT_STACKS`; Tone of Voice and Claims We Can't Make as rules it follows | nothing to write from: the run fails and names what it could not find |
| **activity report**, **fact alignment**, **newsletter** | your activity, the whole fact base, assets by tag | nothing to fill |

Run the check by hand at any time:

```bash
node --env-file=.env agents/shared/grounding-check.mjs --dry-run
```

Drop `--dry-run` to file the tasks. The NOAN skill's first-connect procedure fills
most of these blocks when it seeds a new workspace, so a workspace set up that
way usually passes.

## Getting facts to the fact-alignment agent

The fact-alignment agent audits what is already in your fact layer. It also
looks for what *should* be in there and is not, and it has two ways of finding
that. Both are on by default; neither needs a key beyond the ones above.

**Your notes.** Every run reads the notes written in the past week and asks
whether any of them contain a durable business fact the fact base is missing —
a pricing change, a positioning shift, a customer insight. Write notes however
you like; the agent does the noticing. This needs no setup at all and is the
floor: it works from day one, and it is deliberately conservative, so most
notes produce nothing.

**A flagged task.** A backlog task whose title starts with `[Fact Candidate]`
is read as a deliberate capture. Put the summary in `details` — that is what
the agent reads; the title alone is not enough. A capture is a suggestion, not
a correction: the agent still judges it, most are rejected, and that is the
healthy outcome.

```
title:   [Fact Candidate] Starter plan moved to $59/mo
details: <2-4 lines: what changed, why it will still be true next quarter,
          and which block it belongs on>
status:  backlog
```

Two things are load-bearing. The title must **start** with the literal
`[Fact Candidate]`, brackets included, nothing before it. `status` must be
`backlog`. Both are matched exactly — but a near miss is not lost. Anything on
the board that reads like a capture and misses the prefix is named in the
report under **Malformed Captures**: still open, still yours to rename, and
picked up properly on the next run once it is. Nothing is closed out until it
has been read.

Every consumed capture is closed out (`completed: true`, `status: "done"`)
whether or not it was accepted, so a capture task disappearing from the board
is normal, not a sign it was taken up.

**Having your coding agent do the capturing.** The point of a capture is that
someone notices at the moment the fact surfaces, which is usually in the
middle of a conversation and rarely when anyone wants to stop and write a
task. The
[NOAN skill](https://github.com/getnoan/skills) teaches an agent to do it for
you, in the right shape, from any session:

```bash
npx skills add getnoan/skills
```

Optional. The notes route above needs nothing installed.

## Whose agents these are

Nothing in the code names a company, an agent, or a team. The agents sign as
`AGENT_NAME`, speak for `COMPANY_NAME` (or, unset, your NOAN project's
name), treat `COMMANDERS` and anyone at `TEAMMATE_DOMAIN` as teammates who
may steer them (people only: the agent itself is never a teammate), answer to
`AGENT_IDENTITY_IDS` (your NOAN agent's id), link only to `AGENT_ALLOWED_LINKS`, and email their reports
to the contacts carrying `REPORT_RECIPIENT_TAG`. Leave a value unset and the
agent does the cautious thing: signs as "Agent", accepts steering from nobody,
puts no links in what it sends, and says in its log that a report had no
recipients. `.env.example` lists every one of these with its default.

## Licence

MIT. See [LICENSE](LICENSE). Security policy: [SECURITY.md](SECURITY.md).
