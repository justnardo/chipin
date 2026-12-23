// ChipIn branded email renderer. Plain JS so it runs in Deno (edge function)
// and Node (local previews). Colours and type follow DESIGN.md v1.0.

const C = {
	ink: '#0C1B1A',
	aqua: '#05A39B',
	aquaDeep: '#04756F',
	aquaTint: '#E3F5F3',
	brightAqua: '#14BEB2',
	gold: '#F2B01E',
	goldTint: '#FFF6DF',
	paper: '#FBF7EE',
	line: '#ECE4D3',
	body: '#2E3D3C',
	muted: '#66706F',
	warnTint: '#FDEFE3',
	warnText: '#9A4A0B'
};

const DISPLAY = "'Bricolage Grotesque','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const TEXT = "'Public Sans','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const SITE = 'https://chipin242.com';

const KINDS = {
	report_submitted: { eyebrow: 'New gift reported', tone: 'aqua', amountLabel: 'reported' },
	report_reminder: { eyebrow: 'Still waiting', tone: 'warn', amountLabel: 'reported' },
	clarification_answered: { eyebrow: 'Donor replied', tone: 'aqua' },
	gift_confirmed: {
		eyebrow: 'Thank you',
		tone: 'gold',
		amountLabel: 'confirmed',
		progress: true,
		share: true
	},
	clarification_requested: { eyebrow: 'Quick question', tone: 'aqua' },
	marked_not_found: { eyebrow: 'Gift update', tone: 'warn' },
	campaign_submitted: { eyebrow: 'Needs review', tone: 'aqua' },
	campaign_live: { eyebrow: "You're live", tone: 'gold', progress: true, share: true },
	campaign_rejected: { eyebrow: 'Changes needed', tone: 'warn' },
	campaign_paused: { eyebrow: 'Campaign paused', tone: 'warn' },
	campaign_goal_met: { eyebrow: 'Goal reached', tone: 'gold', progress: true, share: true },
	campaign_expired: { eyebrow: 'Campaign ended', tone: 'aqua', progress: true },
	campaign_closed: { eyebrow: 'Campaign closed', tone: 'aqua', progress: true },
	campaign_withdrawn: { eyebrow: 'Campaign withdrawn', tone: 'warn' },
	cohost_joined: { eyebrow: 'New co-host', tone: 'aqua' },
	milestone: { eyebrow: 'Milestone', tone: 'gold', progress: true, share: true },
	campaign_reported: { eyebrow: 'Report received', tone: 'warn', progress: true },
	verification_submitted: { eyebrow: 'Needs review', tone: 'aqua' },
	verification_flagged: { eyebrow: 'Flagged for you', tone: 'warn' },
	verification_approved: { eyebrow: 'Verified host', tone: 'gold' },
	verification_rejected: { eyebrow: 'Try again', tone: 'warn' },
	follow_confirm: { eyebrow: 'Confirm follow', tone: 'aqua' },
	host_new_campaign: { eyebrow: 'New campaign', tone: 'gold', progress: true, share: true },
	host_daily_digest: {
		eyebrow: 'Daily digest',
		tone: 'warn',
		amountLabel: 'waiting',
		progress: true
	},
	admin_new_signup: { eyebrow: 'New signup', tone: 'aqua' },
	admin_campaign_published: { eyebrow: 'Campaign live', tone: 'gold', progress: true, share: true }
};

const TONES = {
	aqua: { bg: C.aquaTint, fg: C.aquaDeep },
	gold: { bg: C.goldTint, fg: '#8A5B00' },
	warn: { bg: C.warnTint, fg: C.warnText }
};

export const esc = (s) =>
	String(s ?? '').replace(
		/[&<>"']/g,
		(c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
	);

export const money = (cents) =>
	'$' +
	(Number(cents || 0) / 100).toLocaleString('en-US', {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	});

const ALLOWED_HOSTS = new Set(['chipin242.com', 'www.chipin242.com']);

const safeUrl = (u) => {
	if (typeof u !== 'string' || !u) return '';
	try {
		const parsed = new URL(u);
		if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname)) return '';
		return parsed.toString();
	} catch {
		return '';
	}
};

function eyebrow(kind) {
	const k = KINDS[kind] ?? { eyebrow: 'ChipIn update', tone: 'aqua' };
	const t = TONES[k.tone];
	return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px"><tr>
<td style="background:${t.bg};border-radius:999px;padding:6px 12px 6px 10px;font-family:${TEXT};font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:${t.fg};line-height:1">
<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${k.tone === 'warn' ? C.warnText : C.gold};vertical-align:middle;margin-right:7px"></span><span style="vertical-align:middle">${esc(k.eyebrow)}</span></td></tr></table>`;
}

function amountCard(d, label) {
	if (!d.amount_cents) return '';
	const by = [
		d.donor_name && d.donor_name !== 'A donor' ? `from ${d.donor_name}` : '',
		d.transfer_date ? `sent ${d.transfer_date}` : ''
	]
		.filter(Boolean)
		.join(' · ');
	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 22px"><tr>
<td style="background:${C.paper};border:1px solid ${C.line};border-radius:16px;padding:20px 22px">
<div style="font-family:${TEXT};font-size:13px;font-weight:600;color:${C.muted};text-transform:uppercase;letter-spacing:.05em;margin:0 0 6px">Amount ${esc(label)}</div>
<div style="font-family:${DISPLAY};font-size:40px;line-height:1.05;font-weight:800;letter-spacing:-.02em;color:${C.ink}">${esc(money(d.amount_cents))}</div>
${by ? `<div style="font-family:${TEXT};font-size:14px;color:${C.body};margin-top:8px">${esc(by)}</div>` : ''}
</td></tr></table>`;
}

// The Progress Coin-Bar: the fill's leading edge is the gold coin.
function progressBar(d) {
	const goal = Number(d.goal_cents || 0);
	if (!goal) return '';
	const raised = Math.max(0, Number(d.raised_cents || 0));
	const pct = Math.min(100, Math.round((raised / goal) * 100));
	const fill = Math.max(3, Math.min(pct, 94));
	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 24px"><tr><td>
${d.campaign_title ? `<div style="font-family:${DISPLAY};font-size:17px;font-weight:800;color:${C.ink};margin:0 0 12px;letter-spacing:-.01em">${esc(d.campaign_title)}</div>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="${fill}%" style="background:${C.aqua};height:12px;border-radius:999px 0 0 999px;font-size:0;line-height:0">&nbsp;</td>
<td width="22" style="width:22px;height:22px;padding:0;font-size:0;line-height:0;background:${C.aquaTint}"><div style="width:16px;height:16px;border-radius:50%;background:${C.gold};border:3px solid #ffffff;margin-left:-3px"></div></td>
<td style="background:${C.aquaTint};height:12px;border-radius:0 999px 999px 0;font-size:0;line-height:0">&nbsp;</td>
</tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:10px"><tr>
<td style="font-family:${TEXT};font-size:14px;color:${C.ink}"><strong style="font-family:${DISPLAY};font-weight:800">${esc(money(raised))}</strong> <span style="color:${C.muted}">marked received by the host</span></td>
<td align="right" style="font-family:${TEXT};font-size:14px;color:${C.muted};white-space:nowrap">${pct}% of ${esc(money(goal))}</td>
</tr></table>
</td></tr></table>`;
}

function quoteBlock(d) {
	if (!d.quote) return '';
	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:2px 0 22px"><tr>
<td style="background:${C.goldTint};border-left:4px solid ${C.gold};border-radius:0 12px 12px 0;padding:16px 18px">
<div style="font-family:${TEXT};font-size:16px;line-height:1.55;color:${C.ink}">&ldquo;${esc(d.quote)}&rdquo;</div>
${d.quote_by ? `<div style="font-family:${TEXT};font-size:13px;font-weight:600;color:${C.muted};margin-top:8px">&mdash; ${esc(d.quote_by)}</div>` : ''}
</td></tr></table>`;
}

function paragraphs(text) {
	return String(text || '')
		.split(/\n{2,}/)
		.filter((p) => p.trim())
		.map(
			(p) =>
				`<p style="margin:0 0 16px;font-family:${TEXT};font-size:16px;line-height:1.6;color:${C.body}">${esc(p).replace(/\n/g, '<br>')}</p>`
		)
		.join('');
}

function buttons(m, k) {
	const url = safeUrl(m.cta_url);
	const share = k.share ? safeUrl(m.data?.campaign_url) : '';
	if (!url && !share) return '';
	const wa = share
		? 'https://wa.me/?text=' +
			encodeURIComponent(`Help "${m.data.campaign_title ?? 'this campaign'}" on ChipIn: ${share}`)
		: '';
	const fb = share
		? 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(share)
		: '';
	return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 6px"><tr>
${url && m.cta_label ? `<td style="border-radius:14px;background:${C.ink}" class="btn-primary-td"><a href="${esc(url)}" class="btn-primary" style="display:inline-block;padding:15px 26px;font-family:${TEXT};font-size:16px;font-weight:700;color:${C.paper};text-decoration:none;border-radius:14px">${esc(m.cta_label)} &rarr;</a></td>` : ''}
</tr></table>
${
	share
		? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:14px 0 0"><tr>
<td style="font-family:${TEXT};font-size:14px;color:${C.muted};padding-right:10px">Share it:</td>
<td style="padding-right:8px"><a href="${esc(wa)}" class="btn-share" style="display:inline-block;padding:9px 14px;border:1.5px solid ${C.aqua};border-radius:999px;font-family:${TEXT};font-size:14px;font-weight:700;color:${C.aquaDeep};text-decoration:none">WhatsApp</a></td>
<td><a href="${esc(fb)}" class="btn-share" style="display:inline-block;padding:9px 14px;border:1.5px solid ${C.aqua};border-radius:999px;font-family:${TEXT};font-size:14px;font-weight:700;color:${C.aquaDeep};text-decoration:none">Facebook</a></td>
</tr></table>`
		: ''
}`;
}

export function renderHtml(m, logoSrc = 'cid:chipin-logo') {
	const d = m.data ?? {};
	const k = KINDS[m.kind] ?? {};
	const preheader = String(m.text_body || '')
		.replace(/\s+/g, ' ')
		.slice(0, 110);
	return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(m.subject)}</title>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,800&family=Public+Sans:wght@400;600;700&display=swap" rel="stylesheet">
<style>
  body{margin:0;padding:0;background:${C.paper}}
  a.btn-primary:hover{background:${C.aqua} !important;color:${C.ink} !important}
  td.btn-primary-td:hover{background:${C.aqua} !important}
  a.btn-share:hover{background:${C.aqua} !important;color:#ffffff !important}
  a.foot:hover{color:${C.aquaDeep} !important}
  @media (max-width:600px){
    .card{padding:26px 20px !important;border-radius:18px !important}
    .h1{font-size:25px !important}
    .wrap{padding:20px 12px 28px !important}
  }
</style>
</head>
<body style="margin:0;padding:0;background:${C.paper}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.paper}">${esc(preheader)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.paper}">
<tr><td align="center" class="wrap" style="padding:32px 16px 40px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:580px">
<tr><td style="padding:0 6px 20px"><a href="${SITE}" style="text-decoration:none"><img src="${logoSrc}" width="136" height="40" alt="ChipIn" style="display:block;border:0;width:136px;height:auto;outline:none"></a></td></tr>
<tr><td class="card" style="background:#ffffff;border:1px solid ${C.line};border-radius:22px;padding:34px 34px 30px">
${eyebrow(m.kind)}
<h1 class="h1" style="margin:0 0 18px;font-family:${DISPLAY};font-size:28px;line-height:1.18;font-weight:800;letter-spacing:-.02em;color:${C.ink}">${esc(d.headline || m.subject)}</h1>
${amountCard(d, k.amountLabel ?? 'reported')}
${paragraphs(m.text_body)}
${quoteBlock(d)}
${k.progress ? progressBar(d) : ''}
${buttons(m, k)}
</td></tr>
<tr><td style="padding:22px 8px 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="18" valign="top" style="padding-top:3px"><div style="width:10px;height:10px;border-radius:50%;background:${C.gold}"></div></td>
<td style="font-family:${TEXT};font-size:13px;line-height:1.55;color:${C.muted}">
<strong style="color:${C.ink}">ChipIn never holds donations.</strong> Money goes straight from donors to hosts, and hosts confirm what they receive. Verification confirms who a host is, not how funds are used.<br><br>
<a href="${SITE}" class="foot" style="color:${C.muted};text-decoration:underline">chipin242.com</a> &middot; Made in The Bahamas${
		safeUrl(d.unsubscribe_url)
			? `<br><br>You get these because you follow ${esc(d.host_name || 'this host')} on ChipIn. <a href="${esc(safeUrl(d.unsubscribe_url))}" class="foot" style="color:${C.muted};text-decoration:underline">Stop these emails</a>`
			: ''
	}
</td></tr></table>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

export function renderText(m) {
	const d = m.data ?? {};
	const lines = [m.subject, ''];
	if (d.amount_cents) lines.push(`Amount: ${money(d.amount_cents)}`, '');
	lines.push(m.text_body);
	if (d.quote) lines.push('', `"${d.quote}"${d.quote_by ? ` (${d.quote_by})` : ''}`);
	if (d.goal_cents)
		lines.push(
			'',
			`Progress: ${money(d.raised_cents)} of ${money(d.goal_cents)} marked received by the host`
		);
	if (m.cta_url && m.cta_label) lines.push('', `${m.cta_label}: ${m.cta_url}`);
	lines.push(
		'',
		'--',
		'ChipIn never holds donations. Money goes straight from donors to hosts.',
		'chipin242.com'
	);
	if (safeUrl(d.unsubscribe_url))
		lines.push('', `Stop these emails: ${safeUrl(d.unsubscribe_url)}`);
	return lines.join('\n');
}
