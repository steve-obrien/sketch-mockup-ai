import { z } from 'zod';

/**
 * A design direction is one look for the whole page. Every section of version N uses
 * direction N, so the arrows flip the whole page between looks that hang together.
 */
export const directionSchema = z.object({
	name: z.string().min(1).max(40),
	mood: z.string().min(1).max(240),
	colors: z.object({
		background: z.string(),
		surface: z.string(),
		text: z.string(),
		muted: z.string(),
		accent: z.string(),
		onAccent: z.string(),
		border: z.string(),
	}),
	headingFont: z.string().min(1).max(60),
	bodyFont: z.string().min(1).max(60),
	radius: z.string().max(20),
});
export type Direction = z.infer<typeof directionSchema>;

/** Starting looks, used until the page brief gives the AI enough to suggest its own. */
export const DEFAULT_DIRECTIONS: Direction[] = [
	{
		name: 'Clean', mood: 'Bright, calm and precise. Lots of white space, crisp blue accent, soft shadows.',
		colors: { background: '#ffffff', surface: '#f5f7fa', text: '#0f172a', muted: '#5b6678', accent: '#2563eb', onAccent: '#ffffff', border: '#e3e8ef' },
		headingFont: 'Inter', bodyFont: 'Inter', radius: '12px',
	},
	{
		name: 'Night', mood: 'Dark and confident, glowing highlights, large rounded shapes, product-launch energy.',
		colors: { background: '#0c0e13', surface: '#161b25', text: '#f2f4f8', muted: '#98a2b3', accent: '#8ab4ff', onAccent: '#0c0e13', border: '#252b37' },
		headingFont: 'Space Grotesk', bodyFont: 'Inter', radius: '18px',
	},
	{
		name: 'Editorial', mood: 'Warm paper tones, serif headlines, sharp corners, magazine-like rhythm.',
		colors: { background: '#faf8f4', surface: '#f1ede5', text: '#1d1a16', muted: '#6d665c', accent: '#1f5f52', onAccent: '#ffffff', border: '#e4ddd1' },
		headingFont: 'Fraunces', bodyFont: 'Inter', radius: '3px',
	},
];

/** Google Fonts stylesheet for a direction's two fonts. */
export function fontsHref(direction: Direction): string {
	const families = [...new Set([direction.headingFont, direction.bodyFont])]
		.map(font => `family=${encodeURIComponent(font).replace(/%20/g, '+')}:wght@400;500;600;700`);
	return `https://fonts.googleapis.com/css2?${families.join('&')}&display=swap`;
}
