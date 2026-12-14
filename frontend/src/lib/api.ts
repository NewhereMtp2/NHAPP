// Thin fetch wrapper. Sends the API version header (ADR-034) and surfaces RFC 9457
// Problem Details uniformly (ADR-035) so the UI can render errors behind one boundary.
// Attaches the GoTrue session bearer token when present (ADR-039).

import { currentAccessToken } from "@/lib/auth-client";

const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:8000";
const API_VERSION = import.meta.env.VITE_API_VERSION ?? "1";

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  code: string;
  detail?: string;
  [key: string]: unknown;
}

export class ApiError extends Error {
  constructor(public readonly problem: ProblemDetails) {
    super(problem.detail ?? problem.title);
    this.name = "ApiError";
  }
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("X-API-Version", API_VERSION);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (!headers.has("Authorization")) {
    const token = await currentAccessToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }

  const resp = await fetch(`${API_BASE}${path}`, { ...init, headers });

  if (!resp.ok) {
    const contentType = resp.headers.get("content-type") ?? "";
    if (contentType.includes("application/problem+json")) {
      throw new ApiError((await resp.json()) as ProblemDetails);
    }
    throw new ApiError({
      type: "about:blank",
      title: "Request failed",
      status: resp.status,
      code: "http_error",
    });
  }

  if (resp.status === 204) return undefined as T;
  return (await resp.json()) as T;
}

/** Download a file the API generates (CSV/PDF exports, ADR-103): same auth + error handling as
 * `apiFetch`, then hands the bytes to the browser as a download. */
export async function apiDownload(path: string): Promise<void> {
  const headers = new Headers({ "X-API-Version": API_VERSION });
  const token = await currentAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const resp = await fetch(`${API_BASE}${path}`, { headers });
  if (!resp.ok) {
    const contentType = resp.headers.get("content-type") ?? "";
    if (contentType.includes("application/problem+json"))
      throw new ApiError((await resp.json()) as ProblemDetails);
    throw new ApiError({
      type: "about:blank",
      title: "Request failed",
      status: resp.status,
      code: "http_error",
    });
  }
  const disposition = resp.headers.get("content-disposition") ?? "";
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? "export";
  const url = URL.createObjectURL(await resp.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
