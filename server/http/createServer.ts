import Fastify, { type FastifyBaseLogger, type FastifyReply } from 'fastify';
import rateLimit from '@fastify/rate-limit';
import type { App } from '@db3.ai/app';
import { registerBrowserJsonFormatting } from '@db3.ai/app/server';
import { registerHttpExchangeMonitor } from '@db3.ai/app/logging';
import { databaseHealthCheck } from '@db3.ai/app/health';
import { registerHealthRoute } from '@db3.ai/app/health/fastify';
import type { SketchConfig } from '../config';
import { Design } from '../models/Design';
import { DEFAULT_DIRECTIONS, type Direction } from '../../shared/directions';
import { buildLayout, sectionKey, type Shape } from '../../shared/sketch';
import type { DesignData, GenerateEvent, GenerateRequest, SectionVersions } from '../../shared/design';
import { generateSection } from '../design/generateSection';
import { suggestDirections } from '../design/suggestDirections';

/** The AI work the routes call. Tests swap these for fakes; everything else is the real framework. */
export interface Designer {
	section(input: Parameters<typeof generateSection>[2]): Promise<{ html: string; css: string }>;
	directions(brief: string): Promise<Direction[]>;
}

const id = { type: 'object', required: ['id'], properties: { id: { type: 'string', pattern: '^[0-9A-HJKMNP-TV-Z]{26}$' } } };
const rect = { type: 'object', required: ['x', 'y', 'w', 'h'], properties: { x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' } } };
const shape = {
	type: 'object', required: ['id', 'type', 'rect', 'pts', 'desc', 'kind'], additionalProperties: false,
	properties: {
		id: { type: 'integer' }, type: { enum: ['box', 'text', 'diag', 'mark'] }, rect,
		pts: { type: 'array', maxItems: 2_000, items: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'number' } } },
		desc: { type: 'string', maxLength: 500 }, kind: { type: 'string', maxLength: 20 },
	},
};
const element: Record<string, unknown> = {
	type: 'object', required: ['kind', 'x', 'y', 'w', 'h'],
	properties: { kind: { type: 'string', maxLength: 20 }, x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' }, note: { type: 'string', maxLength: 500 }, children: { type: 'array', maxItems: 60, items: { type: 'object' } } },
};

/** The browser shape of a saved design. */
function designData(design: InstanceType<typeof Design>): DesignData {
	return {
		id: String(design.id), name: design.name ?? 'Untitled design', brief: design.brief ?? '',
		sketch: design.sketch ?? [], directions: design.directions ?? DEFAULT_DIRECTIONS,
		version: design.version ?? 0, sections: design.sections ?? {},
	};
}

/**
 * HTTP routes for designs. Generation answers as a stream of JSON lines: each section is
 * sent and saved the moment the AI finishes it, so the canvas fills in without polling.
 */
export async function createServer(application: App, config: SketchConfig, designer: Designer) {
	const server = Fastify({ loggerInstance: application.log.logger as FastifyBaseLogger, bodyLimit: 2 * 1024 * 1024 });
	registerBrowserJsonFormatting(server);
	registerHttpExchangeMonitor(server);
	application.health.register('database', databaseHealthCheck(application.db));
	registerHealthRoute(server, { app: application });
	await server.register(rateLimit, { max: 240, timeWindow: '1 minute' });
	server.addHook('onRequest', async (request, reply) => {
		reply.header('Cache-Control', 'no-store').header('X-Content-Type-Options', 'nosniff').header('Referrer-Policy', 'same-origin');
		if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && request.headers.origin !== config.origin) return reply.code(403).send({ message: 'Request origin is not allowed.' });
	});

	/** Without a key the AI cannot run; say so plainly instead of failing every section. */
	const needsKey = (reply: FastifyReply) => {
		if (config.ai.apiKey) return false;
		reply.code(503).send({ message: 'Add STUDIO_OPENAI_API_KEY to .env to design with AI.' });
		return true;
	};

	const find = async (designId: string, reply: FastifyReply) => {
		const design = await Design.find(designId);
		if (!design) reply.code(404).send({ message: 'Design not found.' });
		return design;
	};

	server.post('/api/designs', async () => {
		const design = Design.create({ name: 'Untitled design', brief: '', sketch: [], directions: DEFAULT_DIRECTIONS, version: 0, sections: {} });
		await design.save();
		return designData(design);
	});

	server.get<{ Params: { id: string } }>('/api/designs/:id', { schema: { params: id } }, async (request, reply) => {
		const design = await find(request.params.id, reply);
		return design && designData(design);
	});

	server.patch<{ Params: { id: string }; Body: { name?: string; brief?: string; sketch?: Shape[]; version?: number } }>('/api/designs/:id', {
		schema: { params: id, body: { type: 'object', additionalProperties: false, minProperties: 1, properties: {
			name: { type: 'string', minLength: 1, maxLength: 120 }, brief: { type: 'string', maxLength: 2_000 },
			sketch: { type: 'array', maxItems: 400, items: shape }, version: { type: 'integer', minimum: 0, maximum: 2 },
		} } },
	}, async (request, reply) => {
		const design = await find(request.params.id, reply);
		if (!design) return;
		design.assign(request.body);
		if (request.body.sketch) {
			const roots = new Set(buildLayout(request.body.sketch).roots.map(root => String(root.shape.id)));
			design.set('sections', Object.fromEntries(Object.entries(design.sections ?? {}).filter(([sectionId]) => roots.has(sectionId))));
		}
		await design.save();
		return { ok: true };
	});

	server.post<{ Params: { id: string } }>('/api/designs/:id/directions', { schema: { params: id } }, async (request, reply) => {
		if (needsKey(reply)) return;
		const design = await find(request.params.id, reply);
		if (!design) return;
		const directions = design.brief?.trim() ? await designer.directions(design.brief) : DEFAULT_DIRECTIONS;
		design.assign({ directions, sections: {} });
		await design.save();
		return { directions };
	});

	server.post<{ Params: { id: string }; Body: { requests: GenerateRequest[] } }>('/api/designs/:id/generate', {
		schema: { params: id, body: { type: 'object', required: ['requests'], additionalProperties: false, properties: { requests: { type: 'array', minItems: 1, maxItems: 12, items: {
			type: 'object', required: ['sectionId', 'section', 'outline', 'version', 'attempt'], additionalProperties: false,
			properties: { sectionId: { type: 'integer' }, section: element, outline: { type: 'array', maxItems: 40, items: { type: 'string', maxLength: 20 } }, version: { type: 'integer', minimum: 0, maximum: 2 }, attempt: { type: 'integer', minimum: 0, maximum: 50 } },
		} } } } },
	}, async (request, reply) => {
		if (needsKey(reply)) return;
		const design = await find(request.params.id, reply);
		if (!design) return;
		const directions = design.directions ?? DEFAULT_DIRECTIONS;
		reply.hijack();
		reply.raw.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
		const send = (event: GenerateEvent) => { if (!reply.raw.destroyed) reply.raw.write(`${JSON.stringify(event)}\n`); };
		await Promise.all(request.body.requests.map(async item => {
			const key = sectionKey(item.section);
			try {
				const result = await designer.section({ brief: design.brief ?? '', section: item.section, outline: item.outline, direction: directions[item.version], attempt: item.attempt });
				await saveSection(application, String(design.id), item, key, result);
				send({ type: 'section', sectionId: item.sectionId, version: item.version, key, ...result });
			} catch (error) {
				request.log.error({ err: error, sectionId: item.sectionId }, 'Section design failed');
				send({ type: 'error', sectionId: item.sectionId, version: item.version, message: 'The AI could not design this section. Try again.' });
			}
		}));
		send({ type: 'done' });
		reply.raw.end();
	});

	return server;
}

/** Saves one finished section under a row lock, so sections finishing together never overwrite each other. */
async function saveSection(application: App, designId: string, item: GenerateRequest, key: string, result: { html: string; css: string }) {
	await application.db.transaction(async () => {
		const design = await Design.where('id', designId).forUpdate().first();
		if (!design) return;
		const sections = { ...(design.sections ?? {}) };
		const current: SectionVersions = sections[item.sectionId]?.key === key ? sections[item.sectionId] : { key, versions: [null, null, null] };
		const versions = [...current.versions];
		versions[item.version] = result;
		sections[item.sectionId] = { key, versions };
		design.set('sections', sections);
		await design.save();
	});
}
