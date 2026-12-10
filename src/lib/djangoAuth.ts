const DEFAULT_API_BASE_URL =
  "https://dj-ravix-hub-api.onrender.com/api";

const API_BASE_URL = (
  import.meta.env.VITE_DJ_RAVIX_API_BASE_URL || DEFAULT_API_BASE_URL
).replace(/\/+$/, "");

export interface DjangoUser {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  is_admin: boolean;
  email_verified: boolean;
  phone_number: string;
  phone_verified: boolean;
}

export interface AdminDashboardStats {
  mixes: {
    total: number;
    published: number;
    drafts: number;
  };
  events: {
    total: number;
    published: number;
    drafts: number;
  };
  suggestions: {
    total: number;
    new: number;
    reviewed: number;
  };
  subscribers: {
    total: number;
    today: number;
    last_7_days: number;
    last_30_days: number;
  };
  traffic: {
    page_views: number;
    unique_visitors: number;
    page_views_last_7_days: number;
    unique_visitors_last_7_days: number;
    mix_plays: number;
    mix_downloads: number;
  };
  top_mixes: Array<{
    mix_id: number;
    "mix__title": string;
    plays: number;
  }>;
}

export interface AdminMix {
  id: number;
  title: string;
  category: string;
  description: string | null;
  audio_path: string;
  artwork_path: string | null;
  audio_url: string | null;
  artwork_url: string | null;
  duration_seconds: number | null;
  status: "draft" | "published";
  created_at: string;
}

export interface AdminMixWrite {
  title: string;
  category: string;
  description: string;
  audio_path?: string;
  artwork_path?: string | null;
  duration_seconds: number | null;
  status: "draft" | "published";
}

export type AdminBookingStatus =
  | "pending"
  | "confirmed"
  | "cancelled"
  | "completed";

export interface AdminBooking {
  id: number;
  name: string;
  phone: string;
  event_type: string;
  event_date: string;
  location: string;
  details: string | null;
  status: AdminBookingStatus;
  created_at: string;
}

export interface AdminAnnouncementPublishResult {
  message: string;
  recipient_count: number;
}

export type AdminEventStatus = "draft" | "published" | "cancelled";

export interface AdminEvent {
  id: number;
  title: string;
  description: string;
  event_date: string;
  event_time: string | null;
  location: string;
  status: AdminEventStatus;
  artwork_url: string | null;
  created_at: string;
}

export interface AdminEventWrite {
  title: string;
  description: string;
  event_date: string;
  event_time: string | null;
  location: string;
  status: AdminEventStatus;
}

export type AdminMessageStatus = "new" | "read" | "replied" | "resolved";

export interface AdminMessage {
  id: number;
  user: number | null;
  sender_name: string;
  sender_email: string;
  subject: string;
  message: string;
  admin_reply: string;
  status: AdminMessageStatus;
  created_at: string;
  updated_at: string;
}

export interface AdminMessageUpdate {
  status?: AdminMessageStatus;
  admin_reply?: string;
}

export type AdminSuggestionStatus =
  | "new"
  | "reviewed"
  | "accepted"
  | "rejected";

export interface AdminSuggestion {
  id: number;
  user: number;
  user_name: string | null;
  suggestion_type: string;
  title: string;
  artist: string | null;
  details: string;
  status: AdminSuggestionStatus;
  created_at: string;
}

interface TokenPair {
  access: string;
  refresh: string;
}

interface RefreshFlight {
  generation: number;
  promise: Promise<void>;
}

interface AuthResponse extends TokenPair {
  user: DjangoUser;
}

export class StaleDjangoSessionError extends Error {
  constructor() {
    super("The session changed while the request was in progress.");
    this.name = "StaleDjangoSessionError";
  }
}

export class DjangoApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "DjangoApiError";
    this.status = status;
  }
}

let tokenPair: TokenPair | null = null;
let sessionGeneration = 0;
let refreshInFlight: RefreshFlight | null = null;
const sessionExpiredListeners = new Set<(message: string) => void>();

const DEFAULT_SESSION_EXPIRED_MESSAGE =
  "Your owner session has expired. Please sign in again.";

export function subscribeSessionExpired(
  listener: (message: string) => void,
): () => void {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

function notifySessionExpired(
  message: string = DEFAULT_SESSION_EXPIRED_MESSAGE,
): void {
  for (const listener of sessionExpiredListeners) {
    try {
      listener(message);
    } catch {
      // Ignore listener errors so session cleanup still completes.
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function requireRecord(value: unknown, field: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error(`The API returned invalid data (${field}).`);
  }
  return value;
}

function requireCount(
  record: Record<string, unknown>,
  field: string,
): number {
  const value = record[field];
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new Error(`The API returned invalid dashboard statistics (${field}).`);
  }
  return value;
}

function requireString(
  record: Record<string, unknown>,
  field: string,
): string {
  const value = record[field];
  if (typeof value !== "string") {
    throw new Error(`The API returned invalid data (${field}).`);
  }
  return value;
}

function requireNullableString(
  record: Record<string, unknown>,
  field: string,
): string | null {
  const value = record[field];
  if (value !== null && typeof value !== "string") {
    throw new Error(`The API returned invalid data (${field}).`);
  }
  return value;
}

function parseAdminDashboardStats(value: unknown): AdminDashboardStats {
  const body = requireRecord(value, "response");
  const mixes = requireRecord(body.mixes, "mixes");
  const events = requireRecord(body.events, "events");
  const suggestions = requireRecord(body.suggestions, "suggestions");
  const subscribers = requireRecord(body.subscribers, "subscribers");
  const traffic = requireRecord(body.traffic, "traffic");

  if (!Array.isArray(body.top_mixes)) {
    throw new Error("The API returned invalid dashboard statistics (top_mixes).");
  }

  const top_mixes = body.top_mixes.map((value) => {
    const mix = requireRecord(value, "top_mixes");
    if (
      typeof mix.mix_id !== "number" ||
      !Number.isInteger(mix.mix_id) ||
      typeof mix["mix__title"] !== "string"
    ) {
      throw new Error("The API returned an invalid top mix.");
    }
    return {
      mix_id: mix.mix_id,
      "mix__title": mix["mix__title"],
      plays: requireCount(mix, "plays"),
    };
  });

  return {
    mixes: {
      total: requireCount(mixes, "total"),
      published: requireCount(mixes, "published"),
      drafts: requireCount(mixes, "drafts"),
    },
    events: {
      total: requireCount(events, "total"),
      published: requireCount(events, "published"),
      drafts: requireCount(events, "drafts"),
    },
    suggestions: {
      total: requireCount(suggestions, "total"),
      new: requireCount(suggestions, "new"),
      reviewed: requireCount(suggestions, "reviewed"),
    },
    subscribers: {
      total: requireCount(subscribers, "total"),
      today: requireCount(subscribers, "today"),
      last_7_days: requireCount(subscribers, "last_7_days"),
      last_30_days: requireCount(subscribers, "last_30_days"),
    },
    traffic: {
      page_views: requireCount(traffic, "page_views"),
      unique_visitors: requireCount(traffic, "unique_visitors"),
      page_views_last_7_days: requireCount(traffic, "page_views_last_7_days"),
      unique_visitors_last_7_days: requireCount(
        traffic,
        "unique_visitors_last_7_days",
      ),
      mix_plays: requireCount(traffic, "mix_plays"),
      mix_downloads: requireCount(traffic, "mix_downloads"),
    },
    top_mixes,
  };
}

function parseAdminMix(value: unknown): AdminMix {
  const mix = requireRecord(value, "mix");
  const status = mix.status;
  const duration = mix.duration_seconds;
  if (
    typeof mix.id !== "number" ||
    !Number.isInteger(mix.id) ||
    (status !== "draft" && status !== "published") ||
    (duration !== null &&
      (typeof duration !== "number" || !Number.isInteger(duration)))
  ) {
    throw new Error("The API returned invalid mix data.");
  }

  return {
    id: mix.id,
    title: requireString(mix, "title"),
    category: requireString(mix, "category"),
    description: requireNullableString(mix, "description"),
    audio_path: requireString(mix, "audio_path"),
    artwork_path: requireNullableString(mix, "artwork_path"),
    audio_url: requireNullableString(mix, "audio_url"),
    artwork_url: requireNullableString(mix, "artwork_url"),
    duration_seconds: duration,
    status,
    created_at: requireString(mix, "created_at"),
  };
}

function parseAdminMixes(value: unknown): AdminMix[] {
  if (!Array.isArray(value)) {
    throw new Error("The API returned an invalid mix list.");
  }
  return value.map(parseAdminMix);
}

function parseAdminBooking(value: unknown): AdminBooking {
  const booking = requireRecord(value, "booking");
  const status = booking.status;
  if (
    typeof booking.id !== "number" ||
    !Number.isInteger(booking.id) ||
    (status !== "pending" &&
      status !== "confirmed" &&
      status !== "cancelled" &&
      status !== "completed")
  ) {
    throw new Error("The API returned invalid booking data.");
  }

  return {
    id: booking.id,
    name: requireString(booking, "name"),
    phone: requireString(booking, "phone"),
    event_type: requireString(booking, "event_type"),
    event_date: requireString(booking, "event_date"),
    location: requireString(booking, "location"),
    details: requireNullableString(booking, "details"),
    status,
    created_at: requireString(booking, "created_at"),
  };
}

function parseAdminBookings(value: unknown): AdminBooking[] {
  if (!Array.isArray(value)) {
    throw new Error("The API returned an invalid booking list.");
  }
  return value.map(parseAdminBooking);
}

function optionalEventUrl(
  record: Record<string, unknown>,
  field: string,
): string | null {
  const value = record[field];
  return typeof value === "string" && value.trim() ? value : null;
}

function parseAdminEvent(value: unknown): AdminEvent {
  const event = requireRecord(value, "event");
  const status = event.status;
  if (
    typeof event.id !== "number" ||
    !Number.isInteger(event.id) ||
    (status !== "draft" && status !== "published" && status !== "cancelled")
  ) {
    throw new Error("The API returned invalid event data.");
  }

  return {
    id: event.id,
    title: requireString(event, "title"),
    description: requireString(event, "description"),
    event_date: requireString(event, "event_date"),
    event_time: requireNullableString(event, "event_time"),
    location: requireString(event, "location"),
    status,
    artwork_url:
      optionalEventUrl(event, "artwork_url") ??
      optionalEventUrl(event, "image_url"),
    created_at: requireString(event, "created_at"),
  };
}

function parseAdminEvents(value: unknown): AdminEvent[] {
  if (!Array.isArray(value)) {
    throw new Error("The API returned an invalid event list.");
  }
  return value.map(parseAdminEvent);
}

function parseAdminMessage(value: unknown): AdminMessage {
  const message = requireRecord(value, "message");
  const status = message.status;
  const user = message.user;
  if (
    typeof message.id !== "number" ||
    !Number.isInteger(message.id) ||
    (user !== null &&
      (typeof user !== "number" || !Number.isInteger(user))) ||
    (status !== "new" &&
      status !== "read" &&
      status !== "replied" &&
      status !== "resolved")
  ) {
    throw new Error("The API returned invalid message data.");
  }

  return {
    id: message.id,
    user,
    sender_name: requireString(message, "sender_name"),
    sender_email: requireString(message, "sender_email"),
    subject: requireString(message, "subject"),
    message: requireString(message, "message"),
    admin_reply: requireString(message, "admin_reply"),
    status,
    created_at: requireString(message, "created_at"),
    updated_at: requireString(message, "updated_at"),
  };
}

function parseAdminMessages(value: unknown): AdminMessage[] {
  if (!Array.isArray(value)) {
    throw new Error("The API returned an invalid message list.");
  }
  return value.map(parseAdminMessage);
}

function parseAdminSuggestion(value: unknown): AdminSuggestion {
  const suggestion = requireRecord(value, "suggestion");
  const status = suggestion.status;
  if (
    typeof suggestion.id !== "number" ||
    !Number.isInteger(suggestion.id) ||
    typeof suggestion.user !== "number" ||
    !Number.isInteger(suggestion.user) ||
    (status !== "new" &&
      status !== "reviewed" &&
      status !== "accepted" &&
      status !== "rejected")
  ) {
    throw new Error("The API returned invalid suggestion data.");
  }

  return {
    id: suggestion.id,
    user: suggestion.user,
    user_name: requireNullableString(suggestion, "user_name"),
    suggestion_type: requireString(suggestion, "suggestion_type"),
    title: requireString(suggestion, "title"),
    artist: requireNullableString(suggestion, "artist"),
    details: requireString(suggestion, "details"),
    status,
    created_at: requireString(suggestion, "created_at"),
  };
}

function parseAdminSuggestions(value: unknown): AdminSuggestion[] {
  if (!Array.isArray(value)) {
    throw new Error("The API returned an invalid suggestion list.");
  }
  return value.map(parseAdminSuggestion);
}

function parseAdminSuggestionStatus(
  value: unknown,
  expectedId: number,
): AdminSuggestionStatus {
  const response = requireRecord(value, "suggestion status");
  const status = response.status;
  if (
    typeof response.id !== "number" ||
    response.id !== expectedId ||
    (status !== "new" &&
      status !== "reviewed" &&
      status !== "accepted" &&
      status !== "rejected")
  ) {
    throw new Error("The API returned an invalid suggestion status response.");
  }
  return status;
}

function parseAccessTokenExpiry(access: string): number {
  const payload = access.split(".")[1];
  if (!payload) {
    throw new Error("The API returned an invalid access token.");
  }

  let claims: unknown;
  try {
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    claims = JSON.parse(
      atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")),
    ) as unknown;
  } catch {
    throw new Error("The API returned an invalid access token.");
  }

  if (
    !isRecord(claims) ||
    typeof claims.exp !== "number" ||
    !Number.isFinite(claims.exp)
  ) {
    throw new Error("The API returned an invalid access-token expiry.");
  }
  return claims.exp * 1000;
}

function parseUser(value: unknown): DjangoUser {
  if (
    !isRecord(value) ||
    typeof value.id !== "number" ||
    typeof value.email !== "string" ||
    typeof value.is_admin !== "boolean"
  ) {
    throw new Error("The API returned an invalid authenticated user.");
  }

  return {
    id: value.id,
    email: value.email,
    first_name: typeof value.first_name === "string" ? value.first_name : "",
    last_name: typeof value.last_name === "string" ? value.last_name : "",
    is_admin: value.is_admin,
    email_verified: value.email_verified === true,
    phone_number:
      typeof value.phone_number === "string" ? value.phone_number : "",
    phone_verified: value.phone_verified === true,
  };
}

function parseTokenPair(value: unknown): TokenPair {
  if (
    !isRecord(value) ||
    typeof value.access !== "string" ||
    typeof value.refresh !== "string"
  ) {
    throw new Error("The API returned an invalid token response.");
  }

  parseAccessTokenExpiry(value.access);
  return { access: value.access, refresh: value.refresh };
}

function extractFirstValidationMessage(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) {
    return value;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const nested = extractFirstValidationMessage(item);
      if (nested) {
        return nested;
      }
    }
    return null;
  }
  if (isRecord(value)) {
    for (const entry of Object.values(value)) {
      const nested = extractFirstValidationMessage(entry);
      if (nested) {
        return nested;
      }
    }
  }
  return null;
}

function getErrorMessage(value: unknown, status: number): string {
  if (isRecord(value)) {
    for (const key of ["detail", "error", "message"] as const) {
      const message = value[key];
      if (typeof message === "string" && message.trim()) {
        return message;
      }
    }
    const validationMessage = extractFirstValidationMessage(value);
    if (validationMessage) {
      return validationMessage;
    }
  }
  if (status >= 500) {
    return `The API is temporarily unavailable (HTTP ${status}). Please try again.`;
  }
  return `The API request failed (HTTP ${status}).`;
}

async function readResponse(response: Response): Promise<unknown> {
  const text = await response.text();
  let body: unknown = null;

  if (text) {
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      if (!response.ok) {
        throw new DjangoApiError(
          getErrorMessage(null, response.status),
          response.status,
        );
      }
      throw new Error("The API returned an unreadable response.");
    }
  }

  if (!response.ok) {
    throw new DjangoApiError(getErrorMessage(body, response.status), response.status);
  }

  return body;
}

const TRANSIENT_SERVER_STATUSES = new Set([502, 503, 504]);
const GET_RETRY_DELAY_MS = 450;

function isIdempotentGet(init: RequestInit): boolean {
  return (init.method ?? "GET").toUpperCase() === "GET";
}

function waitMs(delayMs: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, delayMs);
  });
}

async function fetchApi(
  path: string,
  init: RequestInit,
  generation?: number,
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }

  const maxAttempts = isIdempotentGet(init) ? 2 : 1;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await fetch(`${API_BASE_URL}${path}`, {
        ...init,
        credentials: "omit",
        headers,
      });
      if (
        attempt < maxAttempts &&
        TRANSIENT_SERVER_STATUSES.has(response.status)
      ) {
        await waitMs(GET_RETRY_DELAY_MS);
        if (generation !== undefined) {
          assertSessionGeneration(generation);
        }
        continue;
      }
      return response;
    } catch (error) {
      if (error instanceof StaleDjangoSessionError) {
        throw error;
      }
      if (error instanceof TypeError) {
        if (attempt < maxAttempts) {
          await waitMs(GET_RETRY_DELAY_MS);
          if (generation !== undefined) {
            assertSessionGeneration(generation);
          }
          continue;
        }
        throw new Error(
          "Could not reach the DJ RAVIX HUB API. Check your connection and API configuration.",
          { cause: error },
        );
      }
      throw error;
    }
  }

  throw new Error(
    "Could not reach the DJ RAVIX HUB API. Check your connection and API configuration.",
  );
}

function clearTokens(): void {
  sessionGeneration += 1;
  tokenPair = null;
  refreshInFlight = null;
}

function expireSession(
  generation: number,
  message: string = DEFAULT_SESSION_EXPIRED_MESSAGE,
): void {
  if (generation !== sessionGeneration) {
    return;
  }
  clearTokens();
  notifySessionExpired(message);
}

function isRefreshAuthFailure(error: unknown): boolean {
  return (
    error instanceof DjangoApiError &&
    (error.status === 401 || error.status === 400)
  );
}

function assertSessionGeneration(generation: number): void {
  if (generation !== sessionGeneration) {
    throw new StaleDjangoSessionError();
  }
}

async function refreshTokens(
  generation: number = sessionGeneration,
): Promise<void> {
  assertSessionGeneration(generation);

  if (refreshInFlight?.generation === generation) {
    return refreshInFlight.promise;
  }
  if (!tokenPair) {
    expireSession(generation);
    throw new DjangoApiError(DEFAULT_SESSION_EXPIRED_MESSAGE, 401);
  }

  const refresh = tokenPair.refresh;
  const promise = (async () => {
    try {
      const response = await fetchApi("/auth/refresh/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh }),
      });
      const rotatedTokens = parseTokenPair(await readResponse(response));
      assertSessionGeneration(generation);
      if (tokenPair?.refresh !== refresh) {
        throw new StaleDjangoSessionError();
      }
      tokenPair = rotatedTokens;
    } catch (error) {
      if (
        generation === sessionGeneration &&
        tokenPair?.refresh === refresh &&
        isRefreshAuthFailure(error)
      ) {
        expireSession(generation);
        throw new DjangoApiError(DEFAULT_SESSION_EXPIRED_MESSAGE, 401);
      }
      throw error;
    } finally {
      if (refreshInFlight?.generation === generation) {
        refreshInFlight = null;
      }
    }
  })();

  refreshInFlight = { generation, promise };
  return promise;
}

async function authenticatedRequest(
  path: string,
  makeInit: (tokens: TokenPair) => RequestInit,
  generation: number = sessionGeneration,
): Promise<Response> {
  assertSessionGeneration(generation);
  if (refreshInFlight?.generation === generation) {
    await refreshInFlight.promise;
    assertSessionGeneration(generation);
  }

  let currentTokens = tokenPair;
  if (!currentTokens) {
    expireSession(generation);
    throw new DjangoApiError(DEFAULT_SESSION_EXPIRED_MESSAGE, 401);
  }

  const usedAccessToken = currentTokens.access;
  let init = makeInit(currentTokens);
  let headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${usedAccessToken}`);
  let response = await fetchApi(path, { ...init, headers }, generation);
  assertSessionGeneration(generation);

  if (response.status === 401) {
    if (!tokenPair || tokenPair.access === usedAccessToken) {
      await refreshTokens(generation);
      assertSessionGeneration(generation);
    }
    currentTokens = tokenPair;
    if (!currentTokens) {
      expireSession(generation);
      throw new DjangoApiError(DEFAULT_SESSION_EXPIRED_MESSAGE, 401);
    }
    init = makeInit(currentTokens);
    headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${currentTokens.access}`);
    response = await fetchApi(path, {
      ...init,
      headers,
    }, generation);
    assertSessionGeneration(generation);

    if (response.status === 401) {
      expireSession(generation);
      throw new DjangoApiError(DEFAULT_SESSION_EXPIRED_MESSAGE, 401);
    }
  }

  return response;
}

async function getCurrentUser(
  generation: number = sessionGeneration,
): Promise<DjangoUser> {
  const response = await authenticatedRequest("/auth/me/", () => ({
    method: "GET",
  }), generation);
  const body: unknown = await readResponse(response);
  assertSessionGeneration(generation);

  if (!isRecord(body)) {
    throw new Error("The API returned an invalid current-user response.");
  }
  return parseUser(body.user);
}

function requireOwner(user: DjangoUser): DjangoUser {
  if (!user.is_admin) {
    throw new Error("This account is not authorized to access the dashboard.");
  }
  return user;
}

async function verifyOwnerPermission(generation: number): Promise<void> {
  const response = await authenticatedRequest(
    "/admin/dashboard/stats/",
    () => ({ method: "GET" }),
    generation,
  );
  await readResponse(response);
  assertSessionGeneration(generation);
}

async function adminApiRequest(
  path: string,
  init: RequestInit,
  generation: number = sessionGeneration,
): Promise<unknown> {
  const response = await authenticatedRequest(path, () => init, generation);
  const body = await readResponse(response);
  assertSessionGeneration(generation);
  return body;
}

function parseWebsiteBookingPage(
  value: unknown,
): { results: unknown[]; next: string | null; count: number | null } {
  if (Array.isArray(value)) {
    return { results: value, next: null, count: value.length };
  }

  if (
    !isRecord(value) ||
    !Array.isArray(value.results) ||
    (value.next !== null && typeof value.next !== "string") ||
    (value.count !== undefined &&
      (typeof value.count !== "number" ||
        !Number.isInteger(value.count) ||
        value.count < 0))
  ) {
    throw new Error("The API returned an invalid website bookings page.");
  }

  return {
    results: value.results,
    next: value.next,
    count: typeof value.count === "number" ? value.count : null,
  };
}

function getWebsiteBookingsNextPath(next: string): string {
  const apiBase = new URL(API_BASE_URL);
  const basePath = apiBase.pathname.replace(/\/+$/, "");
  const endpointPath = `${basePath}/admin/website-bookings/`;
  let nextUrl: URL;

  try {
    nextUrl = new URL(next, `${API_BASE_URL}/admin/website-bookings/`);
  } catch {
    throw new Error("The API returned an invalid website bookings page link.");
  }

  if (
    nextUrl.origin !== apiBase.origin ||
    nextUrl.pathname !== endpointPath ||
    nextUrl.username ||
    nextUrl.password ||
    nextUrl.hash
  ) {
    throw new Error("The API returned an invalid website bookings page link.");
  }

  return `${nextUrl.pathname.slice(basePath.length)}${nextUrl.search}`;
}

async function uploadToStorage(
  url: string,
  init: RequestInit,
  description: string,
): Promise<Response> {
  try {
    return await fetch(url, { ...init, credentials: "omit" });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(`Could not upload ${description}. Check your connection.`, {
        cause: error,
      });
    }
    throw error;
  }
}

export async function getAdminMixes(): Promise<AdminMix[]> {
  return parseAdminMixes(await adminApiRequest("/admin/mixes/", { method: "GET" }));
}

export async function createAdminMix(
  mix: AdminMixWrite,
): Promise<AdminMix> {
  return parseAdminMix(
    await adminApiRequest("/admin/mixes/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(mix),
    }),
  );
}

export async function updateAdminMix(
  id: number,
  changes: Partial<AdminMixWrite>,
): Promise<AdminMix> {
  return parseAdminMix(
    await adminApiRequest(`/admin/mixes/${id}/`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    }),
  );
}

export async function deleteAdminMix(id: number): Promise<void> {
  await adminApiRequest(`/admin/mixes/${id}/`, { method: "DELETE" });
}

export async function getAdminEvents(): Promise<AdminEvent[]> {
  return parseAdminEvents(
    await adminApiRequest("/admin/events/", { method: "GET" }),
  );
}

export async function createAdminEvent(
  eventData: AdminEventWrite,
): Promise<AdminEvent> {
  return parseAdminEvent(
    await adminApiRequest("/admin/events/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(eventData),
    }),
  );
}

export async function updateAdminEvent(
  id: number,
  changes: Partial<AdminEventWrite>,
): Promise<AdminEvent> {
  return parseAdminEvent(
    await adminApiRequest(`/admin/events/${id}/`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    }),
  );
}

export async function deleteAdminEvent(id: number): Promise<void> {
  await adminApiRequest(`/admin/events/${id}/`, { method: "DELETE" });
}

export async function publishAdminAnnouncement(
  title: string,
  message: string,
): Promise<AdminAnnouncementPublishResult> {
  const response = requireRecord(
    await adminApiRequest("/admin/announcements/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, message }),
    }),
    "announcement",
  );
  const recipientCount = response.recipient_count;
  if (
    typeof response.message !== "string" ||
    typeof recipientCount !== "number" ||
    !Number.isInteger(recipientCount) ||
    recipientCount < 0
  ) {
    throw new Error("The API returned an invalid announcement response.");
  }

  return {
    message: response.message,
    recipient_count: recipientCount,
  };
}

export async function getAdminBookings(): Promise<AdminBooking[]> {
  return parseAdminBookings(
    await adminApiRequest("/admin/bookings/", { method: "GET" }),
  );
}

export async function getAdminWebsiteBookings(): Promise<unknown[]> {
  const generation = sessionGeneration;
  const bookings: unknown[] = [];
  const requestedPaths = new Set<string>();
  let path = "/admin/website-bookings/";
  let expectedCount: number | null = null;

  while (path) {
    if (requestedPaths.has(path)) {
      throw new Error("The API returned a repeated website bookings page link.");
    }
    requestedPaths.add(path);

    const page = parseWebsiteBookingPage(
      await adminApiRequest(path, { method: "GET" }, generation),
    );
    assertSessionGeneration(generation);

    if (expectedCount !== null && page.count !== null && page.count !== expectedCount) {
      throw new Error("The API returned inconsistent website bookings pages.");
    }
    if (expectedCount === null && page.count !== null) {
      expectedCount = page.count;
    }

    bookings.push(...page.results);
    if (expectedCount !== null && bookings.length > expectedCount) {
      throw new Error("The API returned more website bookings than expected.");
    }
    path = page.next ? getWebsiteBookingsNextPath(page.next) : "";
  }

  if (expectedCount !== null && bookings.length !== expectedCount) {
    throw new Error("The API returned an incomplete website bookings list.");
  }

  assertSessionGeneration(generation);
  return bookings;
}

export async function updateAdminBookingStatus(
  id: number,
  status: AdminBookingStatus,
): Promise<AdminBookingStatus> {
  const response = requireRecord(
    await adminApiRequest(`/admin/bookings/${id}/`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    }),
    "booking status",
  );
  if (
    typeof response.id !== "number" ||
    response.id !== id ||
    (response.status !== "pending" &&
      response.status !== "confirmed" &&
      response.status !== "cancelled" &&
      response.status !== "completed")
  ) {
    throw new Error("The API returned an invalid booking status response.");
  }
  return response.status;
}

export async function getAdminMessages(): Promise<AdminMessage[]> {
  return parseAdminMessages(
    await adminApiRequest("/admin/messages/", { method: "GET" }),
  );
}

export async function getAdminMessage(id: number): Promise<AdminMessage> {
  return parseAdminMessage(
    await adminApiRequest(`/admin/messages/${id}/`, { method: "GET" }),
  );
}

export async function updateAdminMessage(
  id: number,
  changes: AdminMessageUpdate,
): Promise<AdminMessage> {
  return parseAdminMessage(
    await adminApiRequest(`/admin/messages/${id}/`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    }),
  );
}

export async function getAdminSuggestions(): Promise<AdminSuggestion[]> {
  return parseAdminSuggestions(
    await adminApiRequest("/admin/suggestions/", { method: "GET" }),
  );
}

export async function updateAdminSuggestionStatus(
  id: number,
  status: AdminSuggestionStatus,
): Promise<AdminSuggestionStatus> {
  return parseAdminSuggestionStatus(
    await adminApiRequest(`/admin/suggestions/${id}/`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    }),
    id,
  );
}

export async function uploadAdminMixAudio(file: File): Promise<string> {
  if (!file.type.trim()) {
    throw new Error("The audio file has no content type; choose a supported audio file.");
  }
  const signature = requireRecord(
    await adminApiRequest("/admin/mixes/upload-signature/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        file_type: "audio",
        file_name: file.name,
        content_type: file.type,
      }),
    }),
    "audio upload signature",
  );
  const uploadUrl = requireString(signature, "upload_url");
  const audioPath = requireString(signature, "audio_path");
  const headers = requireRecord(signature.headers, "audio upload headers");
  const contentType = requireString(headers, "Content-Type");
  const response = await uploadToStorage(
    uploadUrl,
    {
      method: "PUT",
      headers: { "Content-Type": contentType },
      body: file,
    },
    "mix audio to Tigris",
  );
  if (!response.ok) {
    await readResponse(response);
    throw new Error("The Tigris audio upload failed.");
  }
  return audioPath;
}

export async function uploadAdminMixArtwork(file: File): Promise<string> {
  const signature = requireRecord(
    await adminApiRequest("/admin/mixes/upload-signature/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ file_type: "artwork" }),
    }),
    "artwork upload signature",
  );
  const uploadUrl = requireString(signature, "upload_url");
  const fields = {
    api_key: requireString(signature, "api_key"),
    timestamp: signature.timestamp,
    signature: requireString(signature, "signature"),
    folder: requireString(signature, "folder"),
    public_id: requireString(signature, "public_id"),
  };
  if (typeof fields.timestamp !== "number") {
    throw new Error("The API returned an invalid artwork upload signature.");
  }

  const body = new FormData();
  body.append("file", file);
  body.append("api_key", fields.api_key);
  body.append("timestamp", String(fields.timestamp));
  body.append("signature", fields.signature);
  body.append("folder", fields.folder);
  body.append("public_id", fields.public_id);

  const response = await uploadToStorage(
    uploadUrl,
    { method: "POST", body },
    "mix artwork to Cloudinary",
  );
  const result = requireRecord(await readResponse(response), "Cloudinary response");
  return requireString(result, "secure_url");
}

export async function getAdminDashboardStats(
  generation: number = sessionGeneration,
): Promise<AdminDashboardStats> {
  const response = await authenticatedRequest(
    "/admin/dashboard/stats/",
    () => ({ method: "GET" }),
    generation,
  );
  const body = await readResponse(response);
  assertSessionGeneration(generation);
  return parseAdminDashboardStats(body);
}

export async function loginWithDjango(
  email: string,
  password: string,
): Promise<DjangoUser> {
  clearTokens();
  const generation = sessionGeneration;

  try {
    const response = await fetchApi("/auth/login/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
      }),
    });
    const body: unknown = await readResponse(response);
    assertSessionGeneration(generation);

    if (!isRecord(body) || !("user" in body)) {
      throw new Error("The API returned an invalid login response.");
    }

    const authResponse: AuthResponse = {
      ...parseTokenPair(body),
      user: parseUser(body.user),
    };
    tokenPair = {
      access: authResponse.access,
      refresh: authResponse.refresh,
    };

    const user = requireOwner(await getCurrentUser(generation));
    await verifyOwnerPermission(generation);
    return user;
  } catch (error) {
    if (generation === sessionGeneration) {
      clearTokens();
    }
    throw error;
  }
}

export function getDjangoSessionGeneration(): number {
  return sessionGeneration;
}

export function getAccessTokenExpiry(): number | null {
  return tokenPair ? parseAccessTokenExpiry(tokenPair.access) : null;
}

export async function refreshAndVerifyOwner(
  generation: number = sessionGeneration,
): Promise<DjangoUser> {
  await refreshTokens(generation);
  const user = requireOwner(await getCurrentUser(generation));
  await verifyOwnerPermission(generation);
  return user;
}

export async function logoutFromDjango(
  generation: number = sessionGeneration,
): Promise<void> {
  assertSessionGeneration(generation);
  if (!tokenPair) {
    return;
  }

  const response = await authenticatedRequest("/auth/logout/", (tokens) => ({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh: tokens.refresh }),
  }), generation);
  const body: unknown = await readResponse(response);
  assertSessionGeneration(generation);
  if (!isRecord(body) || typeof body.message !== "string") {
    throw new Error("The API returned an invalid logout response.");
  }
}

export function clearDjangoSession(generation?: number): boolean {
  if (generation !== undefined && generation !== sessionGeneration) {
    return false;
  }
  clearTokens();
  return true;
}
