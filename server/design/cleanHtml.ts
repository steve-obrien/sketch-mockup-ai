/**
 * Keeps only markup that is safe to show. Mockups also render in a sandboxed frame with
 * scripts off, so this is a second lock, and it keeps saved designs free of junk.
 */
export function cleanHtml(text: string): string {
	let html = text.trim().replace(/^```(?:html)?\s*/i, '').replace(/```\s*$/, '').trim();
	const start = html.search(/<section[\s>]/i);
	const end = html.toLowerCase().lastIndexOf('</section>');
	if (start >= 0 && end > start) html = html.slice(start, end + '</section>'.length);
	return html
		.replace(/<(script|iframe|object|style|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, '')
		.replace(/<\/?(script|iframe|object|embed|link|meta|base|style|noscript|template)\b[^>]*>/gi, '')
		.replace(/\s(on[a-z]+)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
		.replace(/\s(href|src|action|formaction|xlink:href)\s*=\s*("\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, ' $1="#"')
		.replace(/<img\b[^>]*>/gi, '');
}

/** Every class name used in the markup, for Tailwind to build CSS from. */
export function classNames(html: string): string[] {
	const names = new Set<string>();
	for (const match of html.matchAll(/\sclass\s*=\s*("([^"]*)"|'([^']*)')/gi)) {
		for (const name of (match[2] ?? match[3] ?? '').split(/\s+/)) if (name) names.add(name.replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"'));
	}
	return [...names];
}
