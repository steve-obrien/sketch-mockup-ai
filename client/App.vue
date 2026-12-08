<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { KINDS, type LayoutNode } from '../shared/sketch';
import SketchBoard from './SketchBoard.vue';
import InspectorPanel from './InspectorPanel.vue';
import { sampleSketch } from './strokes';
import { useDesign, type Tool, type View } from './designStore';

const { design, shapes, state, layout, version, directions, working, open, undo, clear, removeShape, replaceSketch, setVersion } = useDesign();

const tools: { id: Tool; label: string; key: string; icon: string }[] = [
	{ id: 'pen', label: 'Pencil', key: 'P', icon: 'M4 20l4-1 11-11-3-3L5 16l-1 4z' },
	{ id: 'box', label: 'Box', key: 'B', icon: 'M4 5h16v14H4z' },
	{ id: 'select', label: 'Select', key: 'V', icon: 'M5 3l14 8-6 2-2 6z' },
];
const views: { id: View; label: string }[] = [{ id: 'sketch', label: 'Sketch' }, { id: 'both', label: 'Both' }, { id: 'design', label: 'Design' }];

/** Layers panel rows: every recognised shape, indented under the box it sits in. */
const rows = computed(() => {
	const out: { id: number; depth: number; label: string; note: string }[] = [];
	const walk = (node: LayoutNode, depth: number) => {
		if (node.kind === 'cross') return;
		out.push({ id: node.shape.id, depth, label: KINDS[node.kind], note: node.shape.desc });
		node.kids.forEach(kid => walk(kid, depth + 1));
	};
	layout.value.roots.forEach(root => walk(root, 0));
	return out;
});

const status = computed(() => {
	if (state.error) return { busy: false, error: true, text: state.error };
	if (working.size) return { busy: true, error: false, text: `AI is designing ${[...working.values()][0]}${working.size > 1 ? ` and ${working.size - 1} more` : ''}…` };
	return { busy: false, error: false, text: shapes.value.length ? `Up to date · ${directions.value[version.value]?.name ?? ''}` : 'Waiting for your first box' };
});

function keydown(event: KeyboardEvent) {
	if ((event.target as Element).matches('input, textarea, select')) return;
	const key = event.key.toLowerCase();
	if ((event.metaKey || event.ctrlKey) && key === 'z') { event.preventDefault(); undo(); return; }
	if (event.metaKey || event.ctrlKey || event.altKey) return;
	if (key === 'p') state.tool = 'pen';
	else if (key === 'b') state.tool = 'box';
	else if (key === 'v') state.tool = 'select';
	else if (key === 's') state.view = ({ sketch: 'both', both: 'design', design: 'sketch' } as const)[state.view];
	else if (event.key === 'ArrowLeft') setVersion(version.value - 1);
	else if (event.key === 'ArrowRight') setVersion(version.value + 1);
	else if ((event.key === 'Backspace' || event.key === 'Delete') && state.selected !== null) removeShape(state.selected);
	else if (event.key === 'Escape') state.selected = null;
}

onMounted(() => { document.addEventListener('keydown', keydown); open().catch(error => { state.error = error.message; }); });
onBeforeUnmount(() => document.removeEventListener('keydown', keydown));
</script>

<template>
	<div class="grid h-full grid-rows-[52px_1fr]">
		<header class="panel flex items-center gap-3 border-b hairline px-3">
			<div class="flex items-center gap-2 font-bold whitespace-nowrap">
				<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2f6bff" stroke-width="2.2" stroke-linecap="round"><path d="M4 18c3-1 5-9 8-9s3 6 8 4" /><rect x="3" y="3" width="18" height="18" rx="4" stroke-opacity=".35" /></svg>
				<span class="max-sm:hidden">Sketch to mockup</span>
			</div>
			<div class="flex-1" />
			<div class="flex rounded-[9px] p-[3px]" style="background: var(--hover)" role="group" aria-label="View">
				<button v-for="view in views" :key="view.id" class="rounded-[7px] px-3 py-1 font-medium" :class="state.view === view.id ? 'panel shadow-sm' : 'muted'" :aria-pressed="state.view === view.id" @click="state.view = view.id">{{ view.label }}</button>
			</div>
			<div class="flex items-center gap-1">
				<button class="btn grid size-[34px] place-items-center p-0" aria-label="Previous look" @click="setVersion(version - 1)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M15 5l-7 7 7 7" /></svg></button>
				<div class="min-w-32 text-center leading-tight font-semibold whitespace-nowrap">
					Version {{ version + 1 }} of {{ directions.length || 3 }}
					<small class="block text-[11px] font-normal muted">{{ directions[version]?.name }}</small>
				</div>
				<button class="btn grid size-[34px] place-items-center p-0" aria-label="Next look" @click="setVersion(version + 1)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M9 5l7 7-7 7" /></svg></button>
			</div>
		</header>
		<div class="grid min-h-0 grid-cols-[232px_1fr_280px] max-lg:grid-cols-1">
			<aside class="panel overflow-auto border-r hairline max-lg:hidden">
				<div class="border-b hairline p-3.5">
					<h3 class="mb-2.5 text-xs font-semibold muted">Draw</h3>
					<div class="grid grid-cols-3 gap-1.5">
						<button v-for="tool in tools" :key="tool.id" class="flex flex-col items-center gap-0.5 rounded-[9px] border px-1 py-2 text-xs" :class="state.tool === tool.id ? 'border-pencil text-pencil' : 'hairline panel'" :style="state.tool === tool.id ? { background: 'var(--pencil-soft)' } : {}" :aria-pressed="state.tool === tool.id" @click="state.tool = tool.id">
							<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path :d="tool.icon" /></svg>
							{{ tool.label }}<kbd class="text-[11px] muted">{{ tool.key }}</kbd>
						</button>
					</div>
					<div class="mt-2 flex gap-1.5"><button class="btn flex-1" @click="undo">Undo</button><button class="btn flex-1" @click="clear">Clear</button></div>
					<button class="btn mt-1.5 w-full" @click="replaceSketch(sampleSketch())">Load sample sketch</button>
				</div>
				<div class="p-3.5">
					<h3 class="mb-2.5 text-xs font-semibold muted">Layers</h3>
					<ul>
						<li v-for="row in rows" :key="row.id" class="flex cursor-pointer items-center gap-2 overflow-hidden rounded-md py-1 pr-1.5 whitespace-nowrap hover:bg-[var(--hover)]" :class="state.selected === row.id ? 'text-pencil' : ''" :style="{ paddingLeft: `${6 + row.depth * 14}px`, background: state.selected === row.id ? 'var(--pencil-soft)' : undefined }" @click="state.selected = row.id; state.tool = 'select'">
							<span class="font-medium">{{ row.label }}</span><span v-if="row.note" class="truncate muted">{{ row.note }}</span>
						</li>
						<li v-if="!rows.length" class="muted">Nothing drawn yet</li>
					</ul>
				</div>
			</aside>
			<SketchBoard>
				<div class="panel absolute bottom-4 left-1/2 flex max-w-[90%] -translate-x-1/2 items-center gap-2 rounded-full border hairline px-3.5 py-1.5 font-medium shadow-lg" role="status">
					<span class="size-2 shrink-0 rounded-full" :class="status.error ? 'bg-red-600' : status.busy ? 'bg-pencil pulse-dot' : 'bg-green-600'" />
					<span class="truncate" :class="status.error ? 'text-red-600' : ''">{{ status.text }}</span>
				</div>
			</SketchBoard>
			<InspectorPanel class="max-lg:hidden" />
		</div>
		<div v-if="!design && !state.error" class="sr-only">Loading</div>
	</div>
</template>
