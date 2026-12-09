# ChipIn backend (Supabase)

Status: database, security rules and screenshot pipeline written and tested against Postgres 16
(December 6, 2026). The app is wired to it behind two build-time variables (see "App wiring"
below). Not yet applied to a live Supabase project.

## Decisions recorded for this build

| Date       | Decision                                                                                                                                                     | Owner |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----- |
| 2026-12-06 | Donors upload their payment screenshot so the host can see it during review (reverses the earlier "client-side only, never uploaded" design).                | Nardo |
| 2026-12-06 | The host sees **checks with ✓ / ⚠ flags**, never a "verified" badge. Nothing counts toward the total until the host confirms against their own bank account. | Nardo |
| 2026-12-06 | Screenshots are deleted **30 days after the host's first decision** on the report. The report record stays.                                                  | Nardo |
| 2026-12-06 | Hosts sign in with an **email one-time code**. Donors have no account; they get a private status link.                                                       | Nardo |
| 2026-12-06 | ChipIn gets its **own Supabase project**, separate from LightWatch and client work.                                                                          | Nardo |

## The transfer flow

```
Donor                                   ChipIn                                    Host
-----                                   ------                                    ----
Opens "Chip in" on a live campaign ──▶  reveal_receiving_accounts(slug)
                                        (bank details only inside the flow,
                                         never on the public page or previews)
Copies details, sends from own bank app
Uploads screenshot; phone reads it  ──▶ submit_report(...) ──▶ report + status link
  and pre-fills amount/date/ref/acct      + one upload slot (30 min)
Browser uploads the image into slot ──▶ storage: transfer-proofs/<campaign>/<report>/<id>
Browser calls finalize-proof         ──▶ checks it is a real JPEG/PNG/WebP ≤ 8 MB,
                                         hashes it, strips GPS/device metadata
                                                                          ──▶ host_list_reports(campaign)
                                                                              sees screenshot + checks
                                         ◀── host_request_clarification   ◀── "Which amount is right?"
Answers from status link             ──▶ donor_reply_clarification
                                                                          ◀── checks own bank statement
                                         ◀── host_mark_received(amount)   ◀── "Found $95"
Status link shows what the host found    public total += $95
                                         30 days later: purge-proofs deletes the screenshot
```

## Screenshot checks the host sees

Each check is `pass`, `warn` or `unknown`. There is deliberately no overall verdict.

| Check                | ✓ when                                                                   | ⚠ when                                                                    |
| -------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| Payment screenshot   | Uploaded and processed                                                   | Scanned but never uploaded, or still processing                           |
| Amount               | Amount read from the screenshot equals what the donor reported           | They differ                                                               |
| Sent to your account | Last 4 digits on the screenshot match the account the donor picked       | They match a different account of yours, or none of yours                 |
| Date                 | Screenshot date matches and falls between campaign launch and the report | Before launch, after the report, or screenshot date differs               |
| Reference number     | Not on any other report from the same bank                               | Same reference already used: likely duplicate                             |
| Screenshot reused    | Image never attached to another report                                   | Exact same image already used on another report                           |
| Donor edits          | Donor kept what the screenshot reader filled in                          | Donor changed amount / date / reference / bank / account after reading it |

**Known limit:** the screenshot is read on the donor's phone, so a determined fraudster could
send a doctored image and matching doctored reading. Two things cover this. First, the host
review screen should read the stored screenshot again **in the host's own browser** and compare
(frontend task below). Second, the host only marks money received when it is in their own
account. The checks make the host faster, but the host's bank statement is what confirms a
transfer.

## What is in `supabase/`

| Path                                  | What it does                                                                                            |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `migrations/…01_core_schema.sql`      | Tables, enums, append-only triggers, attested-total trigger                                             |
| `migrations/…02_functions.sql`        | Every donor, host and admin action; screenshot checks; business-day timers; screenshot lifecycle        |
| `migrations/…03_security.sql`         | Row-level security, minimal grants per role, private `transfer-proofs` bucket and its upload/read rules |
| `functions/finalize-proof`            | Edge Function: validates, hashes and strips metadata from each uploaded screenshot                      |
| `functions/purge-proofs`              | Edge Function: daily deletion of screenshots past 30 days                                               |
| `functions/_shared/strip_metadata.ts` | Pure byte-level metadata stripping for JPEG / PNG / WebP (unit tested with real EXIF/GPS images)        |
| `tests/flow_test.sql`, `tests/run.sh` | 76-check end-to-end test (incl. a concurrency test), attacks between hosts and anonymous users          |

### Tables

`hosts`, `admins`, `bank_channels`, `public_holidays`, `campaigns`, `campaign_events`,
`receiving_accounts`, `transfer_reports`, `report_events`, `transfer_matches`, `report_proofs`,
`campaign_updates`, `support_messages`.

### Security model in one paragraph

Client roles start with zero access. Anonymous visitors can read public campaigns, updates and
support notes, post a support note, and call the donor functions. Hosts can manage only their own
campaigns and accounts and call host functions, which re-check ownership. Reports, events, ledger
rows and screenshot records have **no** direct table access for anyone; every change goes through
a function that checks the transition, writes an event and only then updates the status. Events
and ledger rows can't be edited or deleted, even by the database owner. A donor can upload exactly
one file, into the one path they were given, within 30 minutes. Only that campaign's host or an
admin can view it. Changing a receiving account pauses a live campaign until it is reviewed again.
Status-link tokens are stored only as SHA-256 hashes.

## Live project

Created 2026-12-06: **`chipin`** (`zjwzkqrrzobrvhgjbgww`), First Glance Bahamas organization,
East US. Migrations were applied through the Supabase connector, so the project's migration
history names differ from the files here (the functions file went in as three parts):

| Repo file                            | Applied as                                                                         |
| ------------------------------------ | ---------------------------------------------------------------------------------- |
| `20261206000001_core_schema.sql`     | `20261206200657_core_schema`                                                       |
| `20261206000002_functions.sql`       | `…200747_functions_part1…`, `…200829_functions_part2…`, `…200930_functions_part3…` |
| `20261206000003_security.sql`        | `20261206201003_security_rls_storage`                                              |
| `20261206000004_pin_search_path.sql` | `20261206201037_pin_search_path`                                                   |

Later the same day the notification and safety layers went in the same way:

| Repo file                                                    | Applied as                                                                  |
| ------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `20261206000006_notifications_and_email_outbox.sql`          | `20261206214701_notifications_and_email_outbox`                             |
| `20261206000007_email_outbox_structured_data.sql`            | `20261206215632_email_outbox_structured_data`                               |
| `20261206000008_safety_attestation_reports_verification.sql` | `20261206221627_safety_attestation_reports_verification`                    |
| `20261206000009_attestation_statement_definer.sql`           | first half of `20261206221644_attestation_statement_definer_and_purge_cron` |
| `20261206000010_campaign_review_notices_owners_only.sql`     | `20261206221720_campaign_review_notices_owners_only`                        |

The two job schedules applied on the live project (`20261206214736_schedule_send_emails` and the
second half of `…221644`) name the project's own URL, so in the repo they live in setup step 4
below, like the screenshot cleanup job.

Before using `supabase db push` against this project, run `npx supabase db pull` (or
`supabase migration repair`) so the CLI does not try to apply these files a second time.

Security advisor after setup: the remaining notices are intentional. "RLS enabled, no policy" on
reports, events, ledger and proofs means no direct table access at all; the "security definer
callable" warnings are the app's API functions, each of which checks its caller.

## Applying it to the new Supabase project

1. **Create the project** in the Supabase dashboard: name `chipin`, region **East US (North
   Virginia)**, which is the closest to Nassau. Save the database password in your password manager.
2. **Link and push** from the repo root:
   ```sh
   npx supabase init            # only if supabase/config.toml does not exist yet; keeps migrations/
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   ```
3. **Deploy the functions** (both handle their own authorisation, so JWT checks are off):
   ```sh
   npx supabase functions deploy finalize-proof --no-verify-jwt
   npx supabase functions deploy purge-proofs --no-verify-jwt
   ```
   `finalize-proof` accepts browser calls from chipin242.com, localhost and this project's
   Vercel previews by default. Set `ALLOWED_ORIGINS` (comma-separated) only to change that.
4. **Daily screenshot cleanup.** Run once in the SQL editor. The secret is generated inside the
   database and never displayed or copied anywhere:

   ```sql
   create extension if not exists pg_cron;
   create extension if not exists pg_net;
   select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'chipin_cron_secret');
   select cron.schedule('chipin-purge-proofs', '17 8 * * *', $job$
     select net.http_post(
       url := 'https://<project-ref>.supabase.co/functions/v1/purge-proofs',
       headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
         'Bearer ' || (select decrypted_secret from vault.decrypted_secrets
                       where name = 'chipin_cron_secret')),
       body := '{}'::jsonb);
   $job$);
   -- Email sender, every minute; ID photo cleanup, every 5 minutes.
   select cron.schedule('chipin-send-emails', '* * * * *', $job$
     select net.http_post(
       url := 'https://<project-ref>.supabase.co/functions/v1/send-emails',
       headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
         'Bearer ' || (select decrypted_secret from vault.decrypted_secrets
                       where name = 'chipin_cron_secret')),
       body := '{}'::jsonb);
   $job$);
   select cron.schedule('chipin-purge-verifications', '*/5 * * * *', $job$
     select net.http_post(
       url := 'https://<project-ref>.supabase.co/functions/v1/purge-verifications',
       headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
         'Bearer ' || (select decrypted_secret from vault.decrypted_secrets
                       where name = 'chipin_cron_secret')),
       body := '{}'::jsonb);
   $job$);
   ```

   (08:17 UTC is 03:17 in Nassau.) Deploy the `send-emails` and `purge-verifications` functions
   with `verify_jwt` off, and set the Edge Function secrets `SMTP_USER` and `SMTP_PASS`.

   The job that ends campaigns past their end date (`chipin-expire-campaigns`, every 15 minutes)
   needs no URL or secret, so migration `…12_end_dates_and_recent_gifts.sql` schedules it itself
   wherever `pg_cron` is installed.

5. **Email codes.** Auth → Providers → Email: enabled, "Confirm email" on. Auth → Email Templates
   → Magic Link: put `{{ .Token }}` in the body so hosts get a 6-digit code rather than a link.
   Set up custom SMTP (e.g. Resend) before the pilot, because Supabase's built-in sender is heavily
   rate limited.
6. **Make yourself admin.** After signing in once, in the SQL editor:
   `insert into public.admins (user_id) select id from auth.users where email = '<your email>';`
   That makes you an owner. A review agent's account gets `role = 'agent'`: it can approve or flag
   ID checks, never decline them, and has no other admin powers.
7. **Public holidays.** Fill `public.public_holidays` for 2027 so reminder timers skip them.

## Running the tests

```sh
# SQL: needs a local Postgres 16 (any socket/port). Runs flow_test.sql, safety_test.sql, race_test.sh
PGHOST=/tmp PGPORT=54329 supabase/tests/run.sh

# Metadata stripping (part of the normal suite)
npm test
```

## Still open before real money flows

**App wiring (done on `app-supabase-wiring`)**

The app switches to the live backend when `PUBLIC_SUPABASE_URL` and
`PUBLIC_SUPABASE_PUBLISHABLE_KEY` are set at build time (see `.env.example`). Without them it stays
the localStorage demo. Pages call `src/lib/data`, which picks the right side.

- Wired: campaign page (server total), chip-in flow (gated account reveal, report and screenshot
  upload), donor status page (reply, revoke, add a screenshot later), host dashboard (email-code
  sign-in, screenshot and checks panel, all record/void/correct/clarify/not-found actions).
- The screenshot reader now also reads the receiving account's last 4 digits.

**Still to wire**

- Start-a-campaign page and campaign cards on home/discover (still demo-only). Until then, create
  live campaigns in the SQL editor and approve with `admin_set_campaign_status`.
- Move from `adapter-static` to `adapter-vercel` so the reveal and report routes can send
  `Cache-Control: private, no-store` and rate-limit per IP. The database can't see IPs.
- Host review screen re-reads the stored screenshot in the host's browser and compares (see
  known limit above).
- A reason box for "Not found" (a default reason is sent for now).

**Gates that still stand (from the README)**

- Receiving-account disclosure (Option B) needs your sign-off in `THREAT-MODEL.md` before real
  account numbers go in.
- Bank/channel evidence matrix: still untested. ChipIn reference codes stay off until it lands.
  The screenshot flow doesn't depend on them.
- Step-up sign-in before a host can withdraw an attested amount (marked TODO in
  `host_void_match`).
- Reminder emails at `next_action_at` (timers are stored but nothing sends yet).
- Malware scanning of uploads. Only real image bytes are accepted and metadata is stripped, but
  pixel data is not re-encoded.
- Legal review of the 30-day retention and the status-link lifetime (180 days, proposed).

## Safety layer

- **Host attestation.** `host_submit_campaign` refuses a campaign unless the host ticked the
  confirmation (`host_attest_campaign`) after its latest edit. The exact wording ticked is stored in
  the append-only `campaign_attestations`. The wording is served by `attestation_statement()`.
- **Community reports.** `report_campaign` is open to anyone. One open report per person per
  campaign, five a day per person (people are told apart by account, or by a salted hash of IP and
  user agent; raw IPs are never stored). Three different people within seven days pause an active
  campaign automatically. Owners resolve reports with `admin_resolve_campaign_reports`.
- **Host ID verification.** The host uploads an ID photo and a selfie into the private
  `host-verifications` bucket through a 30-minute slot only they can write to. Only reviewers can
  read the photos, and only while the check is undecided. `review_verification`: an owner approves
  or rejects; a review agent (`admins.role = 'agent'`) can approve or flag, never reject, and does
  not get owner powers (`is_admin()` is owner-only; `is_reviewer()` covers both). Photos are deleted
  by `purge-verifications` within about five minutes of a decision. Approval sets
  `hosts.verified_at` and `campaigns.host_verified`, which lists the host's campaigns first.
- **Safety log.** Approvals, takedowns, auto-pauses, report decisions and verification decisions are
  written to the append-only `admin_actions`, readable by owners only.

## Email

`send-emails` sends everything in `private.email_outbox` from `hello@chipin242.com` through Namecheap
Private Email (port 465; Supabase blocks 25 and 587), using the branded templates in
`supabase/functions/send-emails/render.js`. Set the Edge Function secrets `SMTP_USER` and
`SMTP_PASS`; until then the function answers 503 and leaves the queue untouched.
