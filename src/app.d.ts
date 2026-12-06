// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}

	interface ImportMetaEnv {
		readonly PUBLIC_SUPABASE_URL?: string;
		readonly PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
	}
}

export {};
