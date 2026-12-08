import { computed, reactive, ref, shallowRef } from 'vue';
import { buildLayout, describeSection, recognise, sectionKey, type Kind, type LayoutNode, type Point, type Shape } from '../shared/sketch';
import type { DesignData, GenerateEvent, GenerateRequest } from '../shared/design';
import type { Direction } from '../shared/directions';
import { api, readLines } from './api';

export type Tool = 'pen' | 'box' | 'select';
export type View = 'sketch' | 'both' | 'design';

/** How long the AI waits after your last stroke in a section before redesigning it. */
const PAUSE_MS = 700;

const design = shallowRef<DesignData | null>(null);
const shapes = ref<Shape[]>([]);
const state = reactive({ tool: 'pen' as Tool, view: 'both' as View, selected: null as number | null, brief: '', error: '', suggesting: false });
/** Sections the AI is working on now, by root shape id, with a short label for the status line. */
const working = reactive(new Map<number, string>());
/** "Try another version" count per section, so each press asks for something new. */
const attempts = new Map<number, number>();
const timers = new Map<number, ReturnType<typeof setTimeout>>();
const undoStack: string[] = [];
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let nextId = 1;

const layout = computed(() => buildLayout(shapes.value));
/** Page sections the AI designs: top-level boxes and text, not stray marks or crosses. */
const sections = computed(() => layout.value.roots.filter(root => root.kind !== 'cross'));
const version = computed(() => design.value?.version ?? 0);
const directions = computed<Direction[]>(() => design.value?.directions ?? []);

/** Opens the design named in the address, or starts a new one. */
async function open() {
	const id = location.hash.slice(1);
	const loaded = id ? await api<DesignData>(`/api/designs/${id}`).catch(() => null) : null;
	const current = loaded ?? await api<DesignData>('/api/designs', { method: 'POST' });
	if (!loaded) history.replaceState(null, '', `#${current.id}`);
	design.value = current;
	shapes.value = current.sketch;
	state.brief = current.brief;
	nextId = Math.max(0, ...current.sketch.map(shape => shape.id)) + 1;
	refreshAll(0);
}

function patchDesign(change: Partial<DesignData>) {
	if (design.value) design.value = { ...design.value, ...change };
}

/** Saves the sketch shortly after drawing stops. */
function saveSketch() {
	clearTimeout(saveTimer);
	saveTimer = setTimeout(() => {
		if (design.value) api(`/api/designs/${design.value.id}`, { method: 'PATCH', body: { sketch: shapes.value } }).catch(showError);
	}, 400);
}

function remember() {
	undoStack.push(JSON.stringify(shapes.value));
	if (undoStack.length > 100) undoStack.shift();
}

/** Called after every change to the drawing: saves it and redesigns the sections it touched. */
function changed() {
	saveSketch();
	refreshAll(PAUSE_MS);
}

/** Finishes a pencil stroke or box: recognises it and adds it to the sketch. */
function addStroke(pts: Point[]) {
	if (pts.length < 3) return;
	const step = Math.ceil(pts.length / 1_500);
	const kept = pts.filter((_, index) => index % step === 0 || index === pts.length - 1).map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10] as Point);
	remember();
	shapes.value = [...shapes.value, { id: nextId++, desc: '', kind: '', pts: kept, ...recognise(kept) }];
	changed();
}

function updateShape(id: number, change: Partial<Pick<Shape, 'desc' | 'kind'>>) {
	shapes.value = shapes.value.map(shape => shape.id === id ? { ...shape, ...change } : shape);
	changed();
}

/** Moves a shape and everything drawn inside it. */
function moveShapes(ids: Set<number>, dx: number, dy: number) {
	shapes.value = shapes.value.map(shape => ids.has(shape.id) ? { ...shape, rect: { ...shape.rect, x: shape.rect.x + dx, y: shape.rect.y + dy }, pts: shape.pts.map(([x, y]) => [x + dx, y + dy] as Point) } : shape);
}

function removeShape(id: number) {
	remember();
	shapes.value = shapes.value.filter(shape => shape.id !== id);
	if (state.selected === id) state.selected = null;
	changed();
}

function clear() {
	remember();
	shapes.value = [];
	state.selected = null;
	changed();
}

function undo() {
	const previous = undoStack.pop();
	if (!previous) return;
	shapes.value = JSON.parse(previous);
	if (!shapes.value.some(shape => shape.id === state.selected)) state.selected = null;
	changed();
}

function replaceSketch(next: Shape[]) {
	remember();
	shapes.value = next;
	nextId = Math.max(0, ...next.map(shape => shape.id)) + 1;
	state.selected = null;
	changed();
}

/** What the AI needs for one section, and the key that says which drawing it was made from. */
function requestFor(root: LayoutNode, versionIndex: number): GenerateRequest {
	return { sectionId: root.shape.id, section: describeSection(root), outline: sections.value.map(section => section.kind), version: versionIndex, attempt: attempts.get(root.shape.id) ?? 0 };
}

/** True when the saved design for this section and version was made from the current drawing. */
function upToDate(root: LayoutNode, versionIndex: number): boolean {
	const saved = design.value?.sections[root.shape.id];
	return Boolean(saved && saved.key === sectionKey(describeSection(root)) && saved.versions[versionIndex]);
}

/** Queues a redesign of every out-of-date section in the version on screen. */
function refreshAll(delay: number) {
	for (const root of sections.value) if (!working.has(root.shape.id) && !upToDate(root, version.value)) schedule(root.shape.id, delay);
}

function schedule(sectionId: number, delay: number) {
	clearTimeout(timers.get(sectionId));
	timers.set(sectionId, setTimeout(() => { timers.delete(sectionId); generate([sectionId]); }, delay));
}

/** Sends sections to the AI and applies each one the moment it streams back. */
async function generate(sectionIds: number[]) {
	if (!design.value) return;
	const versionIndex = version.value;
	const requests = sectionIds.map(id => sections.value.find(root => root.shape.id === id)).filter(root => root !== undefined).map(root => requestFor(root, versionIndex));
	if (!requests.length) return;
	for (const request of requests) working.set(request.sectionId, label(request.section.kind));
	state.error = '';
	try {
		const response = await fetch(`/api/designs/${design.value.id}/generate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requests }) });
		if (!response.ok || !response.body) throw new Error((await response.json().catch(() => null))?.message ?? 'The AI is not available.');
		for await (const event of readLines<GenerateEvent>(response.body)) apply(event);
	} catch (error) {
		showError(error);
	} finally {
		for (const request of requests) working.delete(request.sectionId);
	}
}

function apply(event: GenerateEvent) {
	if (event.type === 'error') { state.error = event.message; return; }
	if (event.type !== 'section' || !design.value) return;
	const saved = design.value.sections[event.sectionId];
	const versions = saved?.key === event.key ? [...saved.versions] : [null, null, null];
	versions[event.version] = { html: event.html, css: event.css };
	patchDesign({ sections: { ...design.value.sections, [event.sectionId]: { key: event.key, versions } } });
	working.delete(event.sectionId);
	const root = sections.value.find(section => section.shape.id === event.sectionId);
	if (root && !upToDate(root, version.value)) schedule(event.sectionId, 0);
}

/** Switches the whole page to another look; sections not yet designed in it are designed now. */
function setVersion(next: number) {
	if (!design.value) return;
	const count = directions.value.length || 3;
	const index = (next + count) % count;
	patchDesign({ version: index });
	api(`/api/designs/${design.value.id}`, { method: 'PATCH', body: { version: index } }).catch(showError);
	refreshAll(0);
}

/** Asks for a different design of one section in the current look. */
function tryAnother(sectionId: number) {
	attempts.set(sectionId, (attempts.get(sectionId) ?? 0) + 1);
	generate([sectionId]);
}

function setBrief(brief: string) {
	state.brief = brief;
	if (design.value) api(`/api/designs/${design.value.id}`, { method: 'PATCH', body: { brief } }).catch(showError);
}

/** Lets the AI pick three looks that suit the brief, then redesigns the page in the first. */
async function suggestLooks() {
	if (!design.value) return;
	state.suggesting = true;
	try {
		await api(`/api/designs/${design.value.id}`, { method: 'PATCH', body: { brief: state.brief } });
		const { directions: next } = await api<{ directions: Direction[] }>(`/api/designs/${design.value.id}/directions`, { method: 'POST' });
		patchDesign({ directions: next, sections: {} });
		setVersion(0);
	} catch (error) {
		showError(error);
	} finally {
		state.suggesting = false;
	}
}

function showError(error: unknown) {
	state.error = error instanceof Error ? error.message : 'Something went wrong.';
}

const KIND_LABELS: Partial<Record<Kind, string>> = { nav: 'the navigation', hero: 'the hero', form: 'the form', cards: 'the cards', card: 'a card', footer: 'the footer' };
function label(kind: string) { return KIND_LABELS[kind as Kind] ?? 'a section'; }

export function useDesign() {
	return { design, shapes, state, working, layout, sections, version, directions, open, addStroke, updateShape, moveShapes, removeShape, clear, undo, remember, changed, replaceSketch, setVersion, tryAnother, setBrief, suggestLooks };
}
