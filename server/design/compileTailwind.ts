import { compile } from '@tailwindcss/node';
import { classNames } from './cleanHtml';

/**
 * Builds the CSS for one section's Tailwind classes on the server, so the mockup frame
 * needs no scripts. A fresh compiler per call keeps each section's CSS to what it uses.
 */
export async function compileTailwind(html: string): Promise<string> {
	const compiler = await compile('@import "tailwindcss";', { base: import.meta.dirname, onDependency() {} });
	return compiler.build(classNames(html));
}
