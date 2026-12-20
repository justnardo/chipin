# ChipIn Branded Email Templates

These templates match ChipIn's transactional email renderer (`supabase/functions/send-emails/render.js`) — Warm Paper (`#FBF7EE`), Ink (`#0C1B1A`), Aquamarine (`#05A39B`), Coin Gold (`#F2B01E`), Bricolage Grotesque headings, and the non-custodial disclosure footer.

## 1. Install in Supabase Auth (Host Sign-In & Security Codes)

Open **Supabase Dashboard → Authentication → Email Templates** and paste each file:

| Supabase Template                                   | File                    | Recommended Subject             |
| --------------------------------------------------- | ----------------------- | ------------------------------- |
| **Magic Link** (primary host 6-digit login code)    | `magic_link.html`       | `Your ChipIn sign-in code`      |
| **Reauthentication** (voiding a confirmed transfer) | `reauthentication.html` | `Your ChipIn security code`     |
| **Confirm signup**                                  | `confirmation.html`     | `Confirm your ChipIn email`     |
| **Change Email Address**                            | `email_change.html`     | `Confirm your new ChipIn email` |

Also verify **Authentication → SMTP Settings → Enable Custom SMTP** is configured with your `hello@chipin242.com` credentials (`mail.privateemail.com`, port `465`, sender `ChipIn <hello@chipin242.com>`) so sign-in codes are not subject to Supabase's built-in rate limits.

## 2. Verify Transactional Emails (`send-emails`)

Transactional notifications (21 event kinds: new gifts, confirmed gifts, clarifications, milestones, campaign live/paused/withdrawn, co-hosts, verification) are rendered by `supabase/functions/send-emails/render.js` and delivered every minute by the `chipin-send-emails` `pg_cron` job.

1. Deploy the latest function after any change to `render.js`:
   ```sh
   npx supabase functions deploy send-emails --no-verify-jwt
   ```
2. Confirm Edge Function secrets `SMTP_USER` and `SMTP_PASS` are set in **Supabase → Edge Functions → Secrets**.
3. Check live delivery health in **Supabase → SQL Editor**:
   ```sql
   select status, count(*), max(last_error) as latest_error
   from private.email_outbox
   group by status;
   ```
