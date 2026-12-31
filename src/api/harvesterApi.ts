import { fetchJson } from "./httpClient";

export type HarvesterScope = "active_primary" | "oos_primary" | "gallery" | "all";
export type HarvesterProposalStatus = "draft" | "approved" | "applied" | "rejected" | "rolled_back";

export interface HarvesterSourceInfo {
  source_key: string;
  label: string;
  base_url: string;
  adapter: string;
  currency: string;
  supports_catalog_sync: boolean;
  product_count: number;
  last_harvested_at: string | null;
}

export interface HarvesterFeedInfo {
  feed_id: number;
  title: string;
  url: string;
  status_id: number;
  updated: string;
  products: number;
}

export interface HarvesterCandidateImage {
  url: string;
  width: number;
  height: number;
  alt?: string;
  label?: string;
  is_variant_match?: boolean;
  source_product_title?: string;
  source_product_url?: string;
}

export interface HarvesterProposal {
  proposal_id: string;
  created_date: string;
  created_at: string;
  updated_at: string;
  proposal_type: string;
  entity_type: "product" | "product_variation";
  entity_id: number;
  parent_id: number;
  role: "primary" | "gallery";
  sku: string;
  entity_title: string;
  current_attachment_id: number;
  current_image_url: string;
  current_width: number;
  current_height: number;
  source_key: string;
  external_product_id: string;
  source_product_title: string;
  source_product_url: string;
  match_confidence: number;
  match_rationale: string;
  selected_image_url: string;
  selected_width: number;
  selected_height: number;
  selected_alt_text: string;
  candidate_images: HarvesterCandidateImage[];
  status: HarvesterProposalStatus;
  previous_attachment_id?: number | null;
  applied_attachment_id?: number | null;
  applied_image_url?: string | null;
  applied_width?: number | null;
  applied_height?: number | null;
  approved_by?: string | null;
  applied_by?: string | null;
  applied_at?: string | null;
  rolled_back_at?: string | null;
}

export interface HarvesterBacklogItem {
  entity_type: "product" | "product_variation";
  entity_id: number;
  parent_id: number;
  title: string;
  base_title: string;
  variation_attributes: Record<string, string>;
  sku: string;
  stock_status: string;
  permalink: string;
  brands: string[];
  categories: string[];
  supplier_id: number | null;
  supplier_name: string | null;
  supplier_sku: string | null;
  inferred_source_key: string;
  role: "primary" | "gallery";
  under_min_dimensions: boolean;
  current_attachment_id: number;
  current_file: string;
  current_image_url: string;
  current_width: number;
  current_height: number;
  current_alt: string;
  istock_asset_id: string | null;
  istock_url: string | null;
  proposal: HarvesterProposal | null;
}

export interface HarvesterOverview {
  summary: {
    total_published_entities?: number;
    primary_active_under_min?: number;
    primary_oos_under_min?: number;
    gallery_only_under_min?: number;
    istock_under_min?: number;
  };
  active_feeds: HarvesterFeedInfo[];
  sources: HarvesterSourceInfo[];
  proposal_counts: Record<string, number>;
}

export interface HarvesterBacklogResponse {
  summary: HarvesterOverview["summary"];
  active_feeds: HarvesterFeedInfo[];
  total: number;
  items: HarvesterBacklogItem[];
}

export interface HarvesterSourceSearchItem {
  source_key: string;
  external_product_id: string;
  title: string;
  source_url: string;
  skus: string[];
  images: Array<{
    image_id?: number;
    url: string;
    width: number;
    height: number;
    alt?: string;
  }>;
}

export function getHarvesterOverview(): Promise<HarvesterOverview> {
  return fetchJson<HarvesterOverview>("/api/v1/harvester/overview");
}

export function getHarvesterBacklog(params: {
  scope?: HarvesterScope;
  source_key?: string;
  proposal_status?: string;
  search?: string;
}): Promise<HarvesterBacklogResponse> {
  const qs = new URLSearchParams();
  if (params.scope) qs.set("scope", params.scope);
  if (params.source_key) qs.set("source_key", params.source_key);
  if (params.proposal_status) qs.set("proposal_status", params.proposal_status);
  if (params.search?.trim()) qs.set("search", params.search.trim());
  const suffix = qs.toString();
  return fetchJson<HarvesterBacklogResponse>(`/api/v1/harvester/backlog${suffix ? `?${suffix}` : ""}`);
}

export function syncHarvesterSource(sourceKey: string): Promise<{
  source_key: string;
  total_products: number;
  new_products: number;
  changed_products: number;
  harvested_at: string;
}> {
  return fetchJson(`/api/v1/harvester/sources/${encodeURIComponent(sourceKey)}/sync`, {
    method: "POST",
  });
}

export function searchHarvesterSources(
  sourceKey: string,
  q: string
): Promise<{ total: number; items: HarvesterSourceSearchItem[] }> {
  const qs = new URLSearchParams({ source_key: sourceKey, q });
  return fetchJson(`/api/v1/harvester/sources/search?${qs.toString()}`);
}

export function autoMatchHarvesterProposals(payload: {
  scope: HarvesterScope;
  source_key?: string;
  entity_ids?: number[];
  sync_missing_sources?: boolean;
}): Promise<{
  evaluated_items: number;
  created_proposals: number;
  synced_sources: string[];
  proposals: HarvesterProposal[];
}> {
  return fetchJson("/api/v1/harvester/proposals/auto-match", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function createHarvesterProposalFromUrl(payload: {
  entity_type: "product" | "product_variation";
  entity_id: number;
  parent_id: number;
  role: "primary" | "gallery";
  sku: string;
  entity_title: string;
  current_attachment_id: number;
  current_image_url: string;
  current_width: number;
  current_height: number;
  target_url: string;
  alt_text?: string;
}): Promise<HarvesterProposal> {
  return fetchJson("/api/v1/harvester/proposals/from-url", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function createHarvesterProposalFromSourceProduct(payload: {
  entity_type: "product" | "product_variation";
  entity_id: number;
  parent_id: number;
  role: "primary" | "gallery";
  sku: string;
  entity_title: string;
  current_attachment_id: number;
  current_image_url: string;
  current_width: number;
  current_height: number;
  source_key: string;
  external_product_id: string;
  source_product_title: string;
  source_product_url: string;
  selected_image_url: string;
  selected_width: number;
  selected_height: number;
  selected_alt_text: string;
  candidate_images: HarvesterCandidateImage[];
}): Promise<HarvesterProposal> {
  return fetchJson("/api/v1/harvester/proposals/from-source-product", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateHarvesterProposal(
  proposalId: string,
  payload: {
    status?: "draft" | "approved" | "rejected";
    selected_image_url?: string;
    selected_width?: number;
    selected_height?: number;
    selected_alt_text?: string;
  }
): Promise<HarvesterProposal> {
  return fetchJson(`/api/v1/harvester/proposals/${encodeURIComponent(proposalId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function applyHarvesterProposal(proposalId: string): Promise<HarvesterProposal> {
  return fetchJson(`/api/v1/harvester/proposals/${encodeURIComponent(proposalId)}/apply`, {
    method: "POST",
  });
}

export function bulkApplyHarvesterProposals(proposalIds: string[]): Promise<{
  applied_count: number;
  error_count: number;
  applied: HarvesterProposal[];
  errors: Array<{ proposal_id: string; error: string }>;
}> {
  return fetchJson("/api/v1/harvester/proposals/bulk-apply", {
    method: "POST",
    body: JSON.stringify({ proposal_ids: proposalIds }),
  });
}

export function rollbackHarvesterProposal(proposalId: string): Promise<HarvesterProposal> {
  return fetchJson(`/api/v1/harvester/proposals/${encodeURIComponent(proposalId)}/rollback`, {
    method: "POST",
  });
}

export function uploadAndApplyHarvesterImage(payload: {
  entity_type: "product" | "product_variation";
  entity_id: number;
  parent_id: number;
  role: "primary" | "gallery";
  sku: string;
  entity_title: string;
  current_attachment_id: number;
  current_image_url: string;
  current_width: number;
  current_height: number;
  source_key?: string;
  filename: string;
  image_base64: string;
  alt_text?: string;
}): Promise<HarvesterProposal> {
  return fetchJson("/api/v1/harvester/upload-apply", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function refreshHarvesterFeeds(feedIds?: number[]): Promise<{
  queued: boolean;
  feed_ids: number[];
  message: string;
}> {
  return fetchJson("/api/v1/harvester/refresh-feeds", {
    method: "POST",
    body: JSON.stringify({ feed_ids: feedIds ?? [] }),
  });
}
