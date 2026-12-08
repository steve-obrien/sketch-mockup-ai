import 'dotenv/config';

/**
 * The one place this app reads its environment. Secrets come from env vars;
 * behaviour (models, limits) is fixed here in code so it is reviewed like code.
 */
export function readConfig() {
	const production = process.env.NODE_ENV === 'production';
	const origin = process.env.APP_ORIGIN || 'http://localhost:5173';
	if (new URL(origin).origin !== origin || (production && !origin.startsWith('https://'))) throw new Error('APP_ORIGIN must be an exact origin; production requires HTTPS.');
	return {
		name: 'Sketch to mockup',
		origin,
		production,
		port: Number(process.env.PORT || 3001),
		host: process.env.HOST || '127.0.0.1',
		ai: {
			apiKey: process.env.STUDIO_OPENAI_API_KEY?.trim() || '',
			/** Designs each section. A fast model keeps the mockup close behind the pencil. */
			model: 'gpt-6.2-sol',
		},
	};
}

export type SketchConfig = ReturnType<typeof readConfig>;
