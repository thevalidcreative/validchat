export class RequestError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, init: { method?: string; json?: unknown; file?: File } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method: init.method ?? (init.json !== undefined || init.file ? "POST" : "GET"),
      body: init.file ?? (init.json !== undefined ? JSON.stringify(init.json) : undefined),
    });
  } catch {
    throw new RequestError(0, "Can't reach the server. Check your connection.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // A full page load also clears customer data from memory.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (res.status === 401 && data.code === "unauthenticated") window.location.assign("/login");
    throw new RequestError(res.status, data.error ?? `The server answered ${res.status}.`, data.code);
  }
  return data as T;
}
