import type { Ai } from '@db3.ai/app/ai';
import { KINDS, type SectionElement } from '../../shared/sketch';
import type { Direction } from '../../shared/directions';
import { cleanHtml } from './cleanHtml';
import { compileTailwind } from './compileTailwind';

/** What the designer AI is told every time. The sketch geometry is the contract; the look is the AI's job. */
export const SECTION_INSTRUCTIONS = `You are a senior product designer turning a rough wireframe sketch into a polished, realistic website or app mockup.

You design ONE section of a page at a time. Return only HTML (no markdown fences, no explanation).

Layout contract (very important):
- The root element is <section class="relative overflow-hidden ..."> and fills the section exactly; the host sets its size.
- Every element in "section.children" was drawn by the person. Render each one with an absolutely positioned wrapper using its box exactly:
  style="position:absolute;left:Xpx;top:Ypx;width:Wpx;height:Hpx" (coordinates are relative to the section; nested children are relative to their parent box).
- Inside each box, design freely with Tailwind classes. Content may stay inside its box; do not move or resize boxes.
- Kinds: nav = site header with logo and links; hero = big opening message; form = a real form card (its child input/button boxes are fields and the submit button); input = labelled-looking text field; button = button; image = a picture (draw it with inline SVG shapes and gradients, never <img> or external URLs); cards/card = content cards; heading/text = real headline or paragraph copy sized to its box; footer = site footer; section = content band.
- A "note" is the person's instruction for that box. Follow it closely.

Style:
- Use the design direction you are given for every colour, font and corner radius (Tailwind arbitrary values like bg-[#0c0e13], rounded-[12px], font-['Inter']).
- Write specific, believable copy for the page brief. Never lorem ipsum, never brackets or placeholders.
- Make it look like a shipped product from a top studio: clear hierarchy, generous spacing, consistent type scale.
- No <script>, no inline event handlers, no forms that submit, no external images or links. Links use href="#".`;

/** Builds the per-request input: the section, its place on the page and the chosen look. */
export function sectionPrompt(input: { brief: string; section: SectionElement; outline: string[]; direction: Direction; attempt: number }): string {
	return JSON.stringify({
		pageBrief: input.brief || 'Not given. Invent a plausible modern product that suits the layout.',
		pageOutline: input.outline.map(kind => KINDS[kind as keyof typeof KINDS] ?? kind),
		direction: input.direction,
		section: input.section,
		...(input.attempt ? { variation: `Attempt ${input.attempt + 1}: make a clearly different design choice from the obvious one, within the same direction.` } : {}),
	});
}

/**
 * Designs one section in one direction and returns safe HTML with just the CSS it uses.
 *
 * @param ai - The app's AI service; requests are tracked and rate limited by the framework.
 * @param model - Model name from config.
 */
export async function generateSection(ai: Ai, model: string, input: Parameters<typeof sectionPrompt>[0]): Promise<{ html: string; css: string }> {
	const text = await ai.generateText({
		model,
		instructions: SECTION_INSTRUCTIONS,
		input: sectionPrompt(input),
		maxOutputTokens: 8_000,
	}, { agent: 'section-designer', metadata: { kind: input.section.kind } });
	const html = cleanHtml(text);
	return { html, css: await compileTailwind(html) };
}
