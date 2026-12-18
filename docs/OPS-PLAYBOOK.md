# ChipIn pilot operations playbook

Status: pilot-scale draft for owner approval. Principle 7: scale matches published caps.

## People

| Role            | Who                              | Hours                            |
| --------------- | -------------------------------- | -------------------------------- |
| Owner reviewer  | Named owner                      | Review within 48 hours of submit |
| Backup reviewer | Named backup                     | Covers owner absence             |
| Support         | WhatsApp / `hello@chipin242.com` | Same hours as review             |

Fill the names before intake. The product must not promise 24/7 coverage.

## Intake caps (proposed)

- At most 10 live campaigns
- Pause new submissions if the review queue is older than 48 hours
- Pause new submissions if unresolved reports exceed 20
- One first-campaign review for every host; later campaigns still pause on account change

## Review checklist

1. Story is a real cause the host can explain.
2. Host ticked the current attestation.
3. Every receiving account name and number is readable and belongs to the host or organisation.
4. Photos are illustrative of the cause and do not expose a home address or ID.
5. Bank match recorded only after the reviewer compared the account to evidence.

Reject with a reason the host will see. Do not publish from the SQL editor except to recover a stuck review.

## Recusal

A reviewer does not approve their own campaign, a relative's campaign, or a campaign they donated to.

## Incidents

1. Pause the campaign.
2. Hide receiving details by pausing.
3. Email the host and keep the append-only log.
4. Owner decides reinstatement after re-review.

## Support path

Donors use the status link. Hosts use `/host`. Community reports land on `/admin`.
