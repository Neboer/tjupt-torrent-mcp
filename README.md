# tjupt-torrent-mcp

A Model Context Protocol (MCP) server for [TJUPT (北洋园 PT)](https://tjupt.org), a NexusPHP-based private tracker. It lets MCP clients browse, search, paginate, and inspect torrent listings, and build authenticated download URLs, over a local stdio transport.

> [!WARNING]
> **TJUPT site rules and permission.** According to TJUPT community documentation, TJUPT restricts non-whitelisted third-party scripts and programs (see the site forum thread `topicid=16580`), forbids automated sign-in, and enforces full-site H&R with no freeleech (uploads count as 2X). This tool only reads pages using a session cookie you provide, never automates login, and does not bypass site rules. Use it only if you have permission and with conservative rate limits (`TJUPT_MIN_DELAY_MS`, `maxPages`, `maxItems`).

## Features

- List and search torrents with pagination, category filters, and sorting.
- Walk multiple result pages in one call with built-in rate limiting and safety caps (`maxPages`, `maxItems`).
- Parse torrent detail pages: info hash, size, category, seeder/leecher/snatch counts, upload time, uploader, and description text.
- Build download URLs, optionally including the TJUPT passkey.
- Reads credentials from environment variables or a token file; credentials are never logged or returned in tool output.
- Configurable request delay, timeout, base URL, and User-Agent.

## Requirements

- Node.js 20 or newer.
- A TJUPT account and a valid session cookie for authenticated pages.

## Installation

```bash
git clone <repository-url> tjupt-torrent-mcp
cd tjupt-torrent-mcp
npm install
npm run build
```

The server entry point is `dist/index.js` (run with `npm start`, which executes `node dist/index.js`).

## Configuration

All configuration is provided through environment variables:

| Variable | Description | Default |
| --- | --- | --- |
| `TJUPT_BASE_URL` | Base URL of the TJUPT site. Trailing slashes are stripped. | `https://tjupt.org` |
| `TJUPT_COOKIE` | Raw `Cookie` header value used for authenticated requests. Takes precedence over `TJUPT_TOKEN_FILE`. | none |
| `TJUPT_TOKEN_FILE` | Path to a file containing the cookie/token. The file is read at startup and whitespace is trimmed. Used when `TJUPT_COOKIE` is unset; a missing or unreadable file is treated as unset. | none |
| `TJUPT_API_KEY` | Optional TJUPT API key/token value. | none |
| `TJUPT_PASSKEY` | TJUPT download passkey. Only appended to download URLs when explicitly requested. | none |
| `TJUPT_USER_AGENT` | `User-Agent` header sent with requests. | `tjupt-torrent-mcp/1.0` |
| `TJUPT_MIN_DELAY_MS` | Minimum delay in milliseconds between TJUPT requests (set to `0` to disable). | `1200` |
| `TJUPT_TIMEOUT_MS` | Per-request timeout in milliseconds. | `20000` |

To obtain your cookie, sign in to `https://tjupt.org` in a browser, open developer tools, and copy the `Cookie` header value from an authenticated request to `https://tjupt.org/torrents.php`.

## MCP client configuration

Example stdio configuration for an MCP client (Claude Desktop, Cursor, etc.):

```json
{
  "mcpServers": {
    "tjupt": {
      "command": "node",
      "args": ["/absolute/path/to/tjupt-torrent-mcp/dist/index.js"],
      "env": {
        "TJUPT_TOKEN_FILE": "/absolute/path/to/tjupt.token",
        "TJUPT_PASSKEY": "your-download-passkey",
        "TJUPT_MIN_DELAY_MS": "1200"
      }
    }
  }
}
```

You can also pass `TJUPT_COOKIE` directly instead of `TJUPT_TOKEN_FILE`. Use absolute paths for both the script and the token file.

## Available tools

| Tool | Description |
| --- | --- |
| `list_torrents` | List or search torrents on a single page. Returns torrent summaries with pagination metadata and the resolved URL. |
| `fetch_all_torrents` | Fetch multiple pages of results sequentially (starting at `startPage`, capped by `maxPages`/`maxItems`) with a delay between requests. Returns the collected torrents, pages fetched, pagination info, and the reason fetching stopped. |
| `search_torrents` | Search TJUPT torrent listings by keyword, with optional category, page, and filter parameters. |
| `get_torrent_details` | Fetch and parse a torrent detail page by numeric torrent ID. Returns title, subtitle, info hash, size, category, seeder/leecher/snatch counts, upload time, uploader, description text, download URL, and details URL. |
| `get_download_url` | Build the download URL for a torrent ID. Set `includePasskey` to append the configured `TJUPT_PASSKEY` (when present). |
| `list_categories` | Return the TJUPT category list (IDs 401–411 with Chinese and English names). |

### Common parameters

`list_torrents` and `fetch_all_torrents` accept:

- `page` – 1-based page number (default `1`).
- `search` – keyword search query.
- `categories` – array of category IDs (see table below).
- `sort` / `order` – NexusPHP sort field and direction (`asc` or `desc`).
- `searchArea`, `searchMode`, `includeDead`, `includeBookmarked`, `spState`, `pickType`, `keepSeed` – optional NexusPHP listing filters; see each tool's input schema for accepted values.
- `fetch_all_torrents` additionally accepts `startPage`, `maxPages`, `delayMs`, and `maxItems`.

### Categories

| ID | Name | English |
| --- | --- | --- |
| 401 | 电影 | Movies |
| 402 | 剧集 | TV Series |
| 403 | 综艺 | Variety Shows |
| 404 | 资料 | Study Materials |
| 405 | 动漫 | Anime |
| 406 | 音乐 | Music |
| 407 | 体育 | Sports |
| 408 | 软件 | Software |
| 409 | 游戏 | Games |
| 410 | 其他 | Others |
| 411 | 纪录片 | Documentaries |

## Rate limiting and responsible use

- Requests are paced by `TJUPT_MIN_DELAY_MS` (default `1200` ms), and `fetch_all_torrents` additionally waits `delayMs` between consecutive page fetches.
- Use `maxPages` and `maxItems` to bound bulk fetches; avoid setting delays to zero or scraping aggressively.
- Use the server only for read-only browsing and searching of TJUPT content, with permission, and in line with TJUPT's rules (see the warning above).

## Security

- Credentials (`TJUPT_COOKIE`, `TJUPT_TOKEN_FILE`, `TJUPT_API_KEY`, `TJUPT_PASSKEY`) are read from the environment or the token file only. They are never printed, logged, or returned as part of tool results.
- Prefer `TJUPT_TOKEN_FILE` over putting `TJUPT_COOKIE` in shell history or client config files. Store the token file with restricted permissions (for example `chmod 600`) and outside this repository.
- Download URLs returned with `includePasskey: true` contain your passkey; treat them as secrets.
- `.gitignore` excludes `node_modules/`, `dist/`, `.env`, `.env.*`, `*.token`, `*.key`, `secrets/`, `*.log`, `.DS_Store`, and `Thumbs.db`. Never commit credentials.
- Building and testing do not require real credentials; parser tests run against local HTML fixtures.

## Development

```bash
npm install
npm run build
npm test
npm start
```

Project layout:

- `src/index.ts` – MCP server entry point and tool registration.
- `src/client.ts` – TJUPT HTTP client, URL building, pagination, rate limiting.
- `src/parser.ts` – HTML parsing with Cheerio.
- `src/config.ts` – environment configuration loader.
- `src/types.ts` – shared TypeScript types and category definitions.
- `test/` – unit tests run with the Node.js test runner.

## License

MIT. See [LICENSE](LICENSE).
