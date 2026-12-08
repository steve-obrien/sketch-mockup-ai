import 'dotenv/config';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createGeneratedTestDatabase, type GeneratedTestDatabase } from '@db3.ai/app/db/test/db';
import { createApplication } from '../server/app';
import { createServer, type Designer } from '../server/http/createServer';
import type { SketchConfig } from '../server/config';
import { Design } from '../server/models/Design';
import { buildLayout, describeSection } from '../shared/sketch';
import type { GenerateEvent } from '../shared/design';
import { sampleSketch } from '../client/strokes';

// Explicit test-only connection. Never inherit the application database.
delete process.env.DATABASE_URL;
process.env.DB_CONNECTION = 'mariadb';
process.env.DB_HOST = process.env.TEST_DB_HOST || '127.0.0.1';
process.env.DB_PORT = process.env.TEST_DB_PORT || '3306';
process.env.DB_USER = process.env.TEST_DB_USER || 'root';
process.env.DB_PASSWORD = process.env.TEST_DB_PASSWORD || '';
process.env.DB_DATABASE = 'sketch_mockup_test';
process.env.DB_TEST_DATABASE_PREFIX = 'sketch_mockup_test';

const config: SketchConfig = { name: 'Test', origin: 'http://localhost:5173', production: false, port: 3001, host: '127.0.0.1', ai: { apiKey: 'test-key', model: 'test-model' } };
const headers = { origin: config.origin };
/** Stands in for the AI: answers with markup that names what it was asked for. */
const designer: Designer = {
	section: async input => ({ html: `<section class="bg-[${input.direction.colors.background}]">${input.section.kind} ${input.direction.name} ${input.attempt}</section>`, css: '.x{}' }),
	directions: async () => [0, 1, 2].map(index => ({ name: `Look ${index}`, mood: 'Calm', colors: { background: '#ffffff', surface: '#f5f5f5', text: '#111111', muted: '#666666', accent: '#225588', onAccent: '#ffffff', border: '#dddddd' }, headingFont: 'Inter', bodyFont: 'Inter', radius: '8px' })),
};

let database: GeneratedTestDatabase;
let application: ReturnType<typeof createApplication>;
let server: Awaited<ReturnType<typeof createServer>>;

beforeEach(async () => {
	database = await createGeneratedTestDatabase('sketch');
	application = createApplication(config, { db: database.db });
	await application.db.migrations.migrate();
	server = await createServer(application, config, designer);
});
afterEach(async () => {
	try { if (server) await server.close(); } finally { try { if (application) await application.close(); } finally { if (database) await database.destroy(); } }
});

async function newDesign() {
	const response = await server.inject({ method: 'POST', url: '/api/designs', headers });
	expect(response.statusCode).toBe(200);
	return response.json().id as string;
}

describe('designs', () => {
	it('says plainly when no AI key is configured', async () => {
		await server.close();
		server = await createServer(application, { ...config, ai: { ...config.ai, apiKey: '' } }, designer);
		const id = await newDesign();
		const response = await server.inject({ method: 'POST', url: `/api/designs/${id}/directions`, headers });
		expect(response.statusCode).toBe(503);
		expect(response.json().message).toContain('STUDIO_OPENAI_API_KEY');
	});

	it('refuses writes from other sites', async () => {
		const response = await server.inject({ method: 'POST', url: '/api/designs', headers: { origin: 'https://evil.example' } });
		expect(response.statusCode).toBe(403);
	});

	it('streams each designed section and saves it, so a reload shows the same mockup', async () => {
		const id = await newDesign();
		const sketch = sampleSketch();
		expect((await server.inject({ method: 'PATCH', url: `/api/designs/${id}`, headers, payload: { sketch, brief: 'Yoga studio' } })).statusCode).toBe(200);
		const roots = buildLayout(sketch).roots;
		const requests = roots.slice(0, 2).map(root => ({ sectionId: root.shape.id, section: describeSection(root), outline: roots.map(r => r.kind), version: 1, attempt: 0 }));
		const response = await server.inject({ method: 'POST', url: `/api/designs/${id}/generate`, headers, payload: { requests } });
		expect(response.headers['content-type']).toContain('application/x-ndjson');
		const events = response.body.trim().split('\n').map(line => JSON.parse(line) as GenerateEvent);
		expect(events.at(-1)).toEqual({ type: 'done' });
		expect(events.filter(event => event.type === 'section').map(event => event.type === 'section' && event.html).sort()).toEqual([
			'<section class="bg-[#0c0e13]">hero Night 0</section>', '<section class="bg-[#0c0e13]">nav Night 0</section>',
		]);

		const saved = (await server.inject({ url: `/api/designs/${id}` })).json();
		expect(saved.brief).toBe('Yoga studio');
		expect(saved.sketch).toHaveLength(sketch.length);
		expect(saved.sections[roots[1].shape.id].versions[1].html).toContain('hero Night');
		expect(saved.sections[roots[1].shape.id].versions[0]).toBeNull();
	});

	it('forgets designs of sections that were rubbed out', async () => {
		const id = await newDesign();
		const sketch = sampleSketch();
		await server.inject({ method: 'PATCH', url: `/api/designs/${id}`, headers, payload: { sketch } });
		const nav = buildLayout(sketch).roots[0];
		await server.inject({ method: 'POST', url: `/api/designs/${id}/generate`, headers, payload: { requests: [{ sectionId: nav.shape.id, section: describeSection(nav), outline: [], version: 0, attempt: 0 }] } });
		await server.inject({ method: 'PATCH', url: `/api/designs/${id}`, headers, payload: { sketch: sketch.filter(shape => shape.id !== nav.shape.id) } });
		expect((await Design.find(id))!.sections).toEqual({});
	});

	it('swaps the three looks for ones that suit the brief', async () => {
		const id = await newDesign();
		await server.inject({ method: 'PATCH', url: `/api/designs/${id}`, headers, payload: { brief: 'Coffee shop' } });
		const response = await server.inject({ method: 'POST', url: `/api/designs/${id}/directions`, headers });
		expect(response.json().directions.map((look: { name: string }) => look.name)).toEqual(['Look 0', 'Look 1', 'Look 2']);
	});
});
