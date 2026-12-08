import { recognise, type Point, type Rect, type Shape } from '../shared/sketch';

/** Smooth SVG path through a stroke's points. */
export function pathData(pts: Point[]): string {
	if (pts.length < 2) return '';
	let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
	for (let i = 1; i < pts.length - 1; i++) {
		const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
		d += ` Q${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
	}
	const last = pts[pts.length - 1];
	return `${d} L${last[0].toFixed(1)} ${last[1].toFixed(1)}`;
}

let seed = 7;
const wobble = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);

/** A box drawn with the Box tool still looks hand drawn, so the sketch layer stays one style. */
export function roughRect({ x, y, w, h }: Rect): Point[] {
	const pts: Point[] = [];
	const side = (ax: number, ay: number, bx: number, by: number) => {
		const steps = Math.max(6, Math.round(Math.hypot(bx - ax, by - ay) / 24));
		for (let i = 0; i < steps; i++) { const t = i / steps; pts.push([ax + (bx - ax) * t + wobble() * 3, ay + (by - ay) * t + wobble() * 3]); }
	};
	side(x + 2, y, x + w, y + 1); side(x + w, y + 1, x + w - 1, y + h); side(x + w - 1, y + h, x, y + h - 1); side(x, y + h - 1, x + 1, y + 4);
	pts.push([x + 8, y + 1]);
	return pts;
}

function squiggle(x: number, y: number, w: number, h: number): Point[] {
	const steps = Math.round(w / 9);
	return Array.from({ length: steps + 1 }, (_, i) => [x + i * w / steps, y + h / 2 + Math.sin(i * 1.7) * h / 2 * (0.6 + Math.abs(wobble()))] as Point);
}

function line(x1: number, y1: number, x2: number, y2: number): Point[] {
	return Array.from({ length: 12 }, (_, i) => [x1 + (x2 - x1) * i / 11 + wobble() * 2, y1 + (y2 - y1) * i / 11 + wobble() * 2] as Point);
}

/** A ready-made landing page sketch: navigation, hero with copy, picture and signup, three cards. */
export function sampleSketch(): Shape[] {
	seed = 7;
	const strokes: [Point[], string][] = [
		[roughRect({ x: 24, y: 20, w: 1152, h: 68 }), ''], [roughRect({ x: 1004, y: 36, w: 150, h: 36 }), ''],
		[roughRect({ x: 24, y: 112, w: 1152, h: 420 }), ''],
		[squiggle(72, 200, 520, 30), ''], [squiggle(72, 258, 440, 12), ''], [squiggle(72, 282, 380, 12), ''],
		[roughRect({ x: 72, y: 330, w: 420, h: 160 }), ''], [line(76, 334, 488, 486), ''], [line(488, 334, 76, 486), ''],
		[roughRect({ x: 752, y: 150, w: 380, h: 350 }), 'signup'],
		[roughRect({ x: 784, y: 226, w: 316, h: 46 }), ''], [roughRect({ x: 784, y: 284, w: 316, h: 46 }), ''], [roughRect({ x: 784, y: 342, w: 316, h: 46 }), ''], [roughRect({ x: 784, y: 412, w: 316, h: 52 }), ''],
		[roughRect({ x: 24, y: 560, w: 364, h: 316 }), ''], [roughRect({ x: 418, y: 560, w: 364, h: 316 }), ''], [roughRect({ x: 812, y: 560, w: 364, h: 316 }), ''],
	];
	return strokes.map(([pts, desc], index) => ({ id: index + 1, pts, desc, kind: '', ...recognise(pts) }));
}
