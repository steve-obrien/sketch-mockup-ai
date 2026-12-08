import { ActiveRecord } from '@db3.ai/app/db';
import type { Shape } from '../../shared/sketch';
import type { Direction } from '../../shared/directions';
import type { SectionVersions } from '../../shared/design';

/**
 * One sketch and everything the AI made from it. The database is the source of truth:
 * a page refresh reloads the strokes, the chosen version and every generated section.
 */
export class Design extends ActiveRecord.define({
	table: 'designs',
	requestFillable: ['name', 'brief', 'sketch', 'directions', 'version', 'sections'],

	/** Defines validation, logical names and storage in one place. */
	fields(field) {
		return {
			id: field.ulid(),
			name: field.string({ required: true, maxLength: 120 }),
			brief: field.text({ maxLength: 2_000 }),
			/** Shapes as drawn: [{ id, type, rect, pts, desc, kind }]. */
			sketch: field.json<Shape[]>(),
			/** The three looks the version arrows flip between. */
			directions: field.json<Direction[]>(),
			version: field.integer({ default: 0 }),
			/** Generated HTML and CSS per section and version, keyed by root shape id. */
			sections: field.json<Record<string, SectionVersions>>(),
			createdAt: field.timestamp({ column: 'created_at', auto: 'create' }),
			updatedAt: field.timestamp({ column: 'updated_at', auto: 'update' }),
		};
	},
}) {}
