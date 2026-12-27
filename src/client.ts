import type { AppConfig } from "./config.js";
import { parseTorrentDetail, parseTorrentsPage } from "./parser.js";
import type {
  FetchAllParams,
  ListTorrentsParams,
  PaginationInfo,
  TorrentDetail,
  TorrentListResult,
  TorrentSummary,
} from "./types.js";

const HARD_MAX_PAGES = 100;
const MIN_POLITE_DELAY_MS = 300;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function looksLikeLoginPage(html: string, finalUrl: string): boolean {
  if (/\/login(\.php|\b)/i.test(finalUrl)) return true;
  if (/<form[^>]+takelogin\.php/i.test(html)) return true;
  if (/name=["']password["']/i.test(html) && !/table[^>]+class=["'][^"']*torrents/i.test(html)) {
    return true;
  }
  return false;
}

export class TjuptClient {
  private lastRequestAt = 0;

  constructor(private readonly config: AppConfig) {}

  buildTorrentsUrl(params: ListTorrentsParams = {}): string {
    const url = new URL("/torrents.php", `${this.config.baseUrl}/`);
    const sp = url.searchParams;

    if (params.search) sp.set("search", params.search);
    if (params.searchArea !== undefined) sp.set("search_area", String(params.searchArea));
    if (params.searchMode !== undefined) sp.set("search_mode", String(params.searchMode));
    if (params.categories && params.categories.length > 0) {
      for (const cat of params.categories) {
        sp.append("cat[]", String(cat));
      }
    }
    if (params.includeDead !== undefined) sp.set("incldead", String(params.includeDead));
    if (params.includeBookmarked !== undefined) sp.set("inclbookmarked", String(params.includeBookmarked));
    if (params.spState !== undefined) sp.set("spstate", String(params.spState));
    if (params.pickType !== undefined) sp.set("picktype", String(params.pickType));
    if (params.keepSeed !== undefined) sp.set("keepseed", String(params.keepSeed));
    if (params.sort !== undefined) sp.set("sort", String(params.sort));
    if (params.order) sp.set("type", params.order);
    if (params.page !== undefined) sp.set("page", String(Math.max(0, Math.floor(params.page))));

    return url.toString();
  }

  private async throttle(overrideDelayMs?: number): Promise<void> {
    const minDelay = Math.max(
      MIN_POLITE_DELAY_MS,
      overrideDelayMs ?? this.config.minDelayMs,
    );
    const elapsed = Date.now() - this.lastRequestAt;
    if (this.lastRequestAt > 0 && elapsed < minDelay) {
      await sleep(minDelay - elapsed);
    }
    this.lastRequestAt = Date.now();
  }

  private async fetchHtml(url: string, delayMs?: number): Promise<string> {
    await this.throttle(delayMs);

    const headers: Record<string, string> = {
      "User-Agent": this.config.userAgent,
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    };
    if (this.config.cookie) {
      headers.Cookie = this.config.cookie;
    }
    if (this.config.apiKey) {
      headers.Authorization = `Bearer ${this.config.apiKey}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

    try {
      const res = await fetch(url, {
        method: "GET",
        headers,
        redirect: "follow",
        signal: controller.signal,
      });

      const html = await res.text();
      if (!res.ok) {
        throw new Error(`TJUPT HTTP ${res.status} ${res.statusText} for ${url}`);
      }
      if (looksLikeLoginPage(html, res.url)) {
        throw new Error(
          "TJUPT redirected to login page. Set TJUPT_COOKIE (from your logged-in browser session) or TJUPT_API_KEY / TJUPT_TOKEN_FILE.",
        );
      }
      return html;
    } finally {
      clearTimeout(timer);
    }
  }

  async listTorrents(params: ListTorrentsParams = {}): Promise<TorrentListResult> {
    const page = Math.max(0, Math.floor(params.page ?? 0));
    const url = this.buildTorrentsUrl({ ...params, page });
    const html = await this.fetchHtml(url);
    const parsed = parseTorrentsPage(html, this.config.baseUrl, page);
    return { ...parsed, url };
  }

  async fetchAllTorrents(params: FetchAllParams = {}): Promise<{
    items: TorrentSummary[];
    pagesFetched: number;
    pagination: PaginationInfo;
    stoppedReason: string;
  }> {
    const startPage = Math.max(0, Math.floor(params.startPage ?? params.page ?? 0));
    const maxPages = Math.min(HARD_MAX_PAGES, Math.max(1, Math.floor(params.maxPages ?? 5)));
    const delayMs = Math.max(MIN_POLITE_DELAY_MS, params.delayMs ?? this.config.minDelayMs);
    const maxItems = params.maxItems !== undefined && params.maxItems > 0
      ? Math.floor(params.maxItems)
      : undefined;

    const collected: TorrentSummary[] = [];
    const seenIds = new Set<string>();
    let pagesFetched = 0;
    let lastPagination: PaginationInfo = {
      currentPage: startPage,
      totalPages: startPage + 1,
      totalResults: null,
      pageSize: 100,
      hasNextPage: false,
      hasPrevPage: startPage > 0,
    };
    let stoppedReason = "max_pages_reached";

    for (let offset = 0; offset < maxPages; offset++) {
      const page = startPage + offset;
      const url = this.buildTorrentsUrl({ ...params, page });
      const html = await this.fetchHtml(url, offset === 0 ? 0 : delayMs);
      const result = parseTorrentsPage(html, this.config.baseUrl, page);

      pagesFetched += 1;
      lastPagination = result.pagination;

      for (const item of result.items) {
        if (seenIds.has(item.id)) continue;
        seenIds.add(item.id);
        collected.push(item);
        if (maxItems !== undefined && collected.length >= maxItems) {
          return {
            items: collected,
            pagesFetched,
            pagination: lastPagination,
            stoppedReason: "max_items_reached",
          };
        }
      }

      if (!result.pagination.hasNextPage || result.items.length === 0) {
        stoppedReason = result.items.length === 0 ? "empty_page" : "no_next_page";
        break;
      }
    }

    return {
      items: collected,
      pagesFetched,
      pagination: lastPagination,
      stoppedReason,
    };
  }

  async getTorrentDetails(id: string): Promise<TorrentDetail> {
    const cleanId = id.trim();
    if (!/^\d+$/.test(cleanId)) {
      throw new Error(`Invalid torrent ID: "${id}" (expected numeric ID)`);
    }
    const url = new URL(`/details.php?id=${cleanId}`, `${this.config.baseUrl}/`).toString();
    const html = await this.fetchHtml(url);
    return parseTorrentDetail(html, cleanId, this.config.baseUrl);
  }

  getDownloadUrl(id: string, includePasskey = false): string {
    const cleanId = id.trim();
    if (!/^\d+$/.test(cleanId)) {
      throw new Error(`Invalid torrent ID: "${id}" (expected numeric ID)`);
    }
    const url = new URL(`/download.php?id=${cleanId}`, `${this.config.baseUrl}/`);
    if (includePasskey && this.config.passkey) {
      url.searchParams.set("passkey", this.config.passkey);
    }
    return url.toString();
  }
}
