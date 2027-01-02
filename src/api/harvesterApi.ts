import { fetchJson } from "./httpClient";

export type HarvesterScope =
  | "active_primary"
  | "oos_primary"
  | "gallery"
  | "all"
  | "all_published_primary"
  | "all_published_images";
export type HarvesterProposalStatus = "draft" | "approved" | "applied" | "rejected" | "rolled_back";

export interface HarvesterSourceInfo {
  source_key: string;
  label: string;
  base_url: string;
  adapter: string;
  currency: string;
  default_sku_prefix?: string;
  is_seed_supplier?: boolean;
  supplier_priority?: number;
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
  staged_attachment_id?: number;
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

export function buildIstockSearchUrl(rawTitle: string): string {
  const cleaned = (rawTitle || "")
    .replace(/\b(?:BSF|GS|LB|LAD|QP|SD-[A-Z]{2})-[A-Z0-9-]+\b/gi, " ")
    .replace(/\b\d+(?:\.\d+)?\s*(?:kg|kilograms?|g|gm|grams?|mm|cm|inch|pack|set|tray|trays)\b/gi, " ")
    .replace(/\b(?:Bootstrap Farmer|GreenStalk|Greenstalk|Ladbrooke|Ausallium|Happy Valley|Seedmart|Natural Yield)\b/gi, " ")
    .replace(/[|–—()/,-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const phrase = cleaned || rawTitle.trim() || "microgreens";
  return `https://www.istockphoto.com/search/2/image?mediatype=photography&phrase=${encodeURIComponent(phrase)}`;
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

export interface AiOptimizeHarvesterImagePayload {
  entity_type: "product" | "product_variation";
  entity_id: number;
  parent_id: number;
  role: "primary" | "gallery";
  sku: string;
  entity_title: string;
  categories?: string[];
  current_attachment_id: number;
  current_image_url: string;
  current_width: number;
  current_height: number;
  source_image_url?: string;
  target_size?: number;
  fill_ratio?: number;
  custom_prompt?: string;
  alt_text?: string;
  auto_apply?: boolean;
}

export function aiOptimizeHarvesterImage(
  payload: AiOptimizeHarvesterImagePayload
): Promise<HarvesterProposal> {
  return fetchJson<HarvesterProposal>("/api/v1/harvester/ai-optimize", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function aiOptimizeHarvesterImagesBatch(
  items: AiOptimizeHarvesterImagePayload[]
): Promise<{
  processed_count: number;
  error_count: number;
  proposals: HarvesterProposal[];
  errors: Array<{ entity_type: string; entity_id: number; role: string; error: string }>;
}> {
  return fetchJson("/api/v1/harvester/ai-optimize-batch", {
    method: "POST",
    body: JSON.stringify({ items }),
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

// ----------------------------------------------------------------------
// Seed & Supplier Synchronisation + Notifications API
// ----------------------------------------------------------------------

export type SeedProposalType = "new_product" | "sku_mapping" | "price_update" | "new_variation";
export type SeedProposalStatus = "draft" | "approved" | "applied" | "rejected";

export interface HarvesterNotificationSummary {
  total_pending: number;
  seed_pending: number;
  seed_by_type: Record<string, number>;
  image_pending: number;
  last_sync_at: string | null;
  last_availability_updated: number;
}

export interface SeedPricingConfig {
  standard_pack_grams: number[];
  repack_tier_multipliers: Record<string, number>;
  min_pack_retail_aud: number;
  round_repack_to_whole_dollar: boolean;
  price_change_threshold_aud: number;
  ausallium_wholesale_discount_pct: number;
  default_shipping_class?: string;
  auto_apply_availability?: boolean;
  auto_apply_price_updates?: boolean;
  auto_apply_new_variations?: boolean;
  auto_apply_sku_mappings?: boolean;
  auto_sku_mapping_min_confidence?: number;
  auto_apply_new_products?: boolean;
  use_vertex_ai_copy?: boolean;
  auto_optimize_new_product_images?: boolean;
  send_digest_notifications?: boolean;
  notification_recipient?: string;
  updated_at?: string;
  updated_by?: string;
}

export interface SeedProposalItem {
  proposal_id: string;
  target_key: string;
  created_date: string;
  created_at: string;
  updated_at: string;
  proposal_type: SeedProposalType;
  status: SeedProposalStatus;
  source_key: string;
  supplier_id: number;
  supplier_name: string;
  entity_id: number;
  sku: string;
  title: string;
  source_product_title: string;
  source_product_url: string;
  image_url: string;
  match_confidence: number;
  summary_text: string;
  payload: Record<string, any>;
  applied_result: Record<string, any>;
  approved_by?: string | null;
  applied_by?: string | null;
  applied_at?: string | null;
}

export interface SeedAvailabilityChange {
  entity_id: number;
  parent_id: number;
  sku: string;
  title?: string;
  physical_units: number;
  before: { post_status: string; stock_status: string; backorders: string };
  after: { post_status: string; stock_status: string; backorders: string };
  reason: string;
}

export interface SeedSyncRunRecord {
  run_id: string;
  run_date: string;
  started_at: string;
  completed_at: string;
  trigger_source: string;
  dry_run: boolean;
  status: string;
  sources_synced: Array<{
    source_key: string;
    total_products: number;
    new_products: number;
    changed_products: number;
    cached?: boolean;
  }>;
  availability_updated_count: number;
  availability_changes: SeedAvailabilityChange[];
  proposals_created_count: number;
  proposals_refreshed_count: number;
  notification_sent: boolean;
  summary: Record<string, any>;
}

export interface SeedHarvesterOverview {
  woo_summary: {
    seed_parent_products: number;
    total_variations: number;
    mapped_variations: number;
    unmapped_variations: number;
    physical_in_stock_variations: number;
  };
  suppliers: Array<{
    id: number | string;
    name: string;
    default_sku_prefix?: string;
    default_currency?: string;
  }>;
  seed_sources: HarvesterSourceInfo[];
  proposal_counts: {
    pending_total: number;
    pending_by_type: Record<string, number>;
    by_status: Record<string, number>;
  };
  pricing_config: SeedPricingConfig;
  recent_runs: SeedSyncRunRecord[];
}

export interface SeedSyncExecutionResponse {
  run: SeedSyncRunRecord;
  dry_run: boolean;
  sources_synced: SeedSyncRunRecord["sources_synced"];
  evaluated_woo_products: number;
  mapped_variations_checked: number;
  availability_updated_count: number;
  availability_changes: SeedAvailabilityChange[];
  supplier_selection_decisions: Array<{
    product_id: number;
    title: string;
    active_source_key: string;
    active_supplier_name: string;
    reason: string;
    suppliers: Array<{
      source_key: string;
      supplier_name: string;
      any_supplier_in_stock: boolean;
      any_ny_physical: boolean;
      effective_price_per_kg: number | null;
    }>;
  }>;
  candidate_counts_by_type: Record<string, number>;
  auto_applied_count?: number;
  auto_applied_counts?: Record<string, number>;
  proposals_created_count: number;
  proposals_refreshed_count: number;
  preview_proposals: SeedProposalItem[];
  notification: Record<string, any> | null;
}

export function notifyHarvesterBellRefresh(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("nya-harvester-notifications-changed"));
  }
}

export function getHarvesterNotifications(): Promise<HarvesterNotificationSummary> {
  return fetchJson<HarvesterNotificationSummary>("/api/v1/harvester/notifications");
}

export function getSeedHarvesterOverview(): Promise<SeedHarvesterOverview> {
  return fetchJson<SeedHarvesterOverview>("/api/v1/harvester/seed/overview");
}

export function listSeedHarvesterProposals(params: {
  proposal_type?: string;
  status?: string;
  source_key?: string;
  search?: string;
}): Promise<{
  total: number;
  counts: SeedHarvesterOverview["proposal_counts"];
  items: SeedProposalItem[];
}> {
  const qs = new URLSearchParams();
  if (params.proposal_type) qs.set("proposal_type", params.proposal_type);
  if (params.status) qs.set("status", params.status);
  if (params.source_key) qs.set("source_key", params.source_key);
  if (params.search?.trim()) qs.set("search", params.search.trim());
  const suffix = qs.toString();
  return fetchJson(`/api/v1/harvester/seed/proposals${suffix ? `?${suffix}` : ""}`);
}

export async function runSeedHarvesterSync(payload: {
  dry_run?: boolean;
  refresh_sources?: boolean;
  send_notification?: boolean;
  force_send_on_staging?: boolean;
}): Promise<SeedSyncExecutionResponse> {
  const res = await fetchJson<SeedSyncExecutionResponse>("/api/v1/harvester/seed/run-sync", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  notifyHarvesterBellRefresh();
  return res;
}

export async function updateSeedHarvesterProposal(
  proposalId: string,
  payload: {
    status?: SeedProposalStatus;
    title?: string;
    sku?: string;
    payload?: Record<string, any>;
  }
): Promise<SeedProposalItem> {
  const res = await fetchJson<SeedProposalItem>(
    `/api/v1/harvester/seed/proposals/${encodeURIComponent(proposalId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
  notifyHarvesterBellRefresh();
  return res;
}

export async function applySeedHarvesterProposal(proposalId: string): Promise<SeedProposalItem> {
  const res = await fetchJson<SeedProposalItem>(
    `/api/v1/harvester/seed/proposals/${encodeURIComponent(proposalId)}/apply`,
    {
      method: "POST",
    }
  );
  notifyHarvesterBellRefresh();
  return res;
}

export async function bulkApplySeedHarvesterProposals(proposalIds: string[]): Promise<{
  applied_count: number;
  error_count: number;
  applied: SeedProposalItem[];
  errors: Array<{ proposal_id: string; error: string }>;
}> {
  const res = await fetchJson<{
    applied_count: number;
    error_count: number;
    applied: SeedProposalItem[];
    errors: Array<{ proposal_id: string; error: string }>;
  }>("/api/v1/harvester/seed/proposals/bulk-apply", {
    method: "POST",
    body: JSON.stringify({ proposal_ids: proposalIds }),
  });
  notifyHarvesterBellRefresh();
  return res;
}

export function updateSeedPricingConfig(payload: SeedPricingConfig): Promise<SeedPricingConfig> {
  return fetchJson<SeedPricingConfig>("/api/v1/harvester/seed/pricing-config", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function generateSeedProposalSeo(proposalId: string): Promise<SeedProposalItem> {
  return fetchJson<SeedProposalItem>(
    `/api/v1/harvester/seed/proposals/${encodeURIComponent(proposalId)}/generate-seo`,
    {
      method: "POST",
    }
  );
}

export function optimizeSeedProposalImage(
  proposalId: string,
  payload?: {
    target_size?: number;
    fill_ratio?: number;
    custom_prompt?: string;
    include_gallery?: boolean;
  }
): Promise<SeedProposalItem> {
  return fetchJson<SeedProposalItem>(
    `/api/v1/harvester/seed/proposals/${encodeURIComponent(proposalId)}/optimize-image`,
    {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
    }
  );
}

export async function revertSeedProposalImage(proposalId: string): Promise<SeedProposalItem> {
  const res = await fetchJson<SeedProposalItem>(
    `/api/v1/harvester/seed/proposals/${encodeURIComponent(proposalId)}/revert-image`,
    {
      method: "POST",
    }
  );
  notifyHarvesterBellRefresh();
  return res;
}

export async function uploadSeedProposalImage(
  proposalId: string,
  payload: {
    filename: string;
    image_base64: string;
    alt_text?: string;
  }
): Promise<SeedProposalItem> {
  const res = await fetchJson<SeedProposalItem>(
    `/api/v1/harvester/seed/proposals/${encodeURIComponent(proposalId)}/upload-image`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  notifyHarvesterBellRefresh();
  return res;
}
