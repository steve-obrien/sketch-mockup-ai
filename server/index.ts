import { fileURLToPath } from 'node:url';
import staticFiles from '@fastify/static';
import { createApplication } from './app';
import { readConfig } from './config';
import { createServer } from './http/createServer';
import { generateSection } from './design/generateSection';
import { suggestDirections } from './design/suggestDirections';

const config = readConfig();
const application = createApplication(config);
const server = await createServer(application, config, {
	section: input => generateSection(application.ai, config.ai.model, input),
	directions: brief => suggestDirections(application.ai, config.ai.model, brief),
});
if (config.production) {
	await server.register(staticFiles, { root: fileURLToPath(new URL('../dist', import.meta.url)) });
	server.setNotFoundHandler((request, reply) => request.url.startsWith('/api/') ? reply.code(404).send({ message: 'Route not found.' }) : reply.sendFile('index.html'));
}
server.addHook('onClose', async () => { await application.close(); });

/** Finishes in-flight requests, then closes the database and AI clients. */
async function shutdown() { await server.close(); }
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
try {
	await server.listen({ host: config.host, port: config.port });
	console.log(`Sketch to mockup is ready. Open ${config.origin}${config.ai.apiKey ? '' : ' (add STUDIO_OPENAI_API_KEY to .env for AI designs)'}`);
} catch (error) {
	console.error('Could not start. Check HOST, PORT and the database settings in .env.', error);
	await server.close();
	process.exitCode = 1;
}
