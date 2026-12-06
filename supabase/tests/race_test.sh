#!/usr/bin/env bash
# Two hosts' commands on different reports of the same campaign, overlapping in time.
set -e
DB="${CHIPIN_TEST_DB:-chipin_test}"; P="psql -X -q -U ${PGUSER:-postgres} -d $DB"
# Runs after flow_test.sql (needs its campaign and host). Reactivates the campaign.
$P <<'SQL' >/dev/null
update public.campaigns set status='active' where slug='rainbow-centre';
insert into public.receiving_accounts (campaign_id, bank_id, account_name, account_number)
  select id, 'rbc', 'Race Account', '1111 2222 9999' from public.campaigns where slug='rainbow-centre';
update public.campaigns set status='active' where slug='rainbow-centre';
SQL
ACC=$($P -tAc "select id from public.receiving_accounts where account_name='Race Account'")
R1=$($P -tAc "set role anon; select (public.submit_report('rainbow-centre',1000,1000,current_date,'rbc','$ACC','race-key-0001')->>'report_id')")
R2=$($P -tAc "set role anon; select (public.submit_report('rainbow-centre',2000,2000,current_date,'rbc','$ACC','race-key-0002')->>'report_id')")
BEFORE=$($P -tAc "select attested_cents from public.campaigns where slug='rainbow-centre'")
HOST="select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false); set role authenticated;"
$P -c "$HOST begin; select public.host_mark_received('$R1',1000,'amount_date','race-a-00001') is not null; select pg_sleep(2); commit;" >/dev/null &
sleep 0.5
$P -c "$HOST select public.host_mark_received('$R2',2000,'amount_date','race-b-00001') is not null;" >/dev/null
wait
AFTER=$($P -tAc "select attested_cents from public.campaigns where slug='rainbow-centre'")
LEDGER=$($P -tAc "select sum(amount_cents) from public.transfer_matches m join public.campaigns c on c.id=m.campaign_id where c.slug='rainbow-centre' and m.status='active'")
echo "  total before=$BEFORE after=$AFTER ledger=$LEDGER"
if [ "$AFTER" = "$LEDGER" ]; then echo "  ok - concurrent attestations both reach the public total"; else echo "FAIL: public total $AFTER does not match ledger $LEDGER"; exit 1; fi
