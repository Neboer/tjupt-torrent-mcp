import test from "node:test";
import assert from "node:assert/strict";
import { parseTorrentDetail, parseTorrentsPage } from "../dist/parser.js";

const BASE_URL = "https://tjupt.org/";

const LIST_PAGE_HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="utf-8"><title>TJUPT :: 种子列表</title></head>
<body>
<table class="torrents" width="100%" cellspacing="0" cellpadding="5">
  <tr class="colhead">
    <td>类型</td><td>标题</td><td>评论</td><td>存活时间</td><td>大小</td>
    <td>种子数</td><td>下载数</td><td>完成数</td><td>上传者</td>
  </tr>
  <tr class="triple_sticky_bg">
    <td><a href="?cat=401"><img alt="电影" title="电影" src="pic/cat401.gif"></a></td>
    <td>
      <table class="torrentname">
        <tr>
          <td class="embedded">
            <a href="details.php?id=900001&hit=1"><b>置顶电影标题 Sticky Movie</b></a>
            <img class="pro_free" src="pic/pro_free.gif" alt="Free" title="Free">
          </td>
          <td class="embedded">4K REMUX 中字</td>
        </tr>
      </table>
    </td>
    <td><a href="details.php?id=900001&cmt=1">3</a></td>
    <td>2026-12-20 08:30:00</td>
    <td>12.5 GB</td>
    <td>1,234</td>
    <td>56</td>
    <td>789</td>
    <td><a href="userdetails.php?id=42">uploader_a</a></td>
  </tr>
  <tr>
    <td><a href="?cat=402"><img alt="剧集" title="剧集" src="pic/cat402.gif"></a></td>
    <td>
      <table class="torrentname">
        <tr>
          <td class="embedded">
            <a href="details.php?id=900002"><b>普通剧集标题 Normal Show S01</b></a>
            <img class="pro_2up" src="pic/pro_2up.gif" alt="2X" title="2X">
          </td>
          <td class="embedded">1080p WEB-DL 中英字幕</td>
        </tr>
      </table>
    </td>
    <td>0</td>
    <td>2026-12-21 09:45:10</td>
    <td>1.25 GB</td>
    <td>320</td>
    <td>12</td>
    <td>45</td>
    <td>alice</td>
  </tr>
  <tr>
    <td><a href="?cat=403"><img alt="综艺" title="综艺"></a></td>
    <td>
      <table class="torrentname">
        <tr>
          <td class="embedded">
            <a href="details.php?id=900003"><b>促销综艺 2025</b></a>
            <span class="tag">50%</span>
          </td>
          <td class="embedded">年度合集</td>
        </tr>
      </table>
    </td>
    <td></td>
    <td>2026-12-22 10:00:00</td>
    <td>800 MB</td>
    <td>10</td>
    <td>2</td>
    <td>7</td>
    <td>carol</td>
  </tr>
</table>
<p class="pagination">
  <a href="?page=1">1</a>
  <a href="?page=2">2</a>
  <a href="?page=2036">2036</a>
  <a href="?page=2037">2037</a>
  <span>203701 - 203771</span>
</p>
</body>
</html>`;

test("parseTorrentsPage parses sticky, promoted, and regular torrent rows", () => {
  const result = parseTorrentsPage(LIST_PAGE_HTML, BASE_URL, 1);

  assert.equal(result.items.length, 3);
  assert.equal(result.url, "https://tjupt.org/torrents.php");

  const sticky = result.items[0];
  assert.equal(sticky.id, "900001");
  assert.equal(sticky.title, "置顶电影标题 Sticky Movie");
  assert.equal(sticky.subtitle, "4K REMUX 中字");
  assert.equal(sticky.category, "电影");
  assert.equal(sticky.categoryId, "401");
  assert.equal(sticky.size, "12.5 GB");
  assert.equal(sticky.seeders, 1234);
  assert.equal(sticky.leechers, 56);
  assert.equal(sticky.snatched, 789);
  assert.equal(sticky.comments, 3);
  assert.equal(sticky.uploadedAt, "2026-12-20 08:30:00");
  assert.equal(sticky.uploader, "uploader_a");
  assert.equal(sticky.sticky, true);
  assert.equal(sticky.promotion, "Free");
  assert.equal(sticky.detailsUrl, "https://tjupt.org/details.php?id=900001");
  assert.equal(sticky.downloadUrl, "https://tjupt.org/download.php?id=900001");

  const normal = result.items[1];
  assert.equal(normal.id, "900002");
  assert.equal(normal.title, "普通剧集标题 Normal Show S01");
  assert.equal(normal.subtitle, "1080p WEB-DL 中英字幕");
  assert.equal(normal.category, "剧集");
  assert.equal(normal.categoryId, "402");
  assert.equal(normal.size, "1.25 GB");
  assert.equal(normal.seeders, 320);
  assert.equal(normal.leechers, 12);
  assert.equal(normal.snatched, 45);
  assert.equal(normal.comments, 0);
  assert.equal(normal.uploadedAt, "2026-12-21 09:45:10");
  assert.equal(normal.uploader, "alice");
  assert.equal(normal.sticky, false);
  assert.equal(normal.promotion, "2X");

  const halfOff = result.items[2];
  assert.equal(halfOff.id, "900003");
  assert.equal(halfOff.title, "促销综艺 2025");
  assert.equal(halfOff.subtitle, "年度合集");
  assert.equal(halfOff.category, "综艺");
  assert.equal(halfOff.comments, 0);
  assert.equal(halfOff.sticky, false);
  assert.equal(halfOff.promotion, "50%");
});

test("parseTorrentsPage parses pagination links and range total count", () => {
  const firstPage = parseTorrentsPage(LIST_PAGE_HTML, BASE_URL, 1);
  assert.deepEqual(firstPage.pagination, {
    currentPage: 1,
    totalPages: 2037,
    totalResults: 203771,
    pageSize: 3,
    hasNextPage: true,
    hasPrevPage: false,
  });

  const lastPage = parseTorrentsPage(LIST_PAGE_HTML, BASE_URL, 2037);
  assert.equal(lastPage.pagination.currentPage, 2037);
  assert.equal(lastPage.pagination.totalPages, 2037);
  assert.equal(lastPage.pagination.hasNextPage, false);
  assert.equal(lastPage.pagination.hasPrevPage, true);
  assert.equal(lastPage.url, "https://tjupt.org/torrents.php?page=2037");
});

test("parseTorrentsPage handles empty or non-list HTML safely", () => {
  const result = parseTorrentsPage("<html><body><p>nothing here</p></body></html>", BASE_URL);
  assert.deepEqual(result.items, []);
  assert.deepEqual(result.pagination, {
    currentPage: 1,
    totalPages: 1,
    totalResults: null,
    pageSize: 0,
    hasNextPage: false,
    hasPrevPage: false,
  });
  assert.equal(result.url, "https://tjupt.org/torrents.php");
});

const DETAIL_HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="utf-8"><title>种子详情 - TJUPT</title></head>
<body>
<h1 id="top">示例电影 Title</h1>
<table class="main" width="100%" cellspacing="0" cellpadding="4">
  <tr>
    <td class="rowhead">标题</td>
    <td class="rowfollow"><b>示例电影 Title</b> <span class="tag">2026 4K 中字</span></td>
  </tr>
  <tr>
    <td class="rowhead">基本信息</td>
    <td class="rowfollow">
      <b>大小：</b>12.5 GB&nbsp;&nbsp;<b>类型：</b>电影&nbsp;&nbsp;<b>种子数：</b>1,234&nbsp;&nbsp;<b>下载数：</b>56&nbsp;&nbsp;<b>完成数：</b>789&nbsp;&nbsp;<b>上传时间：</b>2026-12-20 08:30:00&nbsp;&nbsp;<b>上传者：</b><a href="userdetails.php?id=42">uploader_a</a>
    </td>
  </tr>
  <tr>
    <td class="rowhead">哈希值</td>
    <td class="rowfollow"><span class="info_hash">0123456789ABCDEF0123456789abcdef01234567</span></td>
  </tr>
  <tr>
    <td class="rowhead">描述</td>
    <td class="rowfollow">
      <div class="torrent_description">第一行简介<br><br>第二行：<b>加粗</b>内容</div>
    </td>
  </tr>
</table>
<a href="download.php?id=900001">下载</a>
</body>
</html>`;

test("parseTorrentDetail extracts metadata, info hash, and description text", () => {
  const detail = parseTorrentDetail(DETAIL_HTML, "900001", BASE_URL);

  assert.deepEqual(detail, {
    id: "900001",
    title: "示例电影 Title",
    subtitle: "2026 4K 中字",
    infoHash: "0123456789abcdef0123456789abcdef01234567",
    size: "12.5 GB",
    category: "电影",
    seeders: 1234,
    leechers: 56,
    snatched: 789,
    uploadedAt: "2026-12-20 08:30:00",
    uploader: "uploader_a",
    descriptionText: "第一行简介\n\n第二行：加粗内容",
    downloadUrl: "https://tjupt.org/download.php?id=900001",
    detailsUrl: "https://tjupt.org/details.php?id=900001",
  });
});

test("parseTorrentDetail falls back to magnet link for info hash and h1 for title", () => {
  const html = `<!DOCTYPE html>
<html><body>
<h1 id="top">磁力测试标题</h1>
<table class="main">
  <tr><td class="rowhead">基本信息</td><td class="rowfollow"><b>大小：</b>500 MB&nbsp;&nbsp;<b>类型：</b>纪录片</td></tr>
</table>
<a href="magnet:?xt=urn:btih:ABCDEF0123456789ABCDEF0123456789ABCDEF01&dn=test">Magnet</a>
</body></html>`;

  const detail = parseTorrentDetail(html, "900002", BASE_URL);
  assert.equal(detail.title, "磁力测试标题");
  assert.equal(detail.subtitle, "");
  assert.equal(detail.infoHash, "abcdef0123456789abcdef0123456789abcdef01");
  assert.equal(detail.size, "500 MB");
  assert.equal(detail.category, "纪录片");
  assert.equal(detail.seeders, null);
  assert.equal(detail.leechers, null);
  assert.equal(detail.snatched, null);
  assert.equal(detail.uploadedAt, null);
  assert.equal(detail.uploader, null);
  assert.equal(detail.descriptionText, "");
  assert.equal(detail.downloadUrl, "https://tjupt.org/download.php?id=900002");
  assert.equal(detail.detailsUrl, "https://tjupt.org/details.php?id=900002");
});
