# ThinkGraph — Customer Knowledge Graph Product Blueprint

CodeRed'26 · Track 06 · Think Robotics · Problem Statement 01. Working product name: **ThinkGraph**. Text-only structural blueprint; no visual design or code.

Convention: each screen in Section 5 has its specification followed directly by its ASCII wireframe, which merges Deliverables 4 and 5 so the structure and placement are read together.

---

## 0. Structural decisions made up front

| # | Decision | Why |
| --- | --- | --- |
| D1 | Navigation has exactly **four workflow tabs + Home + Stewardship**. | The four jobs (Prepare, Prioritise, Discover, Anticipate) are the product. Everything else is reached from them. |
| D2 | **Account 360 is the single gravity well.** Briefs, buying group, timeline, products, support and signals are tabs of one account page, not separate pages. | Prevents seven disconnected screens that all show the same customer. |
| D3 | **Account Brief = a mode of Account 360** (the default "Brief" tab), with a standalone print/share view. | Same data, one source of truth. |
| D4 | **Buying-Group Intelligence** lives as a tab in Account 360, plus a cross-account lens inside Territory. | It is account-owned data. |
| D5 | **Graph Explorer is never in primary navigation.** It opens as a scoped 1–2 hop panel from an account, a merge review or a signal. | Graph complexity hidden by default. |
| D6 | **Evidence Drawer is one global component**, invoked from every claim anywhere. | Non-blocking proof; one implementation. |
| D7 | **Merge/Split Review, Data Quality, Connectors, Audit, Permissions and Cost** are one workspace, **Stewardship & Admin**, with internal tabs. | They share one persona (Ananya) and one mental model. |
| D8 | **Notifications, Tasks and Collaboration** are a global right-rail inbox plus per-account comment threads, not a page. | Work happens in context. |
| D9 | **Product Catalogue & Compatibility** is a secondary workspace for Karthik, and also a drawer invoked from any Next-Need signal. | Used both as destination and as supporting evidence. |
| D10 | Every fact on screen carries one of **three semantic classes**: Audited Internal Fact, Dated Public Evidence, Inferred Hypothesis. Never mixed in one list without class labels. | Core trust rule. |

---

## 1. Deliverable 1 — Product definition

### 1.1 Vision

One trusted, reversible, time-aware picture of every Think Robotics customer. Every sales brief, territory list, lead and next-need suggestion is a view over that picture, and every claim is provable in one click.

### 1.2 What it is / is not

| It is | It is not |
| --- | --- |
| A customer-intelligence layer over Zoho, storefront, IndiaMART, GeM, email, ERP and support data | A CRM or ERP replacement |
| A bi-temporal graph with claim-level provenance | A chatbot over CRM rows |
| A reversible identity resolver with human adjudication | A silent deduplicator |
| Four workflow experiences sharing one graph | A BI dashboard or graph canvas |
| A human-in-the-loop recommender | An autonomous outreach agent |
| Honest about gaps ("insufficient evidence" is a first-class state) | A tool that invents company profiles |

### 1.3 Primary users and jobs-to-be-done

| Persona | Job to be done | Entry point | Primary workflow |
| --- | --- | --- | --- |
| Rohan, Inside Sales | "Qualify this enquiry in under a minute without double-calling an existing customer." | Home → Top 5 queue; Enquiry Intake panel | Account Brief (compact) |
| Meera, Enterprise/Technical AM | "Walk into the call knowing the buying group, history, support state and cited catalysts." | Home → Pre-call brief; Account 360 | Account Briefs, Next-Need |
| Vikram, Sales Manager | "Find which accounts deserve attention this month and assign them." | Territory Queries | Territory, Lead Discovery |
| Ananya, RevOps Steward | "Keep identities, connectors and privacy clean and auditable." | Stewardship & Admin | Merge/Split, Quality, Audit |
| Karthik, Pre-Sales Engineer | "Validate BOMs and recommend compatible SKUs correctly." | Account 360 → Products tab; Catalogue | Next-Need, Catalogue |

### 1.4 The four foundational pillars

1. **Reversible entity and organisational resolution.** Exact, probabilistic and hierarchy matching; every merge inspectable and undoable; do-not-merge constraints.
2. **Bi-temporal memory and provenance.** Valid time and ingestion time on every fact; nothing overwritten; as-of reconstruction.
3. **Four workflow-native experiences.** Prepare, Prioritise, Discover, Anticipate.
4. **Compounding commercial memory flywheel.** Resolve → Ground → Activate → Learn → Resolve again.

### 1.5 Defining differentiators

| Differentiator | Where it is felt |
| --- | --- |
| Reversible merge with lineage and do-not-merge | Merge/Split Review, Account 360 identity strip |
| Proof-first, three-class briefs | Account Brief |
| "As-of" time travel | Account timeline, brief header |
| Translucent natural-language query | Territory Queries |
| Deterministic hardware compatibility and product-progression | Next-Need, Catalogue |
| Buying-committee map with missing roles | Account 360 → Buying Group |
| Support sensitivity ribbon and Do-Not-Pitch suppression | Every account surface and every recommendation |
| India-native identity (GSTIN, PAN, CIN, IndiaMART, GeM) | Resolution, identity strip |
| Frontline corrections feeding the governed graph | Inline "Correct this" on every claim |

---

## 2. Deliverable 2 — Overall system architecture

### 2.1 Layered architecture

```
+------------------------------------------------------------------------------+
| L1 SOURCES                                                                   |
| Zoho CRM | Storefront orders | IndiaMART | GeM | Email/RFQ | ERP/Finance      |
| Support/RMA | CSV uploads | Permitted public evidence (MCA, news, jobs, grants)|
+---------------------------------------+--------------------------------------+
                                        | connectors (read-only by default)
                                        v
+------------------------------------------------------------------------------+
| L2 IMMUTABLE EPISODE STORE                                                   |
| raw payload + source_id + ingested_at + lawful-basis tag + checksum          |
| Never edited. Everything above is derived from here.                         |
+---------------------------------------+--------------------------------------+
                                        v
+------------------------------------------------------------------------------+
| L3 IDENTITY & RESOLUTION                                                     |
| normalise -> block -> score -> decide                                        |
|   exact (GSTIN/CIN/PAN/domain/email/phone) => auto-link, audited             |
|   probabilistic (name, address, abbrev)     => confidence band               |
|   ambiguous band                            => Stewardship proposal          |
|   hierarchy (parent/branch/plant/lab/dept)  => typed relationship           |
|   do-not-merge constraints always checked before any link                    |
+---------------------------------------+--------------------------------------+
                                        v
+------------------------------------------------------------------------------+
| L4 TEMPORAL KNOWLEDGE GRAPH                                                  |
| Entities . Relationships . Claims                                            |
| each with: valid_from, valid_to, ingested_at, superseded_at,                 |
|            source refs, authority, confidence, status                        |
+---------------------------------------+--------------------------------------+
                                        v
+------------------------------------------------------------------------------+
| L5 DOMAIN INTELLIGENCE                                                       |
| SKU taxonomy . compatibility rules . BOMs . lifecycle paths . reorder cycles |
| buying-group role model . commercial-sensitivity rules                       |
+---------------------------------------+--------------------------------------+
                                        v
+------------------------------------------------------------------------------+
| L6 RETRIEVAL & QUERY                                                         |
| deterministic filters . multi-hop traversal . keyword + semantic retrieval   |
| NL -> structured filter interpreter . permission-aware retrieval             |
+---------------------------------------+--------------------------------------+
                                        v
+------------------------------------------------------------------------------+
| L7 SALES WORKFLOWS: Prepare | Prioritise | Discover | Anticipate            |
+---------------------------------------+--------------------------------------+
                                        v
+------------------------------------------------------------------------------+
| L8 STEWARDSHIP & GOVERNANCE | L9 DELIVERY (UI, Zoho panel, API, webhooks,    |
| review queues, audit, RBAC/ABAC, privacy | read-oriented MCP) | L10 OBSERVABILITY |
+------------------------------------------------------------------------------+
         ^                                                          |
         +------------- feedback: corrections, accept/reject, outcomes
```

### 2.2 Data flow, one pass

```
Record arrives -> stored as Episode (immutable)
   -> normalised (names, GSTIN format, phones, addresses, SKUs)
   -> candidate blocking (GSTIN | domain | phone | name-token | pincode)
   -> pair scoring
        >= high band   : auto-link + audit entry (hygiene tier)
        mid band       : Proposal -> Stewardship queue (Approve/Edit/Reject)
        < low band     : stay separate; soft link if weak relation found
   -> claims written with valid-time + ingest-time + source
   -> conflicts detected (two sources disagree) -> conflict claim, both kept
   -> downstream views refresh (briefs, signals, territory indexes)
   -> human corrections/outcomes -> weights, thresholds, calibration updated
```

### 2.3 Hybrid computation rules

| Task | Engine | Never delegated to LLM |
| --- | --- | --- |
| GSTIN/CIN/email/phone exact match | Deterministic | Yes |
| Date arithmetic, "last 12 months", "no quote in 45 days" | Deterministic | Yes |
| Revenue roll-ups across hierarchy | Deterministic | Yes |
| SKU compatibility | Rule table + catalogue relations | Yes |
| Fuzzy name/address match | Probabilistic/ML scorer | Yes |
| PDF/RFQ/email extraction | LLM with schema, output stored as *candidate* claims | Output needs source span |
| NL query -> filters | LLM, output shown as editable pills | Execution is deterministic |
| Brief prose synthesis | LLM, only over retrieved claims, each sentence carries citation ids | No uncited sentences allowed |
| Merge approval, pricing exceptions, outreach | Human | Always |

### 2.4 Claim anatomy (shown conceptually, not as schema code)

```
CLAIM  "Acme Robotics Pvt Ltd has GSTIN 29ABCDE1234F1Z5"
  subject: Entity#4812  predicate: has_gstin  object: 29ABC...
  valid_from: 2021-04-01   valid_to: (open)
  ingested_at: 2026-11-03  superseded_at: (none)
  class: AUDITED_INTERNAL | PUBLIC_EVIDENCE | INFERRED
  source: [ERP invoice #INV-2291] [Zoho Account 00041]
  authority: high   recency: 38 days   confidence: verified
  status: asserted | disputed | stale | superseded | invalidated | unknown
```

### 2.5 Trust states displayed everywhere

| State | Meaning | Display rule |
| --- | --- | --- |
| Verified | Exact identifier or approved by human | Solid marker |
| Supported | Multiple agreeing sources | Standard |
| Single-source | One source only | Marked as single-source |
| Disputed | Sources conflict | Both values shown with a conflict marker |
| Stale | Older than category freshness limit | Age badge, de-emphasised |
| Inferred | Generated hypothesis | Always labelled hypothesis, with a verify step |
| Unknown | Insufficient evidence | Explicit "No evidence found" row, never blank |

### 2.6 Three autonomy tiers

| Tier | Examples | Behaviour |
| --- | --- | --- |
| 1 Auto + audit | Whitespace normalisation, exact-GSTIN link, scheduled refresh, duplicate flag | Runs unattended; each action logged and reversible |
| 2 Proposal | Ambiguous merge, conflicting update, hierarchy guess, lead-to-account match | Structured card: Approve / Edit / Reject |
| 3 Human executes | Outreach, pricing exception, destructive change, CRM write | System prepares, human confirms or performs |

---

## 3. Deliverable 3 — Application information architecture

### 3.1 Main navigation (left rail)

```
[Home]                 Today's Priorities
[Account Briefs]       Prepare      (recent, pre-call, search an account)
[Territory]            Prioritise   (query, saved, workload)
[Leads]                Discover     (Expand | Net-new)
[Next-Need]            Anticipate   (signal feed)
------------------------------
[Catalogue]            secondary: product & compatibility
[Stewardship]          Review | Quality | Connectors | Audit | Admin
```

Role-based default: Rohan lands on Home with intake panel open. Meera lands on Home with pre-call briefs. Vikram lands on Territory. Ananya lands on Stewardship. Karthik lands on Home with technical validation queue. Navigation items a role lacks permission for are hidden, not greyed.

### 3.2 Workspace map

| Level | Workspace | Notes |
| --- | --- | --- |
| Primary | Home | Priority queue, intake, digests, tasks |
| Primary | Account Briefs | Entry list and search; opens Account 360 |
| Primary | Territory Queries | NL query, pills, results, workload |
| Primary | Lead Discovery | Two segregated tabs |
| Primary | Next-Need Signals | Feed + signal detail |
| Primary | Account 360 | Reached from everywhere; not a nav item |
| Secondary | Catalogue & Compatibility | Karthik-first |
| Secondary | Stewardship & Admin | Review, Quality, Connectors, Audit, Permissions, Cost |

### 3.3 Account 360 destinations (tabs)

| Tab | Contents |
| --- | --- |
| Brief (default) | Proof-first brief, three classes |
| Timeline | Bi-temporal timeline with As-Of control |
| Hierarchy | Parent/branch/plant/lab/department tree and linked identities |
| Buying Group | Committee map, roles, gaps, conflicts |
| Products | Purchases, quotes, BOMs, compatibility |
| Support | Tickets, RMAs, delivery, refund, sensitivity state |
| Signals | Next-need and expansion signals for this account |
| Tasks & Notes | Collaboration thread, handoffs |

Always-present identity strip above the tabs, with name, legal entity, GSTIN, linked-identity count, sensitivity ribbon and data-coverage meter.

### 3.4 Global search and command entry

Single bar, shortcut-invoked. Three modes inferred from input:

| Input | Behaviour |
| --- | --- |
| Name, GSTIN, email, phone, SKU | Entity search, results grouped by Accounts, People, Products, Enquiries, with a match-reason line |
| Sentence beginning with show/find/which | Sends to Territory Queries as a natural-language query, opens pills for editing |
| `/` commands | `/brief Acme`, `/assign`, `/asof 2026-03-01`, `/merge-review`, `/compat Orin Nano` |

### 3.5 Contextual overlays

| Overlay | Type | Trigger | Rule |
| --- | --- | --- | --- |
| Evidence Drawer | Right drawer | Any citation | Never navigates away |
| Scoped Graph Panel | Right/bottom drawer, 1–2 hops | "View relationships" | Starts from a single node, cap on nodes shown |
| Match Review Panel | Split-pane | Stewardship proposal or flagged match | Side-by-side records |
| Correction Popover | Inline popover | "Correct this" on a claim | Creates proposal or flag |
| Compatibility Drawer | Right drawer | SKU or signal click | Rule-based explanation |
| Assign Modal | Modal | Assign follow-up | Owner, due date, linked evidence |
| Handoff Modal | Modal | Escalate | Selects recipients and context bundle |
| Confirm Modal | Modal | Any Tier 3 action | States the consequence |

### 3.6 Role-specific adaptation (one product)

| Element | Rohan | Meera | Vikram | Ananya | Karthik |
| --- | --- | --- | --- | --- | --- |
| Brief density | Compact | Full | Summary | n/a | Technical-first |
| Default Account tab | Brief | Brief | Signals | Hierarchy | Products |
| Recommendation density | 1–2 actions | Up to 5 | Aggregated | n/a | BOM-centred |
| Home widget priority | Intake + Top 5 | Pre-call briefs | Territory digest | Review queue | Validation queue |
| Write permissions | Notes, flags | Notes, proposals | Assign, saved queries | Approve merges | Technical validation |

---

## 4. Shared application shell and conventions

### 4.1 Global shell (present on every screen)

```
+----------------------------------------------------------------------------------+
| ThinkGraph | [ Global search / command  ⌘K ]        (bell 3) (tasks 7) | Meera v  |
+------------+---------------------------------------------------------+-----------+
| NAV        | WORKSPACE                                               | RIGHT RAIL|
| Home       |  breadcrumb > page title        [as-of: Now v] [role v] | (toggle)  |
| Briefs     |---------------------------------------------------------| Inbox     |
| Territory  |                                                         | Tasks     |
| Leads      |   primary content                                       | Comments  |
| Next-Need  |                                                         | Proposals |
| ---------- |                                                         |           |
| Catalogue  |---------------------------------------------------------|           |
| Stewardship|  coverage / freshness footer: sources 6/8, oldest 41 d  |           |
+------------+---------------------------------------------------------+-----------+
   Evidence Drawer, Compatibility Drawer and Graph Panel slide over from the right,
   covering the rail but never replacing the workspace.
```

### 4.2 Shared components

| Component | Behaviour everywhere |
| --- | --- |
| Class chip | `INTERNAL`, `PUBLIC`, `HYPOTHESIS` on every fact row; each chip has a distinct shape/marker, not just colour |
| Citation marker `[3]` | Click opens Evidence Drawer at that claim |
| Confidence badge | Verified / Supported / Single-source / Disputed / Stale / Inferred / Unknown (Section 2.5) |
| Sensitivity ribbon | Full-width strip on any account surface when support friction exists; blocks upsell actions |
| Coverage meter | "Evidence coverage 3/8 categories" with named gaps |
| As-Of control | Header control; changes every view on that account to knowledge-at-date |
| Correct-this | Hover action on every claim; opens Correction Popover |
| Action row | Standard `Approve · Edit · Reject` on every proposal |

### 4.3 State vocabulary (applied to all screens, listed once)

| State | Standard treatment |
| --- | --- |
| Loading | Skeleton of final layout; sections load independently; internal facts appear before public evidence |
| Empty (no data yet) | Names what is missing and the one action that fixes it (connect, upload, run refresh) |
| Insufficient evidence | Explicit sentence: "No verified public evidence found in 4 permitted sources." No placeholders, no invented text |
| Partial | Banner listing failed or delayed sources; the rest still renders |
| Warning | Persistent ribbon, not a toast (stale data, sensitivity, conflict) |
| Error | Inline with the source name and retry; never blanks the page |
| Success | Quiet confirmation plus link to the audit entry created |

---

## 5. Deliverables 4 and 5 — Screen-by-screen blueprint with wireframes

Each screen: purpose, user, structure, sections, actions, states, click behaviour, connections, powering capability, wireframe.

### 5.1 Home — Today's Priorities

| Item | Specification |
| --- | --- |
| Purpose | Start the day with a capped, explained set of things to do, plus a fast lane for new enquiries |
| Primary users | Rohan, Meera (all roles have a variant) |
| Header | Greeting, date, role switcher, as-of fixed to Now |
| Sections | (1) Top 5 Priority Queue, hard-capped at 5 with "Why this?" line each. (2) Enquiry Intake panel (new IndiaMART/GeM/email/storefront enquiries awaiting resolution). (3) Pre-call strip (meetings in next 24 h with brief readiness state). (4) Digest (changes since last visit: new public signals, resolved matches, suppressed recommendations). (5) Open tasks/handoffs |
| Cards | Priority card: account, reason, evidence chip, sensitivity ribbon if any, one primary action. Intake card: source, parsed company, resolved identity with confidence, existing history snippet |
| Controls | Snooze, Dismiss with reason (feeds learning), Open brief, Assign, Mark handled |
| States | Empty queue: "Nothing urgent. 3 accounts are suppressed for support issues." Loading skeleton. Connector stale banner if a source lags |
| On click | Priority card opens Account 360 Brief. Intake card opens a side panel (Enquiry Resolution), not a new page. Digest item opens its evidence drawer |
| Connects to | Account 360, Next-Need, Stewardship (if enquiry match ambiguous), Tasks rail |
| Powered by | Resolution layer (intake match), signal scoring, sensitivity rules, temporal diffs for digest |

```
+--------------------------------------------------------------------------------+
| Good morning, Rohan                      Sat 12 Dec        [Show: My territory v]|
+---------------------------------------------+----------------------------------+
| TOP 5 PRIORITY QUEUE            (cap 5)     | NEW ENQUIRIES (6)                |
| 1 Acme Robotics        Jetson Orin NX qty 20| [IM] "ACME ROBO" 20x Orin NX     |
|   why: open quote 9d + new enquiry          |   -> matched Acme Robotics 0.97  |
|   [INTERNAL][PUBLIC]            [Open brief]|   last order 34d, 1 open quote   |
| 2 IISc Lab 4   (sensitivity: delayed ship)  |   [Open] [Not this account]      |
|   [!] pitch suppressed          [Open brief]| [GeM] Tender: 12x LiDAR          |
| 3 Vayu Drones      hiring 3 roles [PUBLIC]  |   -> 2 candidates, needs review  |
| 4 ...                                       |   [Review match]                 |
| 5 ...                                       | [Mail] RFQ.pdf parsed            |
+---------------------------------------------+----------------------------------+
| PRE-CALL (next 24h)                         | CHANGES SINCE LAST VISIT         |
| 11:00 Meera: Orbit Dynamics  brief ready    |  * Vayu Drones: new funding [PUB]|
| 15:30 Karthik: BOM check IIT-M brief ready  |  * 2 merges auto-linked (audit)  |
+---------------------------------------------+----------------------------------+
| Coverage: Zoho ok | Store ok | IndiaMART ok | GeM delayed 3h                    |
+--------------------------------------------------------------------------------+
```

### 5.2 Account Briefs — entry workspace

| Item | Specification |
| --- | --- |
| Purpose | Find or select any account and open its brief; surface recently viewed and upcoming meetings |
| Users | Meera, Rohan, Karthik |
| Sections | Search field (account, GSTIN, contact, enquiry), Recent, Upcoming meetings, Watchlist, "Brief readiness" list showing coverage per account |
| Controls | Open brief, Open standalone brief view, Export/share brief (internal link, PDF), Role-adapted density toggle |
| States | No results: offer "Create provisional account from enquiry" which routes through resolution first, never straight into the CRM |
| On click | Row opens Account 360 on the Brief tab |
| Powered by | Entity search, coverage computation |

### 5.3 Account 360 — identity strip and shell

| Item | Specification |
| --- | --- |
| Purpose | One destination for everything known about an organisation |
| Users | All |
| Header | Canonical name, legal entity, GSTIN/PAN/CIN chips, linked identities count, hierarchy breadcrumb, owner, sensitivity ribbon, coverage meter, As-Of control |
| Tabs | Brief · Timeline · Hierarchy · Buying Group · Products · Support · Signals · Tasks & Notes |
| Header actions | Assign, Escalate/Handoff, Open relationships (graph panel), Flag wrong match, Copy brief link |
| "Linked identities" popover | Lists every source identity merged (Zoho Account, storefront email, IndiaMART name, GSTIN entity) with match basis and confidence; each has "Inspect" and "Unlink" which opens Match Review Panel |
| Connects to | All workspaces |
| Powered by | Entity record, hierarchy edges, claims, sensitivity rules |

```
+--------------------------------------------------------------------------------+
| < Back   ACME ROBOTICS PVT LTD   (parent: Acme Group)         As-of: Now v      |
| GSTIN 29ABCDE1234F1Z5 [verified]  CIN U29... [public]  PAN ...   Owner: Meera    |
| Linked identities: 5 (view)   Coverage 5/8   Hierarchy: 2 sites, 1 lab           |
| [!] SUPPORT SENSITIVITY: RMA-117 open 19d  -> expansion pitches suppressed        |
| [Assign] [Escalate] [Relationships] [Flag wrong match]                           |
+--------------------------------------------------------------------------------+
| Brief | Timeline | Hierarchy | Buying Group | Products | Support | Signals | Notes|
+--------------------------------------------------------------------------------+
|  (tab content)                                                                   |
+--------------------------------------------------------------------------------+
```

### 5.4 Account 360 → Brief tab (Proof-first Account Brief)

| Item | Specification |
| --- | --- |
| Purpose | A 2-minute reliable pre-call read |
| Users | Meera (full), Rohan (compact), Karthik (technical-first order) |
| Layout | Three-column on wide screens: left = Audited Internal Facts, centre = Dated Public Evidence, right = Inferred Hypotheses and Next Actions. Collapses to stacked sections with class chips on narrow screens |
| Section order | Identity summary · Purchase/enquiry/quote history · Support status · Buying group snapshot with missing roles · Public catalysts · Hypotheses · Suggested questions · Shared-goal talking points · Sensitivity notes |
| Row anatomy | Statement, class chip, confidence badge, date or validity window, citation markers |
| Controls | Expand evidence, Correct this, Pin to call notes, Export, Role density toggle, Regenerate summary (re-runs over the same claims) |
| Coverage honesty | Top strip: "Public evidence: thin. 1 of 4 sources returned results. No funding, hiring or tender evidence found." The public column then shows only what exists plus a visible gap row |
| Hypotheses | Each shows confidence, reasoning chain, and a "How to verify" line. Hypotheses never share a column or list with facts |
| Sensitivity | If ribbon active, Next Actions column replaces upsell items with "Resolve RMA-117 first" and a link to the support owner |
| Click behaviour | Any citation opens the Evidence Drawer; any product opens Compatibility Drawer; any person opens Buying Group tab at that contact |
| States | Generating (internal facts first); no public evidence; conflict rows shown dual-value; stale rows aged |
| Powered by | Claim retrieval, class filter, LLM synthesis constrained to retrieved claim ids |

```
+--------------------------------------------------------------------------------+
| Public evidence coverage: MODERATE (3 of 4 sources) | Brief generated 09:02 | [Export]|
+--------------------+-----------------------------+-----------------------------+
| AUDITED INTERNAL   | DATED PUBLIC EVIDENCE       | INFERRED HYPOTHESES          |
| [INTERNAL]         | [PUBLIC]                    | [HYPOTHESIS]                 |
| Orders: 4 in 14 mo | Raised Series A, Oct 2026   | May need carrier boards      |
|  Orin Nano DevKit  |  [4] MCA filing / news       |  conf: Medium  fresh: 12d    |
|  x10  Mar 2026 [1] | Hiring: 3 embedded roles    |  why: 10 devkits + hiring [1][5]|
| Open quote Q-2291  |  posted Nov 2026 [5]        |  verify: ask about production |
|  9 days old [2]    | No tender evidence found    |  timeline                    |
| Support: RMA-117   |  (gap)                      |  [Open compatibility]        |
|  open 19d [3] [!]  | Conflict: HQ city           | SUGGESTED QUESTIONS          |
| Buying group: 3/6  |  Zoho: Pune  MCA: Bengaluru | 1 Who approves budget?       |
|  missing Finance   |  [Resolve]                  | 2 Deployment volume target?  |
| [Correct this]     |                             | [!] Upsell suppressed (RMA)   |
+--------------------+-----------------------------+-----------------------------+
| SHARED-GOAL TALKING POINTS (committee): Engineering wants fewer integration risks;|
| Operations wants reliable delivery; Finance needs a clear production cost case. |
+--------------------------------------------------------------------------------+
```

### 5.5 Account 360 → Timeline tab (Bi-temporal timeline)

| Item | Specification |
| --- | --- |
| Purpose | Show what was true and when the system learned it, and let users replay past knowledge |
| Users | Meera, Ananya |
| Layout | Two aligned horizontal tracks: top track = valid time (real world), bottom track = ingestion time (system knowledge). Events linked by thin connectors when the two differ |
| Event types | Orders, quotes, enquiries, support events, role changes, hierarchy changes, public signals, merges/splits, corrections |
| Controls | Filter by event type and class, Zoom (month/quarter/year), As-Of scrubber, Compare (now vs date), Show superseded facts toggle |
| As-Of behaviour | Moving the scrubber re-renders the whole account (brief, hierarchy, buying group) as the system knew it then; header shows "Viewing as known on 2026-03-01" with a persistent banner |
| Superseded facts | Shown struck through with their replacement and the date learned |
| Click | Event opens Evidence Drawer; merge events open Match Review Panel |
| States | Sparse history: shows "Only 2 events recorded" and which sources have not contributed |
| Powered by | Claim validity windows, ingestion timestamps, merge lineage |

```
+--------------------------------------------------------------------------------+
| Filter: [All types v] [Internal][Public]  Zoom:[Q]  Compare: [Now] vs [2026-03-01]|
+--------------------------------------------------------------------------------+
| VALID TIME (when it was true)                                                    |
| Jan      Feb      Mar       Apr       May       Jun       Jul                    |
|  o order  o quote   [Priya Rao: Procurement -> left Acme]  o RMA-117 opened       |
|            |                |   (job change true: 14 Mar)                         |
|            |                +----------------+                                    |
| INGESTION TIME (when we learned it)         |                                    |
|  o ingest  o ingest        o learned 11 Apr (27 days later)                      |
+--------------------------------------------------------------------------------+
| As-Of: [----------o-----------]  2026-03-01   (Viewing knowledge as of that date)|
| Superseded: "Priya Rao - Procurement Lead" -> replaced 11 Apr by "Vacant" [Evidence]|
+--------------------------------------------------------------------------------+
```

### 5.6 Account 360 → Hierarchy tab

| Item | Specification |
| --- | --- |
| Purpose | Show the organisation structure and every linked identity under it |
| Layout | Left: collapsible tree (Group > Legal entity > Branch/Plant > Lab > Department). Right: node detail with identifiers, linked source records, contacts, purchases |
| Edge types | `confirmed`, `soft link (uncertain)`, `public-evidence-derived`. Soft links shown dashed in text as "\~" |
| Controls | Promote soft link to confirmed (proposal), Reject link, Add manual relationship (proposal), Roll up / Don't roll up toggle for revenue |
| Click | Node selection updates detail pane; "Relationships" opens scoped graph panel with 1–2 hops |
| Roll-ups | Deterministic totals per node and subtree, with a "based on N records" footnote |
| Powered by | Hierarchy resolution, relationship claims |

```
+-------------------------------+------------------------------------------------+
| Acme Group                    | NODE: Acme Robotics Pvt Ltd (Bengaluru)         |
|  +- Acme Robotics Pvt Ltd     | GSTIN 29ABCDE1234F1Z5 [verified]                |
|  |   +- Pune Plant            ~ | Linked records: Zoho Acct, 2 storefront emails, |
|  |   +- R&D Lab                 |   IndiaMART "ACME ROBO", ERP vendor 7781        |
|  +- Acme Systems LLP  (soft ~)  | Orders: 4  Quotes: 1 open  Roll-up INR 18.4 L   |
|                               | [Relationships]  [Promote ~ to confirmed]       |
| ~ = uncertain link, review    |                                                |
+-------------------------------+------------------------------------------------+
```

### 5.7 Account 360 → Buying Group tab (Committee map)

| Item | Specification |
| --- | --- |
| Purpose | Make multi-stakeholder purchasing visible and help prepare consensus arguments |
| Users | Meera, Karthik |
| Layout | Role lanes: Engineering, R&D, Operations, Procurement, Finance, Management. Each lane holds contact cards; empty lanes show a gap marker |
| Contact card | Name, title, validity of role, last interaction, channel (email/WhatsApp/phone), evidence badge, sentiment-neutral interaction count |
| Panels | Missing roles (with suggested ways to discover), Potential priority conflicts (e.g. Engineering prefers speed, Finance prefers cost), Shared-goal talking points generated from account claims, each cited |
| Controls | Add contact (proposal), Assign role, Mark left company, Request intro via existing contact, Copy talking points |
| States | No contacts mapped: prompt to import from CRM; stale contact: age badge and "verify still at company" |
| Powered by | Person-to-org and role relationships, interaction history, role model |

```
+--------------------------------------------------------------------------------+
| Coverage: 3 of 6 roles mapped                                                    |
+-------------+-------------+-------------+-------------+-----------+-------------+
| ENGINEERING | R&D         | OPERATIONS  | PROCUREMENT | FINANCE   | MANAGEMENT  |
| Dev Menon   | (none)      | Sana Iyer   | Priya Rao   | [ GAP ]   | Arun K.     |
| Lead eng.   |             | Ops head    | left 14 Mar | no contact| CEO, budget |
| 3 calls     | [GAP]       | 1 email     | [Stale]     | found     | 0 contacts  |
| [Evidence]  |             |             | [Verify]    | [Find]    |             |
+-------------+-------------+-------------+-------------+-----------+-------------+
| PRIORITY CONFLICTS: Engineering (speed to prototype) vs Operations (delivery risk)|
| SHARED-GOAL POINTS:  1 Lower production risk through validated carrier board [1] |
|                      2 Predictable delivery window across sites [3]              |
+--------------------------------------------------------------------------------+
```

### 5.8 Account 360 → Products and Support tabs

**Products tab**: purchase ledger (SKU, qty, date, order source, INR value), open quotes, BOM list with validation state, installed-product map, and a "Compatible next items" strip that opens the Compatibility Drawer. Actions: Add BOM, Request technical validation (task to Karthik), Compare quote to BOM. States: BOM unvalidated shown as "Unvalidated by engineer".

**Support tab**: tickets, RMAs, delivery delays, refund disputes, warranty claims, feedback notes, each with status and age. A **Sensitivity state panel** shows the current rule fired (e.g. `RMA open > 7 days`), the recommendations it suppresses, and who can resolve it. Actions: Link ticket to account (proposal), Mark resolved (syncs from source, not user-set), Override suppression (Tier 3, needs manager confirmation and a reason, logged).

```
PRODUCTS                                         SUPPORT
+-----------------------------------------+     +---------------------------------+
| Ledger: SKU | Qty | Date | Src | INR     |     | RMA-117 Orin carrier  OPEN 19d  |
| Orin Nano DevKit | 10 | Mar | Store | 8.2L|     | Delivery delay D-904  closed    |
| BOM v2  (unvalidated by engineer)       |     | Refund dispute  none            |
| Compatible next: [Carrier] [Camera] ... |     +---------------------------------+
| [Request validation] [Compare quote/BOM]|     | Rule: RMA open >7d => suppress  |
+-----------------------------------------+     | Suppressed: 2 upsell signals    |
                                                | [Override (needs confirmation)] |
                                                +---------------------------------+
```

### 5.9 Territory Queries — PRIORITISE

| Item | Specification |
| --- | --- |
| Purpose | Let a manager ask a complex multi-hop question in plain language, understand how it was interpreted, and act on the ranked result |
| Primary user | Vikram |
| Header | Query bar (natural language), Saved queries menu, Territory scope selector |
| Sections | (1) Interpretation strip of editable logic pills. (2) Result table with ranking and match reasons. (3) Exclusions and data-gaps panel. (4) Territory workload panel. (5) Bulk action bar |
| Pills | Grouped by type: Geography, Purchase, Public signal, Quote status, Recency. Each pill is editable (operator, value, window). AND/OR groups visible. Ambiguous phrases are flagged: "Interpreted 'recently' as 90 days. \[Change\]" |
| Result columns | Rank, Account, Region, Matched conditions (check marks), Last purchase, Public signal (with class chip), Quote status, Sensitivity, Owner |
| Row expansion | "Why matched": each condition with its supporting claim and citation marker |
| Exclusions panel | Counts and reasons: "14 excluded: open quote within 45 days (9), suppressed for support (3), missing region data (2)". Each count is clickable to list the records |
| Workload panel | Accounts per owner and region matching the query; shows imbalance and unowned accounts |
| Controls | Edit pill, Add condition, Save query, Share query, Select rows, Assign follow-up (opens Assign Modal), Export list, Subscribe (digest when new accounts match) |
| States | Zero results: suggests which pill removes the most constraints and shows counts for each relaxation. Interpretation uncertain: asks one clarification chip. Missing data: shows "N accounts could not be evaluated for Public signal" |
| On click | Row opens Account 360 (Signals tab if a signal pill matched); Citation opens Evidence Drawer; Assign creates tasks in each owner's inbox and, when connected, CRM tasks (Tier 3 confirmation) |
| Powered by | NL to structured filter interpretation (LLM), deterministic execution, multi-hop traversal over account-product-signal-quote edges, ranking, exclusion accounting |

```
+--------------------------------------------------------------------------------+
| [ Show companies in Karnataka or Tamil Nadu that bought Jetson or LiDAR in the  |
|   last 12 months, recently raised funding or posted robotics jobs, and have no  |
|   open quotation in the last 45 days ]                           [Run] [Saved v]|
+--------------------------------------------------------------------------------+
| HOW I READ THIS (edit any pill)                                                  |
| GEO: [State in KA, TN x] AND PURCHASE: [Category in Jetson, LiDAR x][12 mo x]    |
| AND ( SIGNAL: [Funding x] OR [Robotics jobs x][90 d: 'recently' - change] )      |
| AND QUOTE: [No open quotation, 45 d x]                      [+ add condition]    |
+--------------------------------------------------------------------------------+
| 23 MATCHES   Sort: Priority v          | WORKLOAD                                |
| # Account      Reg  Match     Quote  Own | Meera   8 |########        KA 14 TN 9    |
| 1 Acme Rob.    KA   4/4 OK    none   Mee | Rohan   3 |###             Unowned 4     |
|   why: Orin x10 Mar [1], Series A [4], 3 roles [5], no quote 45d                 |
| 2 Vayu Drones  KA   4/4 OK    none   --  | Imbalance flagged                       |
| 3 IISc Lab 4   TN   4/4 [!]   none   Roh |                                         |
|   [!] suppressed: delayed shipment                                              |
+-------------------------------------------+----------------------------------+
| EXCLUDED: 14 (open quote 9 | support-suppressed 3 | missing region 2) [view]      |
| GAPS: 5 accounts have no public-signal coverage and could not be evaluated       |
| [Assign selected (6)]   [Export]   [Subscribe to this query]                     |
+--------------------------------------------------------------------------------+
```

### 5.10 Lead Discovery — DISCOVER

| Item | Specification |
| --- | --- |
| Purpose | Grow revenue from existing customers and find genuinely new organisations without duplicate outreach |
| Primary users | Vikram, Meera, Rohan |
| Structure | Two hard-separated tabs with different colour-independent headers and different row types: **Expand (existing customers)** and **Net-new (not in CRM)**. A lead can never appear in both. If a net-new candidate resolves to an existing account, it is removed from Net-new and offered in Expand with a note |
| Expand tab | Rows are existing accounts with new buying signals. Columns: Account, Installed products, Suggested progression, Signal, Confidence, Sensitivity. Suppressed rows appear in a collapsed "Held back (support issue)" group, not hidden silently |
| Net-new tab | Rows are discovered organisations. Columns: Organisation, Type (startup/university/industrial/OEM), Parent, Evidence (cited), Relevance reason, Lookalike-of, Dedup status, Source licence |
| Dedup status | `Not in CRM (checked 5 sources)`, `Possible match: review`, `Resolved to existing: moved to Expand` |
| Detail panel | Right panel with evidence list, lookalike comparison to a named successful customer, parent/subsidiary resolution, lawful-source note |
| Controls | Create lead task (assign), Add to CRM as proposal (Tier 3, human confirmation), Dismiss with reason (feeds learning), Mark not-relevant sector, Save search |
| No outreach | There is no send button anywhere. Actions only create tasks, notes or CRM proposals for a human to execute |
| States | No new leads: show coverage by source. Source unavailable: label and continue. Evidence thin: relevance score hidden, shows "Insufficient evidence to rank" |
| On click | Row opens detail panel; "Open full brief" opens Account 360 in provisional-account mode (labelled "Not yet a customer"); "Possible match: review" opens Match Review Panel |
| Powered by | Public evidence ingestion, entity resolution against internal graph, lookalike similarity over typed features, lifecycle rules for Expand |

```
+--------------------------------------------------------------------------------+
| Lead Discovery    [ EXPAND: existing customers (18) ]   [ NET-NEW: not in CRM (41)]|
+--------------------------------------------------------------------------------+
| NET-NEW                    Filter: [Type v][Region v][Signal v]      [Save search]|
| Organisation      Type     Evidence                 Dedup            Lookalike    |
| Kestrel Robotics  Startup  Funding Nov 2026 [PUB]   Not in CRM (5)    ~ Acme       |
|                            Hiring 4 roles   [PUB]                                  |
| PSG Tech Robotics University Grant award [PUB]      Possible match: review          |
|  (sub of PSG Group)                                                              |
+--------------------------------------------------------------------------------+
| DETAIL: Kestrel Robotics                         Source licence: permitted feed  |
| Why relevant: Edge-AI roles, Jetson mentioned in job posts [5]                    |
| Parent: none found    Dedup: checked Zoho, Store, IndiaMART, GeM, ERP             |
| [Create lead task] [Add to CRM (proposal)] [Dismiss: reason v]                   |
+--------------------------------------------------------------------------------+
```

### 5.11 Next-Need Signals — ANTICIPATE

| Item | Specification |
| --- | --- |
| Purpose | Explain what an existing customer will probably need next, grounded in hardware progression and evidence |
| Primary users | Meera, Karthik, Vikram |
| Layout | Left feed of signals sorted by confidence and freshness; right detail with the **Hardware Progression Path** and evidence |
| Signal card | Account, predicted need, confidence, freshness, stage in lifecycle, sensitivity ribbon if suppressed |
| Detail sections | (1) What they may need. (2) Why we believe it: internal facts list, public evidence list (separate classes). (3) Progression path with current stage marked. (4) Compatible products (deterministic rule IDs shown). (5) What would confirm or disprove. (6) Related enquiries and outcomes of similar signals |
| Progression path | Ordered stages: Dev Kit, Carrier Board, Sensors/Cameras/LiDAR, Thermal Enclosure, Production Modules, Bulk Deployment, Fleet Support & Reorders. Stages already purchased filled, inferred next stage highlighted, uncertain stages labelled hypothesis |
| Controls | Accept (creates task), Edit hypothesis, Reject with reason (required, drives learning), Request technical validation, Snooze, Open compatibility drawer |
| Suppression | When sensitivity rule fires, card moves to "Held back" with the rule, the resolve-first action and expected release condition. Pitch buttons are removed, not disabled |
| States | No signals: explains thresholds. Low evidence: confidence capped and labelled. Stale evidence: signal demoted |
| On click | Signal opens detail; product opens Compatibility Drawer; evidence opens Evidence Drawer; account name opens Account 360 Signals tab |
| Powered by | Purchase history, catalogue relations, BOMs, reorder-cycle models, hiring/funding/grant/tender evidence, support state |

```
+---------------------------+----------------------------------------------------+
| SIGNALS (12)  [Held back 3]| ACME ROBOTICS: May need production-grade carrier   |
| * Acme Robotics    HIGH    | Confidence: MEDIUM-HIGH   Freshness: 12 d          |
|   carrier board  12d       |                                                    |
| * Vayu Drones      MED     | PROGRESSION                                        |
|   camera + LiDAR  40d      | [DevKit]=>[Carrier]->[Sensors]->[Enclosure]->      |
| * IISc Lab 4       [!]HELD |   owned      NEXT     later     later               |
|   RMA-117 open            | ->[Production modules]->[Bulk]->[Fleet support]     |
|                           |                                                    |
|                           | WHY: [INTERNAL] 10x Orin Nano DevKit, Mar [1]      |
|                           |      [PUBLIC] 3 embedded hires Nov [5]             |
|                           |      [HYPOTHESIS] moving prototype to production    |
|                           | COMPATIBLE (rule C-114): Carrier A, Carrier B       |
|                           | CONFIRM: customer mentions custom carrier or volume |
|                           | DISPROVE: no further hiring; no BOM revision in 90 d|
|                           | [Accept] [Edit] [Reject v] [Request validation]     |
+---------------------------+----------------------------------------------------+
```

### 5.12 Buying-Group Intelligence (cross-account lens)

Account-level map lives in Account 360. The cross-account lens is a Territory result view: toggle "Show as committee coverage", which adds columns `Roles mapped`, `Missing role`, `Champion contact`, `Stale contacts`. Vikram uses it to find accounts where the missing Finance approver blocks a deal. No separate page.

### 5.13 Product Catalogue and Compatibility Intelligence

| Item | Specification |
| --- | --- |
| Purpose | Authoritative, deterministic product and compatibility knowledge for recommendations and BOM validation |
| Primary user | Karthik; reference for everyone |
| Layout | Left taxonomy tree (family > series > SKU). Centre SKU detail. Right compatibility and lifecycle panel |
| SKU detail | Specs, status, aliases and custom part numbers, datasheet links, customer mappings |
| Compatibility | Rule table: `Carrier X supports Orin Nano/NX`, with rule ID, source (manufacturer doc), validated-by, date. Matrix view of module vs carrier vs sensor |
| Lifecycle | Typical progression and expected reorder interval per family, editable by authorised users with audit |
| BOM Validator | Paste/upload BOM; each line resolves to SKU (or flagged unknown), compatibility checks run deterministically, failures explained with rule ID |
| Requirement-to-SKU | Enter natural-language requirement; LLM extracts parameters; the result list is filtered by deterministic rules; unmatched needs flagged |
| Controls | Add/edit rule (Tier 2 proposal with reviewer), Map customer part number, Validate BOM, Export validated BOM to task |
| States | Unknown part: "Not in catalogue; request mapping". Rule missing: "No rule found; not asserted compatible" |
| Connects to | Next-Need (opened as drawer), Account Products tab, Lead Expand tab |

```
+-----------------+---------------------------------+-----------------------------+
| TAXONOMY        | SKU: Jetson Orin Nano DevKit    | COMPATIBILITY               |
| Compute         | Specs: ... Status: Active       | Carrier boards: A, B        |
|  Jetson         | Aliases: "Orin Nano kit", ...   |  rule C-114 [src] 2026-09   |
|   Orin Nano  <  | Customer part maps: 3           | Cameras: IMX219 ... rule    |
|   Orin NX       |                                 | LiDAR: (no rule found)      |
| Sensors         |-------------------------------- | LIFECYCLE                   |
| Carriers        | BOM VALIDATOR                   | DevKit->Carrier->...        |
| Enclosures      | [Paste BOM / upload]   [Run]    | Reorder interval: editable  |
| Services        | Line 3: unknown part [Map]      |                             |
+-----------------+---------------------------------+-----------------------------+
```

### 5.14 Scoped Knowledge Graph Explorer

| Item | Specification |
| --- | --- |
| Purpose | Let experts inspect relationships when tables are not enough |
| Users | Ananya, Meera, Karthik |
| Entry | Only from a node: "Relationships" on an account, contact, signal or merge. Never a top-level page |
| Layout | Right drawer (or bottom sheet) centred on the starting node, limited to 1 hop by default, expandable to 2 hops, hard cap (e.g. 40 nodes) with "N more" |
| Node/edge types | Organisation, Person, Product, Enquiry, Order, Signal; edges `works_at`, `parent_of`, `purchased`, `supports`, `same_as (merged)`, `soft_link`. Each edge shows validity window and class |
| Controls | Expand hop, Filter edge types, As-Of, Switch to list view (accessible table of the same data), Open node in Account 360 |
| Click | Edge opens Evidence Drawer; node opens its Account 360 or Contact card |
| Powered by | Graph traversal, edge provenance |

```
+----------------------------------------------------+
| Relationships: Acme Robotics     hops [1][2]  [List]|
|            (Priya Rao)--works_at(ended)--+         |
|                                          |         |
|  (Acme Group)--parent_of-->[ACME ROBOTICS]--purchased-->(Orin Nano x10)
|                                          |         |
|                          same_as <-- (IndiaMART: ACME ROBO)  [merged 0.97] |
|                          soft ~ --> (Acme Systems LLP)  [review]            |
| Filter edges: [all v]   As-of: Now   Showing 9 of 9                         |
+----------------------------------------------------+
```

### 5.15 Evidence and Provenance Drawer

| Item | Specification |
| --- | --- |
| Purpose | Prove any claim without leaving the current workspace |
| Opens from | Any citation marker, timeline event, graph edge, match reason, query result |
| Sections | (1) Claim text and class chip. (2) Source list, one entry per supporting source: type, record ID or URL, source authority, fetched/ingested timestamp. (3) **Exact excerpt** with highlighted span, or the structured record fields. (4) Validity window and ingestion time (bi-temporal). (5) Confidence with plain-language basis. (6) Conflicts: other sources claiming differently, shown side by side. (7) History: earlier versions, who changed, supersession reason. (8) Licence/lawful-basis note for public sources. (9) Actions |
| Actions | Open source record, Correct this, Mark disputed, Mark stale, Copy citation, Add to call notes |
| Behaviour | Slides over the right side; workspace stays interactive behind it; arrow keys step between citations in the same brief; Esc closes |
| States | Source deleted/unavailable: shows the stored excerpt and "Original no longer accessible". Redacted by permission: shows existence and class only |

```
+------------------------------------+
| EVIDENCE   [4]            [x close]|
| Claim: Acme raised Series A Oct 2026|
| [PUBLIC]  Confidence: Supported     |
| SOURCES (2)                         |
|  1 MCA filing SH-7  authority: HIGH |
|    fetched 2026-11-03  [open source]|
|    "...allotment of 1,240,000 equity |
|     shares to ..."  (excerpt)        |
|  2 News article  authority: MEDIUM  |
| VALID: 2026-10-21 -> open           |
| LEARNED: 2026-11-03                 |
| CONFLICTS: none                     |
| HISTORY: first recorded 03 Nov      |
| Licence: permitted feed #MCA-01     |
| [Correct] [Mark stale] [Copy cite]  |
+------------------------------------+
```

### 5.16 Stewardship & Admin workspace (combined)

One workspace with left sub-navigation: **Review Queue**, **Data Quality**, **Connectors**, **Audit & Governance**, **Privacy**, **Monitoring & Cost**. Primary user: Ananya; Vikram sees a read-only subset.

#### 5.16.1 Entity Resolution / Merge-Split Review

| Item | Specification |
| --- | --- |
| Purpose | Adjudicate ambiguous identities and reverse wrong ones with full lineage |
| Layout | Left: queue (sorted by impact and confidence, filter by type: new match, flagged-wrong, hierarchy, conflict). Right: Match Review Panel |
| Match Review Panel | Side-by-side record cards with differing fields highlighted; **Match evidence list** (each feature, weight, contribution: GSTIN equal, name similarity 0.86, domain different, pincode equal); overall confidence band; known risk notes (e.g. same name, different GSTIN); downstream impact ("affects 4 orders, 2 quotes, 1 brief") |
| Actions | Approve merge, Edit (change relationship to subsidiary/branch/soft link), Reject (creates do-not-merge), Defer, Ask colleague |
| Reverse/Split view | For an existing merge: lineage timeline, original records restored preview, which claims will reattach where, option "Create permanent do-not-merge" (default on for flagged false matches), confirm modal (Tier 3) |
| Bulk | Select same-pattern proposals (e.g. same-domain university departments) for batch approve with a sample preview |
| States | Empty queue: "No pending reviews. Last auto-link batch: 41 audited". Conflict between two stewards: escalation state |
| On click | Opens Graph Panel for the pair; opens Audit entry after action |
| Powered by | Candidate blocking, scoring explanations, merge lineage, constraint store |

```
+-------------------------+-------------------------------------------------------+
| REVIEW QUEUE (17)       | MATCH REVIEW                      conf: 0.62 (ambiguous)|
| [All v][New][Flagged]   |  RECORD A: Zoho  "Orbit Dyn. Pvt Ltd"| RECORD B: IndiaMART    |
| > Orbit Dyn. vs ODS  0.62|  GSTIN 27AAA...  Pune               |  "ODS Systems"  Pune   |
|   Acme vs Acme Sys   0.55|  email @orbitdyn.in                  |  email gmail.com       |
|   [FLAGGED] Nova vs..    |-------------------------------------------------------|
|   IISc Lab4 hierarchy    | MATCH EVIDENCE                                        |
|                         |  GSTIN: B missing          +0.00                       |
| Impact: 4 orders, 1 brief|  Name similarity 0.86      +0.30                       |
|                         |  Pincode equal             +0.15   Domain differs -0.10 |
|                         | Risk: name token shared with unrelated firm in same city|
|                         | [Approve merge] [Edit: subsidiary v] [Reject + do-not-merge]|
+-------------------------+-------------------------------------------------------+

REVERSE VIEW (existing merge)
+--------------------------------------------------------------------------------+
| Merge M-0392: Nova Robotics + Nova Labs   made 2026-11-20 (auto, conf 0.91)     |
| Flagged wrong by Rohan 12 Dec: "different companies, different GSTIN"           |
| LINEAGE: records restored: Zoho A-77, Store S-12 | claims reattaching: 14        |
| Undo effect: 3 orders return to Nova Labs, 1 brief regenerated                   |
| [x] Create permanent do-not-merge   [Reverse merge]  (audit entry created)       |
+--------------------------------------------------------------------------------+
```

#### 5.16.2 Data Ingestion and Connector Management

| Item | Specification |
| --- | --- |
| Purpose | Connect sources, see their health, and control what the system may read |
| Layout | Connector cards grid, then detail pane per connector |
| Connector card | Name, mode (**Live read-only**, **File upload**, **Simulated**), last sync, record count, latency, error count, lawful-basis tag |
| Detail pane | Field mapping, sync schedule, sample records, rejected records with reasons, episode counts, re-ingest, pause, disconnect |
| Onboarding wizard | Choose source, grant read-only, map fields, preview, run first ingest, review diagnostic (match counts, ambiguous proposals, coverage) |
| Controls | Upload CSV, Add connector, Pause, Re-sync, Rotate credentials, Set refresh cadence for public evidence |
| States | Failing: card shows error and affects downstream banner ("GeM data 3 h old"). Simulated connectors carry a persistent **SIMULATED** label everywhere their data is shown |
| Powered by | Episode layer, ingestion monitors |

```
+--------------------------------------------------------------------------------+
| CONNECTORS                                                      [+ Add source]  |
| +----------------+ +----------------+ +----------------+ +----------------+     |
| | Zoho CRM       | | Storefront CSV | | IndiaMART      | | GeM            |     |
| | LIVE READ-ONLY | | FILE UPLOAD    | | SIMULATED      | | SIMULATED      |     |
| | synced 08:55   | | 2,410 rows     | | sample feed    | | sample feed    |     |
| | 0 errors       | | 3 rejected     | | label shown    | | label shown    |     |
| +----------------+ +----------------+ +----------------+ +----------------+     |
| Detail: Zoho CRM | mapping | schedule | sample records | rejected | [Re-sync]    |
+--------------------------------------------------------------------------------+
```

#### 5.16.3 Data Quality and Stewardship

| Item | Specification |
| --- | --- |
| Purpose | Monitor and improve identity and field quality |
| Sections | Quality scorecard (duplicate rate, orphan records, unresolved conflicts, stale-fact share), Field survivorship rules (per field: authority order, recency tie-break, manual-lock), Conflict list, Confidence calibration chart (predicted vs observed accuracy), Correction inbox from frontline users |
| Controls | Edit survivorship rule (Tier 2, preview of changes), Resolve conflict (choose, keep both with context, mark unknown), Re-run matching on selection, Export quality report |
| On click | Metric opens the filtered record list; conflict opens Evidence Drawer with both claims |
| Powered by | Field-level claims, calibration records, feedback events |

#### 5.16.4 Audit, Permissions and Governance

| Item | Specification |
| --- | --- |
| Audit log | Immutable, filterable by actor (human or system tier), object, action, time; each entry links to affected claims and can open the before/after |
| Permissions | Role and attribute rules (territory, product line, sensitivity), permission test ("Preview as user X"); retrieval respects the same rules so briefs and queries never reveal restricted data |
| Privacy | Lawful-basis tags per source, opt-out and suppression list, data-subject request tracker (access, correction, erasure) with workflow states, erasure impact preview (raw episode redaction vs derived claim removal) |
| Safety | Suspicious-source and prompt-injection monitor: flagged documents and quarantined episodes with reason |
| Controls | Process opt-out, Run erasure (Tier 3, two-person confirmation), Quarantine/release source, Export audit |

#### 5.16.5 Monitoring and Cost

Connector latency and error charts, matching throughput, LLM/API usage by workflow, variable cost per brief and per query, budget alert thresholds, and model usage log. Controls: set budgets, pause expensive jobs. Cost is shown as INR per account-brief and per 1,000 resolved records.

```
+--------------------------------------------------------------------------------+
| Stewardship: Review(17) | Quality | Connectors | Audit | Privacy | Cost            |
+--------------------------------------------------------------------------------+
| QUALITY            dup rate 3.1%   conflicts 12   stale 18%   calibration ok     |
| AUDIT   12 Dec 10:41  Tier2  Ananya  reversed merge M-0392  [before/after]       |
| PRIVACY  DSR open: 2   suppression list: 31   erasure preview available          |
| COST     LLM today INR 412   per brief INR 3.2   budget 61% used                  |
+--------------------------------------------------------------------------------+
```

### 5.17 Notifications, Tasks and Collaboration

| Item | Specification |
| --- | --- |
| Form | Global right rail with four tabs: Inbox, Tasks, Comments, Proposals. Not a standalone page |
| Inbox | Priority digests, pre-meeting brief ready, connector failure, merge flagged, suppression released |
| Tasks | Assigned follow-ups (from Territory, Leads, Signals), technical validation tasks, handoffs; each carries a linked account and linked evidence |
| Comments | Threads attached to an account, claim, signal or proposal; @mentions; resolved state |
| Proposals | Tier 2 items awaiting the user's approval, shown in the same Approve/Edit/Reject format |
| Handoff | Escalate opens Handoff Modal: choose recipient role (Enterprise AE, Pre-sales Engineer), context bundle (original enquiry, notes, purchase history, technical checklist), recipient sees a banner "Handed off from Rohan" and inherits the same Account 360 |
| CRM sync | Tasks can be mirrored to Zoho tasks; mirroring is Tier 3 and off by default |

### 5.18 Embedded CRM Panel (delivery surface, not a separate app screen)

A compact panel designed for a Zoho CRM record sidebar. Shows: identity badge with linked-identity count, sensitivity ribbon, three-line brief (last order, open quote, support state), top next action, buying-group gaps, and "Open full brief". All items carry citation markers that open a minimal evidence popup. Read-oriented; any write is a Tier 3 confirmation. **Status in sprint: designed and shown as a clearly labelled simulated embed; it is not a live Zoho extension.**

```
+-- ThinkGraph (in Zoho record) ----+
| Acme Robotics  [5 identities]     |
| [!] RMA-117 open: no upsell       |
| Last order 34d | Open quote 9d    |
| Missing: Finance approver         |
| Next: confirm carrier needs [2]   |
| [Open full brief]   SIMULATED    |
+-----------------------------------+
```

---

## 6. Deliverable 6 — Cross-workspace interaction map

### 6.1 Navigation graph

```
                     +---------+
                     |  HOME   |-----------------------------+
                     +----+----+                             |
          priority card   |   intake card                    | digest
                          v                                  v
   +-----------+     +-----------+   Assign   +----------------------+
   | TERRITORY |---->| ACCOUNT   |<-----------|  TASKS / INBOX rail  |
   +-----------+ row | 360       |            +----------------------+
   +-----------+     |  Brief    |
   |  LEADS    |---->|  Timeline |--(merge event)--> MATCH REVIEW
   | expand/new| row |  Hierarchy|                        ^   |
   +-----------+     |  Buying   |--(flag wrong match)----+   |
   +-----------+     |  Products |--(SKU)--> COMPATIBILITY DRAWER <-- CATALOGUE
   | NEXT-NEED |---->|  Support  |--(rule fires)--> SENSITIVITY RIBBON
   +-----------+     |  Signals  |
                     +-----+-----+
   any claim [n] -----------+----------> EVIDENCE DRAWER (global)
   "Relationships" ---------------------> GRAPH PANEL (scoped)
```

### 6.2 Transition table

| From | Trigger | To | Context carried | Graph/data effect |
| --- | --- | --- | --- | --- |
| Lead (Net-new) | Open full brief | Account 360 (provisional) | Evidence list, dedup result | None; read only |
| Lead (Net-new) | Possible match | Match Review Panel | Candidate pair | Creates proposal if user escalates |
| Account Brief | Citation click | Evidence Drawer | Claim id | None |
| Account Brief | Correct this | Correction Popover | Claim id, proposed value | Creates correction proposal; on approval writes superseding claim, invalidates old one, re-renders brief |
| Account Brief | Flag wrong match | Stewardship queue | Identity link id, user reason | Creates `flagged` review; linked identity marked "under review" in UI; no data deleted |
| Merge Review | Reverse merge | Account 360 (both) | Lineage | Records restored; claims reattached; do-not-merge written; briefs and signals recomputed; audit entry; notification to owners |
| Next-Need signal | SKU click | Compatibility Drawer | SKU, account installed base | None |
| Next-Need signal | Accept | Tasks rail | Signal evidence bundle | Creates task; records acceptance as learning event |
| Next-Need signal | Reject (reason) | Feed | Reason code | Lowers similar-signal weight; learning event |
| Territory result | Assign selected | Assign Modal, then Tasks | Query, matched conditions | Creates tasks with the query snapshot attached |
| Territory result | Save | Saved queries | Pills | Stores structured filters, not prose |
| Support ticket (source) | Opened or aged beyond rule | Sensitivity ribbon on Account 360, Home, Territory, Leads, Signals | Rule id | Recommendation eligibility flips to suppressed everywhere; release on ticket close |
| Home intake | Not this account | Match Review Panel | Enquiry, candidate | Creates negative feedback for the matcher |
| Connector failure | Alert | Connectors detail | Source | Coverage footer on all affected views updates |
| Escalate | Handoff Modal | Recipient Account 360 | Notes, enquiry, checklist | Creates handoff task and access scope |

### 6.3 Support dispute changes recommendation eligibility

```
Support source ticket opened/aged
        |
        v
 Claim: ticket OPEN (INTERNAL) --> Rule engine: "open > 7 days" => sensitivity=ON
        |
        +--> Account 360 : ribbon on, Brief next-actions swapped for resolve-first
        +--> Signals     : upsell signals moved to "Held back", buttons removed
        +--> Leads Expand: row moved to "Held back" group
        +--> Territory   : row flagged, excluded if "exclude suppressed" pill is on
        +--> Home        : priority card shows ribbon, action becomes "Check support status"
        |
Ticket closed in source --> sync --> rule releases --> views refresh, owner notified
```

### 6.4 Human correction propagation

```
User corrects claim -> Proposal -> Steward/owner approves
   -> new claim (valid-time, ingest-time, source = 'human correction by X')
   -> old claim superseded (kept, struck-through in timeline)
   -> dependent views invalidated: brief, hierarchy roll-up, signal, territory index
   -> learning event: matcher weight, field authority, calibration
   -> audit entry + notification to affected owners
```

---

## 7. Deliverable 7 — End-to-end journeys

### Scenario 1 — First-time onboarding

| Step | Screen | System decision | Human decision | Graph update |
| --- | --- | --- | --- | --- |
| 1 | Connectors → Add source | Zoho connector in read-only mode, no write scopes requested | Admin grants read | Episodes written for accounts, leads, deals |
| 2 | Connectors → Upload CSV | Parse storefront order export, reject malformed rows with reasons | Admin confirms field mapping | Order and customer episodes |
| 3 | Onboarding diagnostic | Normalise, block, score; exact GSTIN/email matches auto-link (Tier 1) | None | Entities created with `auto` merge lineage |
| 4 | Review Queue | Ambiguous pairs become proposals | Steward approves/rejects the first batch | Approved merges, do-not-merge for rejects |
| 5 | Diagnostic summary | Shows: records in, entities out, duplicate rate, coverage by source | User picks an account | None |
| 6 | Account 360 → Brief | Generates proof-first brief from claims; public section says "not yet refreshed" if no public connector | User inspects a citation | None; **original CRM untouched** |

### Scenario 2 — Morning sales triage

| Step | Screen | System | Human | Result |
| --- | --- | --- | --- | --- |
| 1 | Home | Builds capped Top 5 using open quotes, enquiries, signals; applies sensitivity | Rohan reviews | Queue visible |
| 2 | Intake card | New IndiaMART enquiry "ACME ROBO" resolves to Acme Robotics at 0.97 via name + pincode + prior contact | Rohan opens side panel | Enquiry attached to entity as new episode |
| 3 | Enquiry panel | Shows history, open quote, recommended starter/bulk SKU from compatibility rules | Rohan calls; adds note | Note claim stored |
| 4 | Task | Follow-up created | Rohan marks handled | Outcome learning event |

### Scenario 3 — Pre-call preparation

Home pre-call strip → Account 360 Brief → Buying Group tab (finance gap shown) → click a public catalyst → Evidence Drawer → Support tab confirms no open issue → talking points generated from cited claims → Meera pins three points to call notes. System decisions: coverage strip says public evidence moderate; talking points only use claims with citations. Human: chooses which points to use. Graph effect: note claims and "talking point used" event for learning.

### Scenario 4 — Multi-hop territory query

Vikram types the query → interpreter emits pills and flags "recently" → Vikram edits it to 60 days → deterministic engine traverses Account→Purchased→Product(category), Account→Signal, Account→Quote → results ranked with explanations → exclusions panel shows 14 excluded with reasons → Vikram selects six and assigns. Graph effect: saved-query object, tasks linked to accounts. Notification to six owners.

### Scenario 5 — Expansion and net-new

Leads → Expand: dev-kit buyers with production-component progression, held-back rows shown separately. Vikram assigns three. Leads → Net-new: discovered organisations checked against all internal sources; one resolves to an existing account and moves to Expand; one remains "Possible match" and opens Match Review. Human: approves "Add to CRM as proposal" for two (Tier 3). Graph: new provisional entities with `not_customer` status; no outreach sent.

### Scenario 6 — False-merge recovery

| Step | Screen | Action |
| --- | --- | --- |
| 1 | Account 360 → Linked identities | Rohan sees two unrelated GSTINs under one account; clicks Flag wrong match with a reason |
| 2 | System | Identity link marked "under review"; proposal enters queue; owners notified; account shows a review banner |
| 3 | Stewardship → Reverse view | Ananya inspects lineage, match evidence and impact |
| 4 | Confirm modal | Ananya reverses the merge and ticks permanent do-not-merge |
| 5 | System | Original records restored; claims reattach per source; hierarchy and roll-ups recomputed; do-not-merge written; blocking skips the pair forever |
| 6 | Audit | Entry with actor, reason, before/after; Rohan notified |

### Scenario 7 — Support-sensitive opportunity

Signal appears (hiring + dev kit purchase) → sensitivity rule sees RMA open 19 days → signal placed in Held back with ribbon → Meera opens account, brief replaces upsell actions with "Resolve RMA-117" → she tasks support owner → ticket closes in source → sync releases suppression → signal returns with a note "released after RMA closed". Human decision: Meera chooses timing of the pitch. Any override requires manager confirmation and a logged reason.

### Scenario 8 — Cross-team handoff

Rohan escalates a 200-unit enquiry from the Account 360 header → Handoff Modal picks Enterprise AE and Pre-sales Engineer, bundles original enquiry, purchase history, notes and an empty technical validation checklist → recipients get tasks and a "Handed off" banner → Karthik validates the BOM in the Catalogue and links the result → Meera sees the validated BOM and buying group. Graph: ownership edges updated with valid-from dates; both histories retained.

### Scenario 9 — Re-engagement through existing tools

The Embedded CRM Panel appears on the Zoho record with a three-line brief and one cited action. Pre-meeting notification includes the same panel. Any "Correct this" in the panel writes the same correction proposal. Rep opens the full app only for deeper evidence. **Labelled simulated in the sprint.**

---

## 8. Deliverable 8 — Signature product experiences

| Experience | Where | How it appears and behaves |
| --- | --- | --- |
| Reversible merge/split | Account 360 identity strip, Merge Review | Linked-identities popover with per-link Inspect/Unlink; Match Evidence list with weights; Reverse view shows lineage, restore preview and impact; do-not-merge is a visible, reviewable constraint; no merge has a button that deletes source data |
| Proof-first account brief | Account 360 Brief | Three columns with distinct class chips and markers; every sentence cited; coverage strip first; gaps rendered as rows |
| Bi-temporal timeline | Account 360 Timeline | Dual tracks (valid time, ingestion time); As-Of scrubber re-renders whole account; superseded facts struck through with replacement and "learned on" date |
| Translucent natural-language territory query | Territory | Query bar produces editable pills; ambiguous terms flagged; every result has Why matched; exclusions and data-gaps counted and clickable |
| Hardware product-progression graph | Next-Need detail, Catalogue lifecycle | Linear stage path with owned/next/later states; each hop labelled by a rule id or flagged hypothesis; no AI-invented compatibility |
| Buying-group committee map | Buying Group tab | Role lanes with gap markers, stale-contact badges, conflict panel, cited shared-goal talking points |
| Support sensitivity ribbon and Do-Not-Pitch suppression | Everywhere accounts appear | Ribbon states rule, age and owner; pitch buttons removed (not just disabled); held-back groups visible so nothing silently vanishes; release is automatic from source closure |
| Claim-level evidence drawer | Global | One drawer, exact excerpt, bi-temporal data, conflicts, history, licence, corrections; non-blocking |
| Human stewardship and feedback loop | Corrections, Proposals, Review Queue, Quality | Frontline Correct-this and Flag-wrong-match feed a queue; approved changes create superseding claims; accept/reject reasons and outcomes feed matcher weights and calibration; a visible "Learned from your feedback" line on affected items |

---

## 9. Deliverable 9 — Connected demonstration flow (about 7 minutes)

One storyline, one account ("Acme Robotics"), where each action visibly changes something elsewhere. Demo data is a **controlled, labelled sample dataset**, including some deliberately messy records; no fact is presented as a real verified customer outcome.

| # | Beat | Screen | What the judge sees | Cross-effect shown later |
| --- | --- | --- | --- | --- |
| 1 | Fragmented records enter | Connectors | Zoho (read-only sample), storefront CSV, simulated IndiaMART/GeM feeds labelled SIMULATED; row counts; 3 rejected rows with reasons | Episode counts match later lineage |
| 2 | Auto-resolve and one ambiguous match | Onboarding diagnostic → Review Queue | "2,410 records → 1,370 entities; 41 auto-linked (audited); 17 need review". Judge sees a Match Evidence panel; presenter approves one, rejects one (creates do-not-merge) | The approved merge enlarges Acme's history |
| 3 | Unified account | Account 360 | Linked identities: Zoho account, store emails, IndiaMART name, GSTIN entity. Hierarchy tree with a soft link | Identity count is used in the brief |
| 4 | Proof-first brief | Brief tab | Three columns, coverage strip stating a public gap, one conflict (HQ city). Click citation → Evidence Drawer with exact excerpt and bi-temporal dates. Drag As-Of back: the finance contact reappears | Same claims power all later screens |
| 5 | Territory query | Territory | Typed query → pills; presenter edits "recently" to 60 days → 23 results with reasons, 14 exclusions explained | Acme ranks #1 |
| 6 | Next-need | Signals | Acme: carrier-board progression path with rule id, confidence, verify/disprove. Click SKU → Compatibility Drawer | Accept creates task in rail |
| 7 | Support suppression | Support tab → Signals | Open the (sample) RMA; ribbon appears; Acme's signal drops into Held back across Signals, Leads Expand and Home. Close the RMA in the sample source → signal returns | Eligibility changed in four places from one event |
| 8 | Correction feeds back | Brief → Correct this | Rohan corrects HQ city; steward approves; old value struck-through in Timeline; brief updates; "Learned from your feedback" appears; audit entry opened | Quality dashboard conflict count drops by one |
| 9 | False-merge recovery (closer) | Account 360 → Review | Flag a deliberately wrong sample merge, reverse it, do-not-merge written, both accounts restored with original records | Brief and roll-ups recompute live |

Presenter checklist: say "simulated" aloud for IndiaMART/GeM and the Zoho embed; show the audit log at the end as the proof that nothing was silently overwritten.

---

## 10. Deliverable 10 — 25-day implementation sequence

Principle: the product scope above does not shrink. The sequence orders *building* so that something end-to-end works by Day 12 and each later milestone deepens it. Where a capability is long-term, the screen exists with a truthful state (e.g. "Not connected").

```
Day:  1        5        9        13       17       21      25
      |--M1----|--M2----|--M3--------|--M4-------|--M5----|
      Data &   Graph &  4 workflows  Domain &    Integrate,
      identity evidence (thin->deep) governance  test, demo
```

| Milestone | Days | Implements | Depends on | Must work end-to-end | Sample/simulated data | Must be labelled | Show judges |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **M1 Foundational data and identity** | 1–5 | Episode store; CSV and Zoho read-only ingest (sandbox or exported sample); normalisation (names, GSTIN format, phones); exact matching; candidate blocking; probabilistic scorer; merge lineage and do-not-merge constraint store; connector status page | Sample datasets with seeded duplicates and traps (same-name different-company, abbreviations) | CSV in → entities out → ambiguous proposals queue | Synthetic Think Robotics style dataset; IndiaMART/GeM feeds simulated from files | SIMULATED on every non-live feed | Diagnostic: records in vs entities out, auto vs review |
| **M2 Shared graph and evidence infrastructure** | 6–9 | Temporal claim store (valid time + ingest time, supersession); provenance on claims; conflict detection; staleness rules; Evidence Drawer; as-of query; global search; permission-aware retrieval (role and territory scoping) | M1 entities | Any claim → drawer → source excerpt; as-of scrubber changes results | Public evidence as curated, licence-tagged sample documents (MCA-like filings, news, job posts) | Public sample source labelled with licence note and "sample" | Timeline and Evidence Drawer working on real claims |
| **M3 Four connected workflows** | 10–16 | Account 360 shell + Brief (three classes); Home; Territory NL-to-pills with deterministic execution and exclusions; Lead Discovery with dedup and Expand/Net-new split; Next-Need with progression path and sensitivity suppression; task/assign rail | M1, M2; catalogue seed (from D5 work started early) | Demo beats 3–7 run on one account without manual data tweaks | NL interpreter uses real LLM if available, with fixed fallback for the three demo queries (labelled) | "Interpreter fallback" noted if used | Full flow from account to territory to signal |
| **M4 Differentiating domain intelligence and governance** | 14–20 (overlaps) | Catalogue and compatibility rules, BOM validator; buying-group map and role gaps; Merge/Split Review incl. reverse; correction and feedback loop with learning events; audit log; field survivorship; privacy (opt-out, suppression); cost monitoring (token counts); hierarchy tree and roll-ups | M2, parts of M3 | Reverse merge restores records and updates briefs; correction propagates; suppression flips across views | Seeded false-merge case; seeded RMA case | Demo cases flagged as seeded | Beats 8–9 |
| **M5 Integration, testing, polish and demo readiness** | 21–25 | Embedded CRM panel (simulated); handoff flow; notifications digest; empty/loading/error states; accessibility pass (non-colour-only class markers); performance on sample scale; security checks (prompt-injection test documents, permission preview); script rehearsal; fallback recordings | All | Entire 7-minute script from clean start in under 2 retries | As above | Simulated embed, simulated connectors | Closing: audit log, honest-gaps view |

### 10.1 Capability readiness matrix (honest status)

| Capability | Sprint status | Long-term dependency |
| --- | --- | --- |
| Reversible resolution, lineage, do-not-merge | Working | Scale tuning |
| Bi-temporal claims, provenance, as-of | Working | Larger-volume indexing |
| Four workflows | Working on sample data | Live connector breadth |
| Zoho read-only | Live only if sandbox credentials are available; otherwise exported sample | Marketplace extension |
| IndiaMART, GeM, WhatsApp | **Simulated** | Licensed API/partner access |
| Public evidence (MCA, news, jobs, grants) | Curated licensed/sample set | Licensed data vendors or official APIs; no unrestricted scraping |
| Open API/webhooks | Documented endpoints, minimal implementation | Production auth and quotas |
| Read-oriented MCP context access | Design and stub, labelled "not operational" | Permission-aware gateway |
| Scoped human-confirmed writes | Design only | Per-field write governance |
| Offline field briefs, vertical ontology extensions, territory rebalancing, OEM/distributor collaboration | Roadmap panel in Admin, no pretend functionality | Cross-tenant governance, sync design |

### 10.2 Dependency order

```
episodes -> normalisation -> blocking/matching -> entities+lineage -> claims(bi-temporal)
   -> evidence drawer + search -> account 360/brief -> catalogue rules -> signals/suppression
   -> territory (filters over graph) -> leads (dedup against graph) -> stewardship + feedback
   -> embed/handoff/polish
```

---

## 11. Consolidated product diagram

```
+==============================================================================================+
|                                    THINKGRAPH                                                |
+==============================================================================================+

  MULTI-SOURCE DATA
  +-------------------------------------------------------------------------------------+
  | Zoho CRM | Storefront | IndiaMART | GeM | Email/RFQ | ERP/Finance | Support/RMA | CSV   |
  | Permitted public evidence: MCA/CIN, news, hiring, funding, grants, tenders              |
  +------------------------------------------+------------------------------------------+
                                             |  read-only, lawful-basis tagged
                                             v
  +-------------------------------------------------------------------------------------+
  | IMMUTABLE EPISODES -> NORMALISE -> BLOCK -> MATCH -> HIERARCHY -> REVERSIBLE DECISION |
  | (exact: GSTIN/PAN/CIN/domain)  (probabilistic)  (do-not-merge always enforced)        |
  +------------------------------------------+------------------------------------------+
                                             v
  TRUSTED CUSTOMER KNOWLEDGE GRAPH (bi-temporal)
  +-------------------------------------------------------------------------------------+
  | Entities . Relationships . Claims  | valid time + ingest time | provenance | confidence |
  | Domain intelligence: SKU taxonomy, compatibility rules, BOMs, lifecycles, buying roles  |
  | Sensitivity rules: support / RMA / delivery / refund                                    |
  +------------------------------------------+------------------------------------------+
                                             |
           permission-aware retrieval + deterministic filters + graph traversal
                                             |
                                             v
  FOUR SALES WORKFLOWS (shared Account 360, Evidence Drawer, Compatibility Drawer)
  +----------------+  +-------------------+  +----------------+  +--------------------+
  | PREPARE        |  | PRIORITISE        |  | DISCOVER       |  | ANTICIPATE         |
  | Account Briefs |  | Territory Queries |  | Lead Discovery |  | Next-Need Signals  |
  | proof-first    |  | translucent NL    |  | Expand | New   |  | progression path   |
  +--------+-------+  +---------+---------+  +--------+-------+  +----------+---------+
           |                    |                     |                       |
           +---------- HOME: Today's Priorities | Tasks | Handoffs | Embedded CRM panel ---+
                                             |
                      all outreach, pricing, CRM writes = HUMAN executes
                                             |
                                             v
  HUMAN STEWARDSHIP & FRONTLINE FEEDBACK
  +-------------------------------------------------------------------------------------+
  | Correct-this . Flag wrong match . Accept/Reject . Approve/Edit/Reject proposals       |
  | Merge/Split Review . Do-not-merge . Survivorship . Audit . Privacy . Cost             |
  +------------------------------------------+------------------------------------------+
                                             |
                    corrections, outcomes, rejections, calibration
                                             v
  COMPOUNDING COMMERCIAL MEMORY
  +-------------------------------------------------------------------------------------+
  | RESOLVE -> GROUND -> ACTIVATE -> LEARN -> RESOLVE AGAIN                               |
  | better matching, calibrated confidence, sharper signals, richer history over time     |
  +-------------------------------------------------------------------------------------+
            ^                                                                     |
            +---------------------------------------------------------------------+
                           (loops back into identity resolution and the graph)
```
