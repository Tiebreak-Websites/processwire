/**
 * Shared helpers of the Basecoat UI components (src/components/basecoatui/).
 */

/** A unique id for one render: uid("tabs") → "tabs-k3j9x2". Pass your own `id` when another element must reference it. */
export function uid(prefix: string): string {
	return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}
