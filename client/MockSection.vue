<script setup lang="ts">
import { computed } from 'vue';
import type { Rect } from '../shared/sketch';
import type { SectionVersion } from '../shared/design';
import { fontsHref, type Direction } from '../shared/directions';

/**
 * One AI-designed section, drawn exactly where its box was sketched. It runs in a sandboxed
 * frame with scripts off, so generated markup can never touch the editor.
 */
const props = defineProps<{ rect: Rect; design: SectionVersion | null; direction: Direction | undefined; busy: boolean }>();

const doc = computed(() => {
	if (!props.design || !props.direction) return '';
	const { colors, bodyFont } = props.direction;
	return `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${fontsHref(props.direction)}"><style>${props.design.css}
html,body{margin:0;height:100%;overflow:hidden;background:transparent;color:${colors.text};font-family:'${bodyFont}',system-ui,sans-serif}
body>section{width:100%;height:100%}</style></head><body>${props.design.html}</body></html>`;
});
</script>

<template>
	<div class="absolute" :style="{ left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.w}px`, height: `${rect.h}px` }">
		<Transition enter-from-class="opacity-0" enter-active-class="transition-opacity duration-300" leave-to-class="opacity-0" leave-active-class="transition-opacity duration-200 absolute inset-0">
			<iframe v-if="doc" :key="doc.length + (design?.html.slice(0, 64) ?? '')" :srcdoc="doc" sandbox="" title="Section mockup" class="absolute inset-0 h-full w-full border-0 pointer-events-none" />
		</Transition>
		<div v-if="busy" class="shimmer absolute inset-0 rounded-[inherit]" :class="design ? 'opacity-70' : ''" :style="design ? {} : { backgroundColor: 'rgb(127 127 127 / 0.12)' }" />
	</div>
</template>
