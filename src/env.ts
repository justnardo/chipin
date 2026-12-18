import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (value: string | undefined) => (value ?? '').trim();

export const variables = defineEnvVars({
	PUBLIC_SUPABASE_URL: {
		public: true,
		schema: optional,
		description: 'Supabase project URL. Empty keeps the localStorage prototype.'
	},
	PUBLIC_SUPABASE_PUBLISHABLE_KEY: {
		public: true,
		schema: optional,
		description: 'Supabase publishable key. Never put the service-role key here.'
	},
	SUPABASE_SERVICE_ROLE_KEY: {
		schema: optional,
		description: 'Server-only key used by /contribute/reveal. Never expose to the browser.'
	},
	REVEAL_IP_SALT: {
		schema: optional,
		description: 'Salt for hashing reveal-request IPs. Falls back to the service-role key.'
	}
});
