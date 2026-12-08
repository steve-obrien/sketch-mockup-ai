/** JSON request to this app's API. Errors carry the server's message. */
export async function api<T = unknown>(url: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
	const response = await fetch(url, {
		method: init.method ?? 'GET',
		headers: init.body === undefined ? {} : { 'Content-Type': 'application/json' },
		body: init.body === undefined ? undefined : JSON.stringify(init.body),
	});
	const data = await response.json().catch(() => null);
	if (!response.ok) throw new Error(data?.message ?? `Request failed (${response.status}).`);
	return data as T;
}

/** Reads a stream of JSON lines as they arrive. */
export async function* readLines<T>(body: ReadableStream<Uint8Array>): AsyncGenerator<T> {
	const reader = body.getReader();
	const decoder = new TextDecoder();
	let buffer = '';
	for (;;) {
		const { value, done } = await reader.read();
		if (done) break;
		buffer += decoder.decode(value, { stream: true });
		let newline;
		while ((newline = buffer.indexOf('\n')) >= 0) {
			const line = buffer.slice(0, newline).trim();
			buffer = buffer.slice(newline + 1);
			if (line) yield JSON.parse(line) as T;
		}
	}
}
