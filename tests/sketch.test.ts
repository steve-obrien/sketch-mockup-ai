import { describe, expect, it } from 'vitest';
import { buildLayout, describeSection, recognise, type Point } from '../shared/sketch';
import { sampleSketch } from '../client/strokes';

const loop = (x: number, y: number, w: number, h: number): Point[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x + 2, y + 3]];

describe('stroke recognition', () => {
	it('reads a closed loop as a box, a straight diagonal as an image cross and a wiggle as text', () => {
		expect(recognise(loop(10, 10, 200, 100)).type).toBe('box');
		expect(recognise([[0, 0], [50, 40], [100, 80]]).type).toBe('diag');
		expect(recognise([[0, 10], [20, 0], [40, 12], [60, 2], [80, 10]]).type).toBe('text');
	});
});

describe('layout', () => {
	it('understands the sample landing page sketch', () => {
		const { roots } = buildLayout(sampleSketch());
		expect(roots.map(root => root.kind)).toEqual(['nav', 'hero', 'card', 'card', 'card']);
		const [nav, hero] = roots;
		expect(nav.kids.map(kid => kid.kind)).toEqual(['button']);
		expect(hero.kids.map(kid => kid.kind)).toEqual(['form', 'heading', 'text', 'text', 'image']);
		expect(hero.kids[0].kids.map(kid => kid.kind)).toEqual(['input', 'input', 'input', 'button']);
	});

	it('lets a note or an override decide what a box is', () => {
		const shapes = [
			{ id: 1, pts: loop(24, 300, 1152, 300), desc: 'pricing table', kind: '' as const, ...recognise(loop(24, 300, 1152, 300)) },
			{ id: 2, pts: loop(24, 640, 500, 200), desc: '', kind: 'image' as const, ...recognise(loop(24, 640, 500, 200)) },
		];
		expect(buildLayout(shapes).roots.map(root => root.kind)).toEqual(['cards', 'image']);
	});

	it('describes a section relative to itself, with notes and without image crosses', () => {
		const { roots } = buildLayout(sampleSketch());
		const hero = describeSection(roots[1]);
		expect(hero).toMatchObject({ kind: 'hero', x: 0, y: 0 });
		expect(hero.w).toBeGreaterThan(1140);
		const form = hero.children!.find(child => child.kind === 'form')!;
		expect(form).toMatchObject({ kind: 'form', note: 'signup' });
		expect(Math.abs(form.x - 728)).toBeLessThan(6);
		expect(hero.children!.find(child => child.kind === 'image')!.children).toBeUndefined();
	});
});
