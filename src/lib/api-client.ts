export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
}

export async function apiFetch<T>(
  url: string,
  init?: RequestInit & { timeoutMs?: number }
): Promise<ApiResult<T>> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), init?.timeoutMs ?? 15_000);
  try {
    const res = await fetch(url, {
      ...init,
      cache: "no-store",
      signal: controller.signal,
      headers: {
        ...(init?.body && !(init.body instanceof FormData)
          ? { "Content-Type": "application/json" }
          : {}),
        ...(init?.headers ?? {}),
      },
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: null,
        error:
          (json as { error?: string } | null)?.error ??
          `Yêu cầu thất bại (HTTP ${res.status})`,
      };
    }
    return { ok: true, status: res.status, data: json as T, error: null };
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === "AbortError";
    return {
      ok: false,
      status: 0,
      data: null,
      error: isAbort ? "Yêu cầu quá thời gian chờ" : "Lỗi kết nối máy chủ",
    };
  } finally {
    clearTimeout(timeout);
  }
}
