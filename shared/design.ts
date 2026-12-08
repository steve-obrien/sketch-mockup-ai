import type { Direction } from './directions';
import type { SectionElement, Shape } from './sketch';

/** One generated look for one section. */
export interface SectionVersion { html: string; css: string }

/**
 * Everything generated for one section. `key` is the layout it was made from, so the
 * client knows when a section is out of date. `versions[n]` uses direction n.
 */
export interface SectionVersions { key: string; versions: (SectionVersion | null)[] }

/** The saved design as the browser sees it. */
export interface DesignData {
	id: string;
	name: string;
	brief: string;
	sketch: Shape[];
	directions: Direction[];
	version: number;
	sections: Record<string, SectionVersions>;
}

/** Ask the AI to design one section in one look. */
export interface GenerateRequest {
	sectionId: number;
	section: SectionElement;
	/** Kinds of the other sections, top to bottom, so copy and rhythm fit the page. */
	outline: string[];
	/** Which direction (version) to design. */
	version: number;
	/** Bumped by "Try another version" so the AI does something different. */
	attempt: number;
}

/** One line of the generation stream. */
export type GenerateEvent =
	| { type: 'section'; sectionId: number; version: number; key: string; html: string; css: string }
	| { type: 'error'; sectionId: number; version: number; message: string }
	| { type: 'done' };
