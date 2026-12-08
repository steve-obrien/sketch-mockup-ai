import { describe, expect, it } from 'vitest';
import { classNames, cleanHtml } from '../server/design/cleanHtml';
import { compileTailwind } from '../server/design/compileTailwind';

describe('generated markup', () => {
	it('keeps the section and drops scripts, handlers, images and javascript links', () => {
		const html = cleanHtml('```html\nSure! <section class="p-4"><script>alert(1)</script><a href="javascript:alert(1)" onclick="x()">Go</a><img src="https://x/y.png"></section> done\n```');
		expect(html).toBe('<section class="p-4"><a href="#">Go</a></section>');
	});

	it('builds CSS only for the classes the section uses, including arbitrary values', async () => {
		const html = '<section class="bg-[#0c0e13] rounded-[18px] font-[\'Space_Grotesk\'] md:flex"></section>';
		expect(classNames(html)).toEqual(['bg-[#0c0e13]', 'rounded-[18px]', "font-['Space_Grotesk']", 'md:flex']);
		const css = await compileTailwind(html);
		expect(css).toContain('#0c0e13');
		expect(css).toContain('border-radius: 18px');
		expect(css).not.toContain('.grid');
	});
});
