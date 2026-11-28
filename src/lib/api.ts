export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Broadcast request activity so the shared wheel can cover every call. */
async function trackRequest<T>(task: () => Promise<T>): Promise<T> {
  if (typeof window === "undefined") return task();

  window.dispatchEvent(new Event("mc:request-start"));
  try {
    return await task();
  } finally {
    window.dispatchEvent(new Event("mc:request-end"));
  }
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const requestHeaders = new Headers(options.headers ?? {});

  if (
    !(options.body instanceof FormData) &&
    !(options.body instanceof URLSearchParams) &&
    !requestHeaders.has("Content-Type")
  ) {
    requestHeaders.set("Content-Type", "application/json");
  }

  const signal =
    options.signal ??
    (typeof AbortSignal !== "undefined" &&
    typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(25_000)
      : undefined);

  // The static shell keeps its signed token in the tab's sessionStorage.
  // Mirror that contract here so protected Next.js pages authenticate through
  // the BFF instead of relying on an ambient cookie.
  if (typeof window !== "undefined") {
    requestHeaders.set("X-Medichannel-Tab", "1");
    if (!requestHeaders.has("Authorization")) {
      const tabToken = window.sessionStorage.getItem("mc_tab_token");
      if (tabToken) {
        requestHeaders.set("Authorization", `Bearer ${tabToken}`);
      }
    }
  }

  const response = await trackRequest(() =>
    fetch(`/api/backend/${endpoint.replace(/^\/+/, "")}`, {
      ...options,
      credentials: "same-origin",
      headers: requestHeaders,
      cache: "no-store",
      signal,
    })
  );

  if (!response.ok) {
    const text = await response.text();

    if (!text) {
      throw new ApiError(`Request failed: ${response.status}`, response.status);
    }

    let message = text;
    try {
      const parsed = JSON.parse(text) as { message?: string };
      message = parsed.message || text;
    } catch {
      // Preserve a non-JSON backend response as-is.
    }
    throw new ApiError(message, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();

  if (!text) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    return JSON.parse(text) as T;
  }

  return text as unknown as T;
}
