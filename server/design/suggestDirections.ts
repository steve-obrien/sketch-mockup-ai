import type { Ai } from '@db3.ai/app/ai';
import { z } from 'zod';
import { DEFAULT_DIRECTIONS, directionSchema, type Direction } from '../../shared/directions';

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Asks the AI for three different looks that suit the page brief. Fonts must be Google Fonts.
 * A look with a colour that is not a plain hex value is replaced by the matching default.
 */
export async function suggestDirections(ai: Ai, model: string, brief: string): Promise<Direction[]> {
	const { data } = await ai.generateStructured({
		model,
		schemaName: 'design_directions',
		schema: z.object({ directions: z.array(directionSchema).length(3) }),
		instructions: 'You are an art director. Suggest three clearly different visual directions for a website or app. Each has a short name, a one-sentence mood, seven hex colours (#rrggbb) with readable contrast between text and background and between onAccent and accent, two Google Fonts and a corner radius in px. Red is only for errors, never the accent.',
		input: `Page brief: ${brief}`,
		maxOutputTokens: 1_500,
	}, { agent: 'art-director' });
	return data.directions.map((direction, index) => Object.values(direction.colors).every(color => HEX.test(color)) ? direction : DEFAULT_DIRECTIONS[index]);
}
