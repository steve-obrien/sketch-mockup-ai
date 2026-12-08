<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { BOARD, KINDS, type Point, type Rect } from '../shared/sketch';
import MockSection from './MockSection.vue';
import { pathData, roughRect } from './strokes';
import { useDesign } from './designStore';

/**
 * The artboard: AI mockups underneath, the pencil layer on top. All pointer input lands on
 * the pencil layer, so drawing over a finished mockup works exactly like drawing on paper.
 */
const { design, shapes, state, layout, sections, version, directions, working, addStroke, moveShapes, remember, changed } = useDesign();

const stage = ref<HTMLElement>();
const board = ref<HTMLElement>();
const scale = ref(1);
const live = ref<Point[] | null>(null);
const boxDrag = ref<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
let move: { last: Point; ids: Set<number>; moved: boolean } | null = null;

const direction = computed(() => directions.value[version.value]);
const pencil = computed(() => state.view === 'sketch' ? '#2a2d34' : '#2f6bff');
const selectedShape = computed(() => shapes.value.find(shape => shape.id === state.selected) ?? null);
const selectedLabel = computed(() => {
	const node = state.selected === null ? null : layout.value.nodes.get(state.selected);
	return node ? (node.kind === 'cross' ? 'Image cross' : KINDS[node.kind]) : '';
});
const dragRect = computed<Rect | null>(() => boxDrag.value && normalise(boxDrag.value));

function normalise(d: { x1: number; y1: number; x2: number; y2: number }): Rect {
	return { x: Math.min(d.x1, d.x2), y: Math.min(d.y1, d.y2), w: Math.abs(d.x2 - d.x1), h: Math.abs(d.y2 - d.y1) };
}

function point(event: PointerEvent): Point {
	const box = board.value!.getBoundingClientRect();
	return [(event.clientX - box.left) / scale.value, (event.clientY - box.top) / scale.value];
}

/** The smallest drawn thing under the pointer, so clicking a field inside a form picks the field. */
function hit([x, y]: Point) {
	let best = null;
	for (const shape of shapes.value) {
		const r = shape.rect;
		if (x >= r.x - 6 && x <= r.x + r.w + 6 && y >= r.y - 6 && y <= r.y + r.h + 6 && (!best || r.w * r.h < best.rect.w * best.rect.h)) best = shape;
	}
	return best;
}

function down(event: PointerEvent) {
	(event.target as Element).setPointerCapture(event.pointerId);
	const p = point(event);
	if (state.tool === 'pen') live.value = [p];
	else if (state.tool === 'box') boxDrag.value = { x1: p[0], y1: p[1], x2: p[0], y2: p[1] };
	else {
		const shape = hit(p);
		state.selected = shape?.id ?? null;
		if (!shape) return;
		const ids = new Set<number>();
		const collect = (id: number) => { ids.add(id); layout.value.nodes.get(id)?.kids.forEach(kid => collect(kid.shape.id)); };
		collect(shape.id);
		remember();
		move = { last: p, ids, moved: false };
	}
}

function moveTo(event: PointerEvent) {
	const p = point(event);
	if (live.value) {
		const last = live.value[live.value.length - 1];
		if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 2) live.value = [...live.value, p];
	} else if (boxDrag.value) {
		boxDrag.value = { ...boxDrag.value, x2: p[0], y2: p[1] };
	} else if (move) {
		moveShapes(move.ids, p[0] - move.last[0], p[1] - move.last[1]);
		move.last = p;
		move.moved = true;
	}
}

function up() {
	if (live.value) { addStroke(live.value); live.value = null; }
	else if (boxDrag.value) {
		const r = normalise(boxDrag.value);
		boxDrag.value = null;
		if (r.w > 16 && r.h > 12) addStroke(roughRect(r));
	} else if (move) {
		if (move.moved) changed();
		move = null;
	}
}

let observer: ResizeObserver | undefined;
onMounted(() => {
	observer = new ResizeObserver(([entry]) => {
		const { width, height } = entry.contentRect;
		scale.value = Math.max(0.2, Math.min((width - 48) / BOARD.width, (height - 96) / BOARD.height, 1));
	});
	observer.observe(stage.value!);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
	<section ref="stage" class="relative min-h-0 overflow-hidden" style="background-image: radial-gradient(light-dark(#d5d9df, #2a2e35) 1px, transparent 1px); background-size: 18px 18px">
		<div class="absolute left-1/2 top-1/2 origin-top-left" :style="{ transform: `translate(${-BOARD.width * scale / 2}px, ${-BOARD.height * scale / 2 - 14}px) scale(${scale})` }">
			<div class="absolute -top-6 left-0 text-xs muted">{{ design?.name ?? 'Design' }} · 1200 wide</div>
			<div ref="board" class="relative overflow-hidden shadow-[0_1px_3px_#0002,0_10px_40px_#0001] transition-colors" :style="{ width: `${BOARD.width}px`, height: `${BOARD.height}px`, background: state.view === 'sketch' || !direction ? '#fff' : direction.colors.background }">
				<div v-show="state.view !== 'sketch'" class="absolute inset-0">
					<MockSection v-for="root in sections" :key="root.shape.id" :rect="root.shape.rect" :direction="direction" :busy="working.has(root.shape.id)"
						:design="design?.sections[root.shape.id]?.versions[version] ?? null" />
				</div>
				<div v-if="!shapes.length" class="pointer-events-none absolute inset-0 grid place-items-center font-hand text-4xl text-gray-400">Draw a box to start</div>
				<svg class="absolute inset-0 h-full w-full touch-none" :class="state.tool === 'select' ? 'cursor-default' : 'cursor-crosshair'" @pointerdown="down" @pointermove="moveTo" @pointerup="up" @pointercancel="up">
					<g v-if="state.view !== 'design'" fill="none" stroke-linecap="round" stroke-linejoin="round" :stroke="pencil" :stroke-width="state.view === 'sketch' ? 2.4 : 2.6" :opacity="state.view === 'both' ? 0.9 : 1">
						<path v-for="shape in shapes" :key="shape.id" :d="pathData(shape.pts)" />
					</g>
					<template v-if="state.view !== 'design'">
						<text v-for="shape in shapes.filter(s => s.desc && s.type === 'box')" :key="`n${shape.id}`" :x="shape.rect.x + 6" :y="shape.rect.y - 8" :fill="pencil" class="font-hand" font-size="22">“{{ shape.desc.slice(0, 40) }}”</text>
					</template>
					<path v-if="live" :d="pathData(live)" fill="none" :stroke="pencil" stroke-width="2.6" stroke-linecap="round" />
					<rect v-if="dragRect" :x="dragRect.x" :y="dragRect.y" :width="dragRect.w" :height="dragRect.h" fill="none" stroke="#2f6bff" stroke-width="2" stroke-dasharray="6 5" />
					<g v-if="selectedShape">
						<rect :x="selectedShape.rect.x - 5" :y="selectedShape.rect.y - 5" :width="selectedShape.rect.w + 10" :height="selectedShape.rect.h + 10" fill="none" stroke="#2f6bff" stroke-width="1.5" stroke-dasharray="5 4" />
						<rect :x="selectedShape.rect.x - 5" :y="selectedShape.rect.y + selectedShape.rect.h + 9" :width="selectedLabel.length * 7.4 + 16" height="22" rx="5" fill="#2f6bff" />
						<text :x="selectedShape.rect.x + 3" :y="selectedShape.rect.y + selectedShape.rect.h + 24.5" fill="#fff" font-size="12.5" font-weight="600">{{ selectedLabel }}</text>
					</g>
				</svg>
			</div>
		</div>
		<slot />
	</section>
</template>
