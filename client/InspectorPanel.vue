<script setup lang="ts">
import { computed } from 'vue';
import { KINDS, rootOf, type Kind } from '../shared/sketch';
import { useDesign } from './designStore';

/** Right-hand panel: the page brief when nothing is selected, or what the AI sees in the selected box. */
const { shapes, state, layout, directions, version, updateShape, removeShape, tryAnother, setBrief, suggestLooks } = useDesign();

const shape = computed(() => shapes.value.find(item => item.id === state.selected) ?? null);
const node = computed(() => state.selected === null ? null : layout.value.nodes.get(state.selected) ?? null);
const sees = computed(() => !node.value ? '' : node.value.kind === 'cross' ? 'half of an image cross' : KINDS[node.value.kind]);
const kinds = Object.entries(KINDS) as [Kind, string][];
</script>

<template>
	<aside class="panel overflow-auto border-l hairline">
		<template v-if="shape && node">
			<div class="border-b hairline p-4">
				<h3 class="mb-3 text-xs font-semibold muted">Selected</h3>
				<div class="flex items-center gap-2 rounded-lg p-2.5 font-semibold text-pencil" style="background: var(--pencil-soft)">AI sees: {{ sees }}</div>
				<label class="mt-3 mb-1 block text-xs muted" for="kind">Treat it as</label>
				<select id="kind" class="field" :value="shape.kind" @change="updateShape(shape.id, { kind: ($event.target as HTMLSelectElement).value as Kind | '' })">
					<option value="">Let the AI decide</option>
					<option v-for="[value, label] in kinds" :key="value" :value="value">{{ label }}</option>
				</select>
				<label class="mt-3 mb-1 block text-xs muted" for="desc">Describe it for the AI</label>
				<textarea id="desc" class="field min-h-20 resize-y" placeholder="e.g. signup for a yoga studio, ask for name and phone" :value="shape.desc" @change="updateShape(shape.id, { desc: ($event.target as HTMLTextAreaElement).value })" />
				<p class="mt-2 text-xs muted">Notes show on the sketch and lead the design. They apply when you leave the box.</p>
				<button class="btn btn-primary mt-3 w-full" @click="tryAnother(rootOf(node).shape.id)">Try another version of this section</button>
				<button class="btn mt-2 w-full" @click="removeShape(shape.id)">Delete</button>
			</div>
		</template>
		<template v-else>
			<div class="border-b hairline p-4">
				<h3 class="mb-2 text-xs font-semibold muted">Page</h3>
				<label class="mb-1 block text-xs muted" for="brief">What is this site or app?</label>
				<textarea id="brief" class="field min-h-20 resize-y" placeholder="e.g. booking site for a yoga studio" :value="state.brief" @change="setBrief(($event.target as HTMLTextAreaElement).value)" />
				<button class="btn btn-primary mt-2 w-full" :disabled="state.suggesting || !state.brief.trim()" @click="suggestLooks">{{ state.suggesting ? 'Choosing looks…' : 'Suggest looks for this brief' }}</button>
				<p class="mt-2 text-xs muted">The brief leads the words and pictures. Suggesting looks swaps the three versions for ones that suit it.</p>
			</div>
			<div class="border-b hairline p-4">
				<h3 class="mb-2 text-xs font-semibold muted">Looks</h3>
				<ol class="space-y-2">
					<li v-for="(look, index) in directions" :key="look.name" class="flex items-start gap-2" :class="index === version ? '' : 'opacity-60'">
						<span class="mt-0.5 flex shrink-0 overflow-hidden rounded border hairline">
							<i v-for="color in [look.colors.background, look.colors.surface, look.colors.accent, look.colors.text]" :key="color" class="block h-4 w-3" :style="{ background: color }" />
						</span>
						<span><b class="font-semibold">{{ look.name }}</b> <span class="muted">{{ look.mood }}</span></span>
					</li>
				</ol>
			</div>
			<div class="p-4">
				<h3 class="mb-2 text-xs font-semibold muted">How to sketch</h3>
				<dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[12.5px] muted">
					<dt><span class="chip">Box</span></dt><dd>a section, card or field</dd>
					<dt><span class="chip">X in a box</span></dt><dd>an image</dd>
					<dt><span class="chip">Squiggle</span></dt><dd>text; a tall one is a heading</dd>
					<dt><span class="chip">Thin boxes</span></dt><dd>two or more inside a box make a form</dd>
					<dt><span class="chip">P B V</span></dt><dd>pencil, box, select</dd>
					<dt><span class="chip">S</span></dt><dd>sketch, both, design</dd>
					<dt><span class="chip">← →</span></dt><dd>switch look</dd>
					<dt><span class="chip">⌘Z</span></dt><dd>undo</dd>
				</dl>
			</div>
		</template>
	</aside>
</template>
