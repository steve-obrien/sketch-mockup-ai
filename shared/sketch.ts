/**
 * Turns pencil strokes into a layout the AI can design from.
 *
 * Everything here is plain geometry, shared by the browser (live recognition while you draw)
 * and the server (validating what it is asked to design). Nothing calls the AI.
 */

/** The artboard every sketch is drawn on, in CSS pixels. */
export const BOARD = { width: 1200, height: 900 } as const;

export type Point = [number, number];
export interface Rect { x: number; y: number; w: number; h: number }

/** What a single stroke looks like on its own, before it is placed in the layout. */
export type StrokeType = 'box' | 'text' | 'diag' | 'mark';

/** What a box means on the page. The AI designs each kind differently. */
export const KINDS = {
	nav: 'Navigation',
	hero: 'Hero',
	section: 'Section',
	form: 'Form',
	input: 'Input field',
	button: 'Button',
	link: 'Link',
	image: 'Image',
	cards: 'Card row',
	card: 'Card',
	text: 'Text',
	heading: 'Heading',
	footer: 'Footer',
} as const;
export type Kind = keyof typeof KINDS;

/** One recognised stroke. `kind` is the person's override; empty means the AI decides. */
export interface Shape {
	id: number;
	type: StrokeType;
	rect: Rect;
	pts: Point[];
	desc: string;
	kind: Kind | '';
}

/** A shape placed in the layout, with its parent and the kind worked out from its surroundings. */
export interface LayoutNode {
	shape: Shape;
	parent: LayoutNode | null;
	kids: LayoutNode[];
	kind: Kind | 'cross';
}

/** The part of the layout sent to the AI: one drawn element, positioned relative to its section. */
export interface SectionElement {
	kind: Kind;
	x: number;
	y: number;
	w: number;
	h: number;
	note?: string;
	children?: SectionElement[];
}

export function bbox(pts: Point[]): Rect {
	let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
	for (const [x, y] of pts) { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); }
	return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

function pathLength(pts: Point[]): number {
	let length = 0;
	for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
	return length;
}

/**
 * Reads one finished stroke: a closed loop is a box, a straight diagonal is half of an
 * image cross, a short wide wiggle is text, anything else is kept as a plain mark.
 */
export function recognise(pts: Point[]): { type: StrokeType; rect: Rect } {
	const rect = bbox(pts);
	const [first, last] = [pts[0], pts[pts.length - 1]];
	const gap = Math.hypot(first[0] - last[0], first[1] - last[1]);
	const length = pathLength(pts);
	if (rect.w >= 24 && rect.h >= 18 && gap <= Math.max(28, 0.25 * Math.max(rect.w, rect.h)) && length > 1.5 * (rect.w + rect.h)) return { type: 'box', rect };
	if (rect.w > 18 && rect.h > 18 && length > 0 && gap / length > 0.85) return { type: 'diag', rect };
	if (rect.h < 44 && rect.w > 30) return { type: 'text', rect };
	return { type: 'mark', rect };
}

const area = (r: Rect) => r.w * r.h;
const inside = (a: Rect, b: Rect, tolerance = 8) => a.x >= b.x - tolerance && a.y >= b.y - tolerance && a.x + a.w <= b.x + b.w + tolerance && a.y + a.h <= b.y + b.h + tolerance;
const thin = (r: Rect) => r.h < 80 && r.w / r.h > 2.2;

/** Matches words in a box's description to a kind, so "signup" makes a form. */
export function kindFromNote(note: string): Kind | null {
	const text = note.toLowerCase();
	const rules: [RegExp, Kind][] = [
		[/\b(nav|navigation|header|menu)\b/, 'nav'], [/\b(hero|banner|intro)\b/, 'hero'], [/\bfooter\b/, 'footer'],
		[/(sign ?up|log ?in|login|register|form|contact|subscribe)/, 'form'], [/\b(button|cta)\b/, 'button'],
		[/\b(input|field)\b/, 'input'], [/\b(image|photo|picture|video|illustration|map)\b/, 'image'],
		[/\b(cards|features|pricing|grid|gallery)\b/, 'cards'], [/\bcard\b/, 'card'],
		[/\b(headline|title|heading)\b/, 'heading'], [/\b(text|copy|paragraph)\b/, 'text'],
	];
	for (const [pattern, kind] of rules) if (pattern.test(text)) return kind;
	return null;
}

/**
 * Nests every shape in the smallest box around it and works out what each box is.
 * Roots are the page's sections, top to bottom.
 */
export function buildLayout(shapes: Shape[]): { roots: LayoutNode[]; nodes: Map<number, LayoutNode> } {
	const boxes = shapes.filter(shape => shape.type === 'box');
	const nodes = new Map<number, LayoutNode>(shapes.map(shape => [shape.id, { shape, parent: null, kids: [], kind: 'section' }]));
	for (const shape of shapes) {
		if (shape.type === 'mark') continue;
		let best: Shape | null = null;
		for (const box of boxes) {
			if (box === shape || area(box.rect) <= area(shape.rect) || !inside(shape.rect, box.rect)) continue;
			if (!best || area(box.rect) < area(best.rect)) best = box;
		}
		if (best) {
			const node = nodes.get(shape.id)!, parent = nodes.get(best.id)!;
			node.parent = parent;
			parent.kids.push(node);
		}
	}
	const byPosition = (a: LayoutNode, b: LayoutNode) => a.shape.rect.y - b.shape.rect.y || a.shape.rect.x - b.shape.rect.x;
	const roots = [...nodes.values()].filter(node => !node.parent && node.shape.type !== 'mark').sort(byPosition);
	for (const node of nodes.values()) node.kids.sort(byPosition);
	const walk = (node: LayoutNode) => { node.kind = inferKind(node, roots); node.kids.forEach(walk); };
	roots.forEach(walk);
	return { roots, nodes };
}

/** Works out what a shape is from its shape, its children and where it sits. Parents are decided first. */
function inferKind(node: LayoutNode, roots: LayoutNode[]): Kind | 'cross' {
	const { shape } = node, r = shape.rect, parent = node.parent;
	if (shape.kind) return shape.kind;
	if (shape.type === 'diag') return 'cross';
	if (shape.type === 'text') return r.h >= 22 ? 'heading' : 'text';
	const fromNote = shape.desc ? kindFromNote(shape.desc) : null;
	if (fromNote) return fromNote;
	const boxKids = node.kids.filter(kid => kid.shape.type === 'box');
	if (node.kids.some(kid => kid.shape.type === 'diag')) return 'image';
	if (parent?.kind === 'form' && thin(r)) {
		const fields = parent.kids.filter(kid => kid.shape.type === 'box' && thin(kid.shape.rect));
		const widest = Math.max(...fields.map(kid => kid.shape.rect.w));
		return fields[fields.length - 1] === node || r.w < 0.7 * widest ? 'button' : 'input';
	}
	if (parent?.kind === 'nav') return r.x + r.w / 2 > parent.shape.rect.x + parent.shape.rect.w * 0.6 ? 'button' : 'link';
	if (parent?.kind === 'cards') return 'card';
	if (boxKids.filter(kid => thin(kid.shape.rect)).length >= 2) return 'form';
	if (!parent && r.y < 110 && r.h < 140 && r.w > 0.55 * BOARD.width) return 'nav';
	if (!parent && r.y > 0.68 * BOARD.height && r.h < 170 && r.w > 0.55 * BOARD.width) return 'footer';
	if (boxKids.length >= 2 && !boxKids.some(kid => thin(kid.shape.rect))) {
		const tops = boxKids.map(kid => kid.shape.rect.y), heights = boxKids.map(kid => kid.shape.rect.h);
		if (Math.max(...tops) - Math.min(...tops) < 40 && Math.min(...heights) > 0.7 * Math.max(...heights)) return 'cards';
	}
	if (!parent && roots.some(other => other !== node && other.shape.type === 'box' && !thin(other.shape.rect)
		&& Math.abs(other.shape.rect.y - r.y) < 40 && Math.abs(other.shape.rect.h - r.h) < 0.3 * r.h)) return 'card';
	if (!boxKids.length && thin(r)) return r.w <= 280 ? 'button' : 'input';
	if (!parent && r.h >= 220 && !roots.some(other => other !== node && other.shape.type === 'box' && other.shape.rect.h >= 220 && other.shape.rect.y < r.y)) return 'hero';
	return parent ? 'card' : 'section';
}

export function rootOf(node: LayoutNode): LayoutNode {
	let current = node;
	while (current.parent) current = current.parent;
	return current;
}

/**
 * Describes one section for the AI: kinds, positions relative to the section and the person's notes.
 * Image crosses are folded into their image box, which is all the AI needs to know.
 */
export function describeSection(root: LayoutNode): SectionElement {
	const origin = root.shape.rect;
	const describe = (node: LayoutNode): SectionElement => {
		const r = node.shape.rect;
		const children = node.kids.filter(kid => kid.kind !== 'cross').map(describe);
		return {
			kind: node.kind as Kind,
			x: Math.round(r.x - origin.x), y: Math.round(r.y - origin.y), w: Math.round(r.w), h: Math.round(r.h),
			...(node.shape.desc.trim() ? { note: node.shape.desc.trim() } : {}),
			...(children.length ? { children } : {}),
		};
	};
	return describe(root);
}

/** A short signature of a section, so unchanged sections are not sent to the AI again. */
export function sectionKey(element: SectionElement): string {
	return JSON.stringify(element);
}
