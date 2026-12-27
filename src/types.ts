export interface TorrentSummary {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  categoryId: string;
  size: string;
  seeders: number;
  leechers: number;
  snatched: number;
  comments: number;
  uploadedAt: string;
  uploader: string;
  sticky: boolean;
  promotion: string | null;
  detailsUrl: string;
  downloadUrl: string;
}

export interface PaginationInfo {
  currentPage: number;
  totalPages: number;
  totalResults: number | null;
  pageSize: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface TorrentListResult {
  items: TorrentSummary[];
  pagination: PaginationInfo;
  url: string;
}

export interface TorrentDetail {
  id: string;
  title: string;
  subtitle: string;
  infoHash: string | null;
  size: string | null;
  category: string | null;
  seeders: number | null;
  leechers: number | null;
  snatched: number | null;
  uploadedAt: string | null;
  uploader: string | null;
  descriptionText: string;
  downloadUrl: string;
  detailsUrl: string;
}

export interface ListTorrentsParams {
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
}

export interface FetchAllParams extends ListTorrentsParams {
  startPage?: number;
  maxPages?: number;
  delayMs?: number;
  maxItems?: number;
}

export const TJUPT_CATEGORIES: Array<{
  id: number;
  name: string;
  nameEn: string;
}> = [
  { id: 401, name: "电影", nameEn: "Movies" },
  { id: 402, name: "剧集", nameEn: "TV Series" },
  { id: 403, name: "综艺", nameEn: "Variety Shows" },
  { id: 404, name: "资料", nameEn: "Study Materials" },
  { id: 405, name: "动漫", nameEn: "Anime" },
  { id: 406, name: "音乐", nameEn: "Music" },
  { id: 407, name: "体育", nameEn: "Sports" },
  { id: 408, name: "软件", nameEn: "Software" },
  { id: 409, name: "游戏", nameEn: "Games" },
  { id: 410, name: "其他", nameEn: "Others" },
  { id: 411, name: "纪录片", nameEn: "Documentaries" },
];
