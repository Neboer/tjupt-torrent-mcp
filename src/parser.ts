import * as cheerio from "cheerio";
import type { AnyNode } from "domhandler";
import type { PaginationInfo, TorrentDetail, TorrentListResult, TorrentSummary } from "./types.js";

function cleanText(value: string): string {
  return value.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
}

function parseIntSafe(value: string): number {
  const digits = value.replace(/,/g, "").match(/\d+/);
  return digits ? Number.parseInt(digits[0], 10) : 0;
}

function absoluteUrl(baseUrl: string, href: string | undefined): string {
  if (!href) return "";
  try {
    return new URL(href, `${baseUrl}/`).toString();
  } catch {
    return href;
  }
}

function extractIdFromHref(href: string | undefined): string {
  if (!href) return "";
  const match = href.match(/[?&]id=(\d+)/);
  return match ? match[1] : "";
}

function extractCategoryId(href: string | undefined): string {
  if (!href) return "";
  const match = href.match(/[?&]cat=(\d+)/);
  return match ? match[1] : "";
}

function detectPromotion(row: cheerio.Cheerio<AnyNode>): string | null {
  const img = row.find("img.pro_free, img.pro_free2up, img.pro_2up, img.pro_50pctdown, img.pro_50pctdown2up, img.pro_30pctdown").first();
  if (img.length === 0) return null;
  const alt = img.attr("alt") || img.attr("title") || img.attr("class") || "";
  return cleanText(alt) || null;
}

export function parseTorrentsPage(
  html: string,
  baseUrl: string,
  currentPage = 0,
): TorrentListResult {
  const $ = cheerio.load(html);
  const items: TorrentSummary[] = [];

  const rows = $("table.torrents > tbody > tr, table.torrents > tr");
  rows.each((_, el) => {
    const row = $(el);
    const cells = row.children("td");
    if (cells.length < 8) return;

    const detailsLink = row.find('a[href*="details.php?id="]').first();
    const id = extractIdFromHref(detailsLink.attr("href"));
    if (!id) return;

    const catLink = cells.eq(0).find('a[href*="cat="]').first();
    const catImg = cells.eq(0).find("img").first();
    const categoryId = extractCategoryId(catLink.attr("href"));
    const category = cleanText(catImg.attr("title") || catImg.attr("alt") || catLink.text());

    const titleCell = cells.eq(1);
    const titleTable = titleCell.find("table.torrentname").first();
    const title = cleanText(detailsLink.attr("title") || detailsLink.text());

    let subtitle = "";
    const embeddedTd = titleTable.length > 0 ? titleTable.find("td.embedded").eq(1) : titleCell;
    const brSplit = embeddedTd.html()?.split(/<br\s*\/?>/i);
    if (brSplit && brSplit.length > 1) {
      const lastPart = cheerio.load(brSplit[brSplit.length - 1]).text();
      subtitle = cleanText(lastPart);
    }

    const sticky =
      row.hasClass("triple_sticky_bg") ||
      row.hasClass("sticky_bg") ||
      titleCell.find('img[class^="sticky_"], img[alt="Sticky"]').length > 0;
    const promotion = detectPromotion(titleCell);

    const comments = parseIntSafe(cells.eq(2).text());
    const uploadedAt = cleanText(
      cells.eq(3).find("span").attr("title") || cells.eq(3).text(),
    );
    const size = cleanText(cells.eq(4).text());
    const seeders = parseIntSafe(cells.eq(5).text());
    const leechers = parseIntSafe(cells.eq(6).text());
    const snatched = parseIntSafe(cells.eq(7).text());
    const uploader = cells.length > 8 ? cleanText(cells.eq(8).text()) : "";

    const dlHref = row.find('a[href*="download.php?id="]').first().attr("href");
    const detailsUrl = absoluteUrl(baseUrl, `details.php?id=${id}`);
    const downloadUrl = dlHref
      ? absoluteUrl(baseUrl, dlHref)
      : absoluteUrl(baseUrl, `download.php?id=${id}`);

    items.push({
      id,
      title,
      subtitle,
      category,
      categoryId,
      size,
      seeders,
      leechers,
      snatched,
      comments,
      uploadedAt,
      uploader,
      sticky,
      promotion,
      detailsUrl,
      downloadUrl,
    });
  });

  const pagination = parsePagination($, currentPage, items.length);
  return {
    items,
    pagination,
    url: `${baseUrl}/torrents.php?page=${pagination.currentPage}`,
  };
}

function parsePagination(
  $: cheerio.CheerioAPI,
  currentPage: number,
  itemCount: number,
): PaginationInfo {
  let maxPage = currentPage;
  let totalResults: number | null = null;
  let hasNextPage = false;

  $('a[href*="page="]').each((_, el) => {
    const a = $(el);
    const href = a.attr("href") || "";
    const text = cleanText(a.text());
    const match = href.match(/[?&]page=(\d+)/);
    if (match) {
      const pageNum = Number.parseInt(match[1], 10);
      if (Number.isFinite(pageNum) && pageNum > maxPage) {
        maxPage = pageNum;
      }
      if (pageNum > currentPage && (text.includes("下一页") || text.includes("Next"))) {
        hasNextPage = true;
      }
    }

    const rangeMatch = text.match(/(\d+)\s*[-–]\s*(\d+)/);
    if (rangeMatch) {
      const end = Number.parseInt(rangeMatch[2], 10);
      if (Number.isFinite(end) && (totalResults === null || end > totalResults)) {
        totalResults = end;
      }
    }
  });

  if (maxPage > currentPage) {
    hasNextPage = true;
  }

  return {
    currentPage,
    totalPages: maxPage + 1,
    totalResults,
    pageSize: itemCount || 100,
    hasNextPage,
    hasPrevPage: currentPage > 0,
  };
}

export function parseTorrentDetail(
  html: string,
  id: string,
  baseUrl: string,
): TorrentDetail {
  const $ = cheerio.load(html);
  const title = cleanText($("h1#top").first().text() || $("title").first().text());
  const subtitle = cleanText($("td.rowhead:contains('副标题')").next("td").text());

  const infoText = cleanText($("td.rowhead:contains('基本信息')").next("td").text());
  const sizeMatch = infoText.match(/大小[：:]\s*([0-9.]+\s*[KMGTPE]?i?B)/i);
  const catMatch = infoText.match(/类型[：:]\s*([^\s]+)/);

  const hashMatch = html.match(/([a-fA-F0-9]{40})/);
  const infoHash = hashMatch ? hashMatch[1].toLowerCase() : null;

  const peersText = cleanText($("td.rowhead:contains('同伴')").next("td").text());
  const seedMatch = peersText.match(/(\d+)\s*个做种者/);
  const leechMatch = peersText.match(/(\d+)\s*个下载者/);

  const snatchedText = cleanText($("td.rowhead:contains('下载')").next("td").text());
  const snatchedMatch = snatchedText.match(/(\d+)\s*次/);

  const uploadedAt =
    cleanText($("td.rowhead:contains('发布时间')").next("td").text()) ||
    cleanText($("span.nowrap").first().attr("title") || "") ||
    null;
  const uploader = cleanText($("td.rowhead:contains('发布者')").next("td").text()) || null;

  const descEl = $("#kdescr").first();
  const descriptionText = descEl.length > 0 ? cleanText(descEl.text()).slice(0, 4000) : "";

  const dlHref = $('a[href*="download.php?id="]').first().attr("href");
  const detailsUrl = absoluteUrl(baseUrl, `details.php?id=${id}`);
  const downloadUrl = dlHref
    ? absoluteUrl(baseUrl, dlHref)
    : absoluteUrl(baseUrl, `download.php?id=${id}`);

  return {
    id,
    title,
    subtitle,
    infoHash,
    size: sizeMatch ? sizeMatch[1] : null,
    category: catMatch ? catMatch[1] : null,
    seeders: seedMatch ? Number.parseInt(seedMatch[1], 10) : null,
    leechers: leechMatch ? Number.parseInt(leechMatch[1], 10) : null,
    snatched: snatchedMatch ? Number.parseInt(snatchedMatch[1], 10) : null,
    uploadedAt,
    uploader,
    descriptionText,
    downloadUrl,
    detailsUrl,
  };
}
