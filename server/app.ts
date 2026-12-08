import { App, type AppOptions } from '@db3.ai/app';
import type { SketchConfig } from './config';
import { models } from './database/models';

/** Creates the framework root: database, AI with request tracking and rate limits, logging, health. */
export function createApplication(config: SketchConfig, options: Pick<AppOptions, 'db' | 'ai'> = {}) {
	return new App({
		directory: new URL('../', import.meta.url),
		ai: config.ai,
		health: { service: 'sketch-mockup-ai' },
		dbOptions: { migrations: { models } },
		...options,
	});
}
