/**
 * Terms of Use and Privacy Policy, as data.
 *
 * Written in plain language to match what the platform actually does: every
 * retention period and data flow below is taken from the code (migrations,
 * Edge Functions, the analytics in +layout). If the code changes how long
 * something is kept or who sees it, change it here in the same pull request.
 *
 * DRAFT FOR LEGAL REVIEW. This is not legal advice; a Bahamian lawyer should
 * review both documents before they are relied on.
 */
import { CONTACT_EMAIL } from '#lib/contact.ts';

export const LEGAL_UPDATED = '21 December 2026';

/** A paragraph, or a list when it is an array. `**bold**` marks a lead-in. */
export type LegalBlock = string | string[];
export type LegalSection = { id: string; title: string; blocks: LegalBlock[] };
export type LegalDoc = {
	eyebrow: string;
	title: string;
	lede: string;
	summaryTitle: string;
	summary: string[];
	sections: LegalSection[];
};

export const TERMS: LegalDoc = {
	eyebrow: 'Terms of Use',
	title: 'The rules for using ChipIn',
	lede: 'ChipIn helps Bahamians raise money for each other by bank transfer. These terms explain how it works, what hosts promise, and what ChipIn is and is not responsible for. Please read them before you start or give to a fundraiser.',
	summaryTitle: 'The short version',
	summary: [
		'ChipIn never holds, receives or moves your money. Gifts go straight from the donor’s bank to the host’s bank.',
		'Hosts must tell the truth, use the money as they said, and only mark a gift received when it has really arrived.',
		'A Verified badge means ChipIn checked who the host is. It does not guarantee how the money is spent.',
		'ChipIn is free to use, with 0% platform fees. Your bank may charge its own fees.',
		'We can pause or remove any fundraiser that breaks these rules, and anyone can report one.'
	],
	sections: [
		{
			id: 'about',
			title: '1. What ChipIn is',
			blocks: [
				'ChipIn (“ChipIn”, “we”, “us”) is a website at chipin242.com where people in The Bahamas can create fundraisers (“campaigns”), share them, and keep an honest public record of the gifts they receive.',
				'**ChipIn is not a bank, a payment processor, a money transmitter or a charity.** We do not collect, hold, receive, transfer or pay out donations. Donors send money themselves, through their own bank or payment service, directly to the account the host has listed. ChipIn is not a party to that transfer.',
				'By using ChipIn you agree to these Terms of Use and to our Privacy Policy. If you do not agree, please do not use the site.'
			]
		},
		{
			id: 'who',
			title: '2. Who can use ChipIn',
			blocks: [
				[
					'You must be **18 or older** to start, host or co-host a fundraiser, or to create a team page.',
					'Anyone may give, but if you are under 18 please give only with a parent or guardian’s permission.',
					'Organisations such as churches, schools and community groups must be represented by someone who has authority to act for them.',
					'You may not use ChipIn if we have previously removed you from it.'
				]
			]
		},
		{
			id: 'giving',
			title: '3. How giving works',
			blocks: [
				'Each fundraiser shows the bank details the host has provided. To give, you send money from your own bank or payment service to that account, then tell ChipIn what you sent so the host can find it. You can add a screenshot of your transfer if you choose.',
				[
					'**The money is between you and the host.** ChipIn never touches it, so we cannot reverse, refund or recover a transfer. Any refund is a matter between you and the host, or you and your bank.',
					'**Check before you send.** Make sure you are sending to the account shown on the fundraiser page, and be wary of anyone who asks you to pay a different account.',
					'**Fees.** ChipIn charges no fee. Your bank or payment service may charge its own transfer or currency fees.',
					'**Tax.** ChipIn does not issue tax receipts. Unless a host tells you otherwise and is entitled to, assume your gift is not tax-deductible.',
					'**Totals.** A fundraiser’s total shows the gifts the host has confirmed as received. ChipIn does not check bank statements, so totals rely on the host’s honesty.'
				]
			]
		},
		{
			id: 'hosts',
			title: '4. What hosts promise',
			blocks: [
				'If you start, host or co-host a fundraiser, you promise that:',
				[
					'The cause is real, and everything you say about it, including photos, amounts and dates, is true and not misleading.',
					'The money will be used for the purpose you describe, and you will tell supporters through an update if plans change.',
					'If you are raising for someone else, you have their permission, or their parent or guardian’s permission if they are under 18.',
					'The bank details you list belong to you, the person you are raising for, or the organisation you represent, and they are correct.',
					'You will only mark a gift as received when it has actually arrived in the account, and you will not inflate your total.',
					'You will follow the laws of The Bahamas that apply to you, including any rules on fundraising, tax and reporting income.'
				],
				'When you create a fundraiser you confirm these promises with the statement shown at that step. We keep a record of that confirmation.',
				'Co-hosts share the same responsibilities as the host for anything they do on the fundraiser. Team page owners must only raise for the fundraiser their page belongs to.'
			]
		},
		{
			id: 'verification',
			title: '5. Verification and what it means',
			blocks: [
				'Hosts and organisations can ask to be verified. This involves sending a photo of a government ID and a selfie, and, for organisations, details of the organisation. A ChipIn reviewer checks them and may compare the name on the bank account with the verified name.',
				'**A Verified badge means we checked who the host is. It does not mean ChipIn endorses the fundraiser, guarantees the cause, or knows how the money will be spent.** Please use your own judgement before giving.',
				'We may refuse or remove verification at any time, for example if information turns out to be false.'
			]
		},
		{
			id: 'not-allowed',
			title: '6. What is not allowed',
			blocks: [
				'You may not use ChipIn to:',
				[
					'Raise money for anything illegal, or for a cause that is fake, exaggerated or misrepresented.',
					'Pretend to be someone else, or raise for someone without their permission.',
					'Run lotteries, raffles or games of chance unless the law allows it and you hold any licence required.',
					'Raise money for weapons, drugs, violence, hate, harassment, or anything that puts people at risk.',
					'Post someone else’s private information, or photos of other people without the right to use them.',
					'Send spam, mislead people about where their money is going, or ask donors to pay an account not shown on the fundraiser.',
					'Interfere with the site, try to get into other people’s accounts, or copy the site’s data in bulk.'
				]
			]
		},
		{
			id: 'reports',
			title: '7. Reports, reviews and removal',
			blocks: [
				'Every fundraiser is reviewed before it is listed. Anyone can report a fundraiser from its page. We keep a record of approvals, reports and decisions.',
				'We may pause, hide or remove a fundraiser, remove verification, or suspend an account at any time if we believe these terms have been broken or someone could be harmed. Where possible we will tell the host why. A fundraiser may be paused while a report is reviewed.',
				'We may share information with the police or other authorities when the law requires it, or when we believe it is needed to prevent fraud or protect someone’s safety.'
			]
		},
		{
			id: 'content',
			title: '8. Your content',
			blocks: [
				'You keep ownership of the words and photos you post. You give ChipIn permission to show, store and share them on the site and in share images, emails and posts that promote your fundraiser or ChipIn, for as long as they are on ChipIn.',
				'You are responsible for what you post. Only post photos you have the right to use, and only post photos of children with their parent or guardian’s permission.'
			]
		},
		{
			id: 'fees',
			title: '9. Fees',
			blocks: [
				'ChipIn is currently free to use and takes no platform fee from donations. If that ever changes we will say so clearly on the site before any fee applies, and it will not apply to fundraisers already running without notice.'
			]
		},
		{
			id: 'emails',
			title: '10. Emails from ChipIn',
			blocks: [
				'We send emails that are needed to run the service, such as sign-in codes, gift notices and review results. If you follow a host, we email you when they start a new fundraiser, and every one of those emails has a link to stop them.'
			]
		},
		{
			id: 'disclaimers',
			title: '11. Disclaimers',
			blocks: [
				'ChipIn is provided “as is”. We work hard to keep it accurate, safe and available, but we cannot promise it will always be error-free or online.',
				'We do not control hosts or donors, and we are not responsible for what they say or do, whether a cause is genuine, how money is used, or whether a transfer arrives. Banks, payment services and internet providers are outside our control too.'
			]
		},
		{
			id: 'liability',
			title: '12. Limits on our responsibility',
			blocks: [
				'As far as the law allows, ChipIn is not liable for any indirect or consequential loss, or for any loss caused by a host, a donor, a bank or anyone else using the site. Because ChipIn is free and never holds your money, our total responsibility to you for any claim is limited to BSD $100.',
				'Nothing in these terms limits any right you have that cannot be limited under the laws of The Bahamas.',
				'If you are a host, you agree to cover ChipIn’s reasonable costs if a claim is brought against us because of your fundraiser or because you broke these terms.'
			]
		},
		{
			id: 'ending',
			title: '13. Closing your account',
			blocks: [
				`You can stop using ChipIn at any time, and you can close a fundraiser from your dashboard. To delete your account, email ${CONTACT_EMAIL}. We may keep some records after that, as explained in our Privacy Policy.`
			]
		},
		{
			id: 'changes',
			title: '14. Changes and the law that applies',
			blocks: [
				'We may update these terms. When we do, we will change the date at the top of this page, and for important changes we will tell hosts by email or on the site. Using ChipIn after a change means you accept the new terms.',
				'These terms are governed by the laws of the Commonwealth of The Bahamas, and the courts of The Bahamas will deal with any dispute.'
			]
		},
		{
			id: 'contact',
			title: '15. Contact us',
			blocks: [`Questions about these terms? Email ${CONTACT_EMAIL} or use the contact page.`]
		}
	]
};

export const PRIVACY: LegalDoc = {
	eyebrow: 'Privacy Policy',
	title: 'How ChipIn looks after your information',
	lede: 'We collect as little as we can, keep it only as long as we need it, and never sell it. This policy explains what we collect, why, who can see it, and how long we keep it.',
	summaryTitle: 'The short version',
	summary: [
		'We never sell your information, and there are no advertising or tracking cookies on ChipIn.',
		'ID and selfie photos are deleted automatically as soon as a reviewer makes a decision.',
		'Transfer screenshots are read on your own phone. If you choose to upload one, it is deleted 30 days after the host decides.',
		'Donors do not need an account, and their name is only shown publicly if they choose.',
		'You can ask to see, correct or delete your information at any time.'
	],
	sections: [
		{
			id: 'who',
			title: '1. Who we are',
			blocks: [
				`ChipIn runs chipin242.com and is responsible for the personal information described here. We follow the Data Protection (Privacy of Personal Information) Act, 2003 of The Bahamas. You can reach us at ${CONTACT_EMAIL}.`
			]
		},
		{
			id: 'collect',
			title: '2. What we collect',
			blocks: [
				'**If you visit the site:** anonymous page-view counts (see section 7). We do not ask who you are.',
				'**If you give:** the amount, the date and the bank you sent from, any reference or note you add, and, only if you choose, your name, a way to contact you, and a screenshot of your transfer. You get a private status link so you can follow your gift without an account.',
				'**If you host, co-host or create a team page:** your email address (to sign in with a code), your display name, and anything you add to your profile, such as a photo, bio, causes you care about and social links. For each fundraiser: the story, photos, goal, updates, and the bank details you want donors to send to.',
				'**If you ask to be verified:** the type of ID, a photo of the ID, a selfie, and, for organisations, the organisation’s details. Reviewers may also note whether the bank account name matches.',
				'**If you follow a host:** your email address and whether you confirmed it.',
				'**If you report a fundraiser or contact us:** what you tell us and, if you give it, how to reach you.',
				'**To protect bank details from misuse:** when someone shows a fundraiser’s bank details, we keep a one-way scrambled code made from their internet address, so we can limit repeated requests. It cannot be turned back into the address and is deleted within a day.'
			]
		},
		{
			id: 'use',
			title: '3. How we use it',
			blocks: [
				[
					'To run fundraisers, show confirmed totals and let hosts find and confirm gifts.',
					'To sign you in, and to send the emails the service needs, such as sign-in codes, gift notices, review results and, if you follow a host, new-fundraiser alerts.',
					'To review fundraisers, verify hosts and organisations, and investigate reports, so people are protected from fraud.',
					'To keep the site secure and working, and to understand in general terms how it is used.',
					'To meet legal obligations, or when the law allows or requires us to share information.'
				],
				'We do not sell your information, use it for advertising, or share it with anyone for their own marketing.'
			]
		},
		{
			id: 'public',
			title: '4. What is public',
			blocks: [
				[
					'**Fundraiser pages:** title, story, photos, island or location, goal, confirmed total, updates, and the host’s display name and photo.',
					'**Host profiles:** display name, photo, bio, causes, social links, badges, their public fundraisers and activity, and how many people follow them.',
					'**Recent gifts:** an amount, with the donor’s name only if the donor chose to show it.',
					'**Bank details:** the account a host lists is shown to people who choose to give, so they can send money.'
				],
				'Everything else, including donor contact details, screenshots, notes to the host, ID photos and follower emails, is private.'
			]
		},
		{
			id: 'share',
			title: '5. Who can see private information',
			blocks: [
				[
					'**The host and co-hosts** of a fundraiser see the gift reports for it, including any note, contact details and screenshot the donor provided.',
					'**ChipIn reviewers** see verification photos, reports and the information needed to review fundraisers. Access is limited to the people who do that work.',
					'**Service providers** who run parts of ChipIn for us, only to provide their service: Supabase (database, sign-in and file storage), Vercel (website hosting and anonymous visit counts) and Namecheap Private Email (sending email).',
					'**Authorities,** when the law requires it, or when we believe it is needed to prevent fraud or protect someone’s safety.'
				]
			]
		},
		{
			id: 'where',
			title: '6. Where your information is stored',
			blocks: [
				'Our service providers store information on secure servers in the United States. By using ChipIn you understand that your information will be stored and processed outside The Bahamas. We choose providers that protect data with encryption and strict access controls.'
			]
		},
		{
			id: 'cookies',
			title: '7. Cookies and tracking',
			blocks: [
				[
					'There are **no advertising or tracking cookies** on ChipIn.',
					'If you sign in, your browser stores a sign-in session so you stay signed in. Signing out removes it.',
					'We use Vercel Web Analytics to count page visits. It does not use cookies and does not identify you.',
					'Hosts see simple counts of views and shares for their fundraisers. These are totals only, with no information about who viewed.',
					'If you read a transfer screenshot with ChipIn, the reading happens on your own device. The image only leaves your device if you choose to upload it.',
					'Our fonts and images are served from ChipIn itself, so your browser does not contact other companies to show them.'
				]
			]
		},
		{
			id: 'keep',
			title: '8. How long we keep it',
			blocks: [
				[
					'**ID and selfie photos:** deleted automatically as soon as a reviewer approves or declines, or when a verification request is abandoned. We keep the decision, not the photos.',
					'**Transfer screenshots:** deleted 30 days after the host makes a decision on the gift. Uploads that were never completed are deleted within a day.',
					'**Donor status links:** stop working after 180 days, or sooner if you revoke yours.',
					'**Follow confirmations and co-host invites:** expire after 7 days if not used.',
					'**The scrambled code used to protect bank details:** deleted within a day.',
					'**Fundraisers, gift records and decisions:** kept while the fundraiser exists and for as long as needed to show an honest record, handle reports or disputes, and meet legal duties.',
					'**Your account:** kept until you ask us to delete it.'
				]
			]
		},
		{
			id: 'security',
			title: '9. How we protect it',
			blocks: [
				'Information is encrypted in transit and stored with access controls. ID photos and screenshots are kept in private storage that only the right people can open, through links that expire. No system is perfectly secure, so if we learn of a breach that affects you, we will tell you and do what we can to limit the harm.'
			]
		},
		{
			id: 'rights',
			title: '10. Your rights',
			blocks: [
				`You can ask us to show you the information we hold about you, correct it, or delete it, and you can stop follow emails at any time with the link in each one. Email ${CONTACT_EMAIL} and we will respond as soon as we can. We may need to confirm who you are first, and we may keep some records where the law requires it or to handle a report.`,
				'If you are unhappy with how we have handled your information, you can also contact the Office of the Data Protection Commissioner of The Bahamas.'
			]
		},
		{
			id: 'children',
			title: '11. Children',
			blocks: [
				'Hosts must be 18 or older. A fundraiser for a child must be run by a parent, guardian or someone with their permission. We do not knowingly collect information from children except what a parent or guardian chooses to share in a fundraiser.'
			]
		},
		{
			id: 'changes',
			title: '12. Changes to this policy',
			blocks: [
				'If we change how we handle information, we will update this page and the date at the top. For important changes we will also tell hosts by email or on the site.'
			]
		},
		{
			id: 'contact',
			title: '13. Contact us',
			blocks: [`Questions or requests about your information? Email ${CONTACT_EMAIL}.`]
		}
	]
};

/** Split `**bold** rest` into plain and bold runs, so pages never need {@html}. */
export function runs(text: string): { text: string; bold: boolean }[] {
	return text
		.split(/(\*\*[^*]+\*\*)/)
		.filter((part) => part.length > 0)
		.map((part) =>
			part.startsWith('**') && part.endsWith('**')
				? { text: part.slice(2, -2), bold: true }
				: { text: part, bold: false }
		);
}
