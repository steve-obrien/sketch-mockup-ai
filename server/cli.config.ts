import type { CliConfig } from '@db3.ai/app/cli';
import { databaseCommands } from '@db3.ai/app/db/commands';
import { createApplication } from './app';
import { readConfig } from './config';

/** Framework CLI: `npm run db:migrate` and `npm run db:make:migration` use the same app as HTTP. */
export default {
	createApp: () => createApplication(readConfig()),
	commands: [...databaseCommands],
} satisfies CliConfig;
