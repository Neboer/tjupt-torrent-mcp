import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { TjuptClient } from "./client.js";
import { loadConfig } from "./config.js";
import {
  TJUPT_CATEGORIES,
  type FetchAllParams,
  type ListTorrentsParams,
} from "./types.js";

type ToolResult = {
  content: Array<{ type: "text"; text: string }>;
  isError?: boolean;
};

function jsonResult(value: unknown): ToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
  };
}

function errorResult(toolName: string, error: unknown): ToolResult {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[tjupt-torrent-mcp] ${toolName} failed: ${message}`);
  return {
    isError: true,
    content: [{ type: "text", text: `Error: ${message}` }],
  };
}

function compact<T extends object>(value: T): T {
  const result: Record<string, unknown> = {};
  for (const [key, entryValue] of Object.entries(value)) {
    if (entryValue !== undefined) result[key] = entryValue;
  }
  return result as T;
}

const pageSchema = z
  .number()
  .int()
  .min(1)
  .optional()
  .describe("1-based page number (default: 1).");
const searchAreaSchema = z
  .number()
  .int()
  .min(0)
  .optional()
  .describe("NexusPHP search area (0 = title, 1 = description, 2 = both).");
const searchModeSchema = z
  .number()
  .int()
  .min(0)
  .optional()
  .describe("NexusPHP search mode (0 = AND, 1 = OR, 2 = exact).");
const categoriesSchema = z
  .array(z.number().int().min(1))
  .optional()
  .describe("Category IDs to include (see list_categories; TJUPT uses 401-411).");
const sortSchema = z
  .number()
  .int()
  .min(1)
  .optional()
  .describe("NexusPHP sort field index.");
const orderSchema = z
  .enum(["asc", "desc"])
  .optional()
  .describe("Sort direction: asc or desc.");
const torrentIdSchema = z
  .union([z.string().min(1), z.number().int().positive()])
  .describe("Numeric TJUPT torrent ID (from details.php?id=...).");

const listTorrentsShape = {
  page: pageSchema,
  search: z.string().min(1).optional().describe("Keyword search text."),
  searchArea: searchAreaSchema,
  searchMode: searchModeSchema,
  categories: categoriesSchema,
  includeDead: z
    .number()
    .int()
    .min(0)
    .max(2)
    .optional()
    .describe("Dead torrent filter: 0 = alive only, 1 = include dead, 2 = dead only."),
  includeBookmarked: z
    .number()
    .int()
    .min(0)
    .max(2)
    .optional()
    .describe("Bookmark filter: 0 = all, 1 = bookmarked only, 2 = not bookmarked."),
  spState: z
    .number()
    .int()
    .min(0)
    .optional()
    .describe("Special promotion state filter."),
  pickType: z
    .number()
    .int()
    .min(0)
    .optional()
    .describe("Pick type filter."),
  keepSeed: z
    .number()
    .int()
    .min(0)
    .optional()
    .describe("Keep-seed filter."),
  sort: sortSchema,
  order: orderSchema,
};

const fetchAllShape = {
  ...listTorrentsShape,
  startPage: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe("First page to fetch (default: 1)."),
  maxPages: z
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe("Maximum pages to fetch (default: 5, hard cap: 100)."),
  delayMs: z
    .number()
    .int()
    .min(300)
    .optional()
    .describe(
      "Delay between page requests in milliseconds (minimum 300; default: TJUPT_MIN_DELAY_MS or 1200).",
    ),
  maxItems: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe("Stop once this many unique torrents have been collected."),
};

const searchShape = {
  query: z.string().min(1).describe("Keyword search text."),
  page: pageSchema,
  searchArea: searchAreaSchema,
  searchMode: searchModeSchema,
  categories: categoriesSchema,
  sort: sortSchema,
  order: orderSchema,
};

type RawListArgs = {
  page?: number;
  search?: string;
  searchArea?: number;
  searchMode?: number;
  categories?: number[];
  includeDead?: number;
  includeBookmarked?: number;
  spState?: number;
  pickType?: number;
  keepSeed?: number;
  sort?: number;
  order?: "asc" | "desc";
};

function toListParams(args: RawListArgs): ListTorrentsParams {
  return compact<ListTorrentsParams>({
    page: args.page,
    search: args.search,
    searchArea: args.searchArea,
    searchMode: args.searchMode,
    categories: args.categories,
    includeDead: args.includeDead,
    includeBookmarked: args.includeBookmarked,
    spState: args.spState,
    pickType: args.pickType,
    keepSeed: args.keepSeed,
    sort: args.sort,
    order: args.order,
  });
}

function registerTools(server: McpServer, client: TjuptClient): void {
  server.tool(
    "list_torrents",
    "List torrents on TJUPT for a single page, with optional keyword search, category filters, and sorting. Returns torrent summaries, pagination metadata, and the resolved request URL.",
    listTorrentsShape,
    async (args) => {
      try {
        const result = await client.listTorrents(toListParams(args));
        return jsonResult(result);
      } catch (error) {
        return errorResult("list_torrents", error);
      }
    },
  );

  server.tool(
    "fetch_all_torrents",
    "Fetch multiple pages of TJUPT torrent listings sequentially with polite throttling. Deduplicates torrents across pages and stops on maxPages, maxItems, the last page, or an empty page.",
    fetchAllShape,
    async (args) => {
      try {
        const params = compact<FetchAllParams>({
          ...toListParams(args),
          startPage: args.startPage,
          maxPages: args.maxPages,
          delayMs: args.delayMs,
          maxItems: args.maxItems,
        });
        const result = await client.fetchAllTorrents(params);
        return jsonResult(result);
      } catch (error) {
        return errorResult("fetch_all_torrents", error);
      }
    },
  );

  server.tool(
    "search_torrents",
    "Search TJUPT torrents by keyword and return one page of matching torrent summaries with pagination metadata.",
    searchShape,
    async (args) => {
      try {
        const params = toListParams({
          page: args.page,
          search: args.query,
          searchArea: args.searchArea,
          searchMode: args.searchMode,
          categories: args.categories,
          sort: args.sort,
          order: args.order,
        });
        const result = await client.listTorrents(params);
        return jsonResult(result);
      } catch (error) {
        return errorResult("search_torrents", error);
      }
    },
  );

  server.tool(
    "get_torrent_details",
    "Fetch a TJUPT torrent detail page by numeric ID. Returns title, subtitle, info hash, size, category, seeder/leecher/snatch counts, upload time, uploader, description text, and URLs.",
    { id: torrentIdSchema },
    async (args) => {
      try {
        const detail = await client.getTorrentDetails(String(args.id));
        return jsonResult(detail);
      } catch (error) {
        return errorResult("get_torrent_details", error);
      }
    },
  );

  server.tool(
    "get_download_url",
    "Build a direct TJUPT download URL for a torrent. Set includePasskey to append the configured TJUPT_PASSKEY; URLs containing a passkey are secrets.",
    {
      id: torrentIdSchema,
      includePasskey: z
        .boolean()
        .optional()
        .describe("Append the configured TJUPT_PASSKEY to the URL (default: false)."),
    },
    async (args) => {
      try {
        const id = String(args.id);
        const includePasskey = args.includePasskey ?? false;
        const url = client.getDownloadUrl(id, includePasskey);
        return jsonResult({ id, url, includesPasskey: includePasskey });
      } catch (error) {
        return errorResult("get_download_url", error);
      }
    },
  );

  server.tool(
    "list_categories",
    "List TJUPT torrent category IDs (401-411) with Chinese and English names for use with the categories filter.",
    {},
    async () => jsonResult({ categories: TJUPT_CATEGORIES }),
  );
}

async function main(): Promise<void> {
  const config = loadConfig();
  const client = new TjuptClient(config);
  const server = new McpServer({ name: "tjupt-torrent-mcp", version: "1.0.0" });
  registerTools(server, client);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  const authState = config.cookie || config.apiKey ? "configured" : "not configured";
  console.error(
    `[tjupt-torrent-mcp] ready on stdio (baseUrl=${config.baseUrl}, auth=${authState})`,
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[tjupt-torrent-mcp] fatal startup error: ${message}`);
  process.exit(1);
});
