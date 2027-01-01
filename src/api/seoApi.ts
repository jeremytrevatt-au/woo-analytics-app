import { fetchJson } from "./httpClient";

export type SeoRecommendedTier = "tier_1_ai_draft" | "tier_2_config_rule" | "tier_3_infra";

export interface SeoEntityTypeSummary {
  entity_type: string;
  total: number;
  avg_seo_score: number | null;
  score_lt_70: number;
  missing_title: number;
  missing_description: number;
  missing_focus_keyword: number;
  tier_1_count: number;
  tier_2_count: number;
  gsc_impr_90d: number;
  gsc_clicks_90d: number;
  revenue_90d: number;
}

export interface SeoCoverageRow {
  index_verdict: string;
  coverage_state: string;
  count: number;
}

export interface SeoOverview {
  status: "ready" | "empty";
  snapshot_date: string | null;
  synced_at: string | null;
  analysis_date: string | null;
  total_entities: number;
  summary: {
    low_ctr_quick_wins: number;
    indexing_issues: number;
    striking_distance: number;
    applied_entities?: number;
    pending_entities?: number;
    avg_seo_score?: number | null;
    score_lt_70_total?: number;
    avg_score_gain?: number | null;
  };
  by_entity_type: SeoEntityTypeSummary[];
  coverage_breakdown: SeoCoverageRow[];
}

export interface SeoBacklogItem {
  entity_type: string;
  entity_id: number;
  url: string;
  post_title: string | null;
  seo_score: number | null;
  focus_keyword: string | null;
  rm_title: string | null;
  rm_description: string | null;
  canonical: string | null;
  robots: string | null;
  content_len: number | null;
  stock_status: string | null;
  has_thumbnail: boolean | null;
  thumbnail_has_alt: boolean | null;
  internal_link_count: number | null;
  external_link_count: number | null;
  incoming_link_count: number | null;
  gsc_impr_90d: number;
  gsc_clicks_90d: number;
  gsc_ctr_90d: number;
  gsc_avg_pos_90d: number | null;
  index_verdict: string | null;
  coverage_state: string | null;
  last_crawl_time: string | null;
  revenue_90d: number;
  orders_90d: number;
  priority_score: number;
  recommended_tier: SeoRecommendedTier;
  issue_codes: string[];
  priority_reasons: string[];
  latest_proposal_id?: string | null;
  latest_proposal_status?: SeoProposalStatus | null;
  latest_applied_at?: string | null;
  latest_before_seo_score?: number | null;
  latest_after_seo_score?: number | null;
}

export interface SeoBacklogResponse {
  status: "ready" | "empty";
  snapshot_date: string | null;
  total: number;
  items: SeoBacklogItem[];
}

export interface SeoBacklogQuery {
  entity_type?: string;
  recommended_tier?: string;
  issue_code?: string;
  coverage_state?: string;
  proposal_status?: string;
  min_impressions?: number;
  search?: string;
  sort_by?: "priority_score" | "revenue_90d" | "gsc_impr_90d" | "gsc_ctr_90d" | "gsc_avg_pos_90d" | "seo_score";
  sort_dir?: "asc" | "desc";
  limit?: number;
  offset?: number;
}

export function getSeoOverview(): Promise<SeoOverview> {
  return fetchJson<SeoOverview>("/api/v1/seo/overview");
}

export interface SeoSyncResult {
  status: string;
  snapshot_date: string;
  synced_at: string;
  written_rows: number;
  analysis_date: string | null;
  tier_1_count: number;
  tier_2_count: number;
  recalculated_scores?: number;
}

export function triggerSeoSync(): Promise<SeoSyncResult> {
  return fetchJson<SeoSyncResult>("/api/v1/seo/sync", { method: "POST" });
}

export function getSeoBacklog(query: SeoBacklogQuery = {}): Promise<SeoBacklogResponse> {
  const params = new URLSearchParams();
  if (query.entity_type) params.set("entity_type", query.entity_type);
  if (query.recommended_tier) params.set("recommended_tier", query.recommended_tier);
  if (query.issue_code) params.set("issue_code", query.issue_code);
  if (query.coverage_state) params.set("coverage_state", query.coverage_state);
  if (query.proposal_status) params.set("proposal_status", query.proposal_status);
  if (typeof query.min_impressions === "number" && query.min_impressions > 0) {
    params.set("min_impressions", String(query.min_impressions));
  }
  if (query.search?.trim()) params.set("search", query.search.trim());
  if (query.sort_by) params.set("sort_by", query.sort_by);
  if (query.sort_dir) params.set("sort_dir", query.sort_dir);
  if (typeof query.limit === "number") params.set("limit", String(query.limit));
  if (typeof query.offset === "number") params.set("offset", String(query.offset));
  const qs = params.toString();
  return fetchJson<SeoBacklogResponse>(`/api/v1/seo/backlog${qs ? `?${qs}` : ""}`);
}

export type SeoProposalStatus = "draft" | "approved" | "applied" | "rejected" | "rolled_back";

export interface SeoProposal {
  proposal_id: string;
  created_date: string;
  created_at: string;
  updated_at: string;
  entity_type: string;
  entity_id: number;
  url: string;
  post_title: string | null;
  status: SeoProposalStatus;
  model_name: string | null;
  rationale: string | null;
  expected_before: Record<string, string | string[]>;
  proposed_changes: Record<string, string | string[]>;
  applied_before: Record<string, string | string[]>;
  applied_after: Record<string, string | string[]>;
  approved_by: string | null;
  applied_by: string | null;
  applied_at: string | null;
  rolled_back_at: string | null;
  purged_cache: boolean | null;
  before_seo_score?: number | null;
  after_seo_score?: number | null;
}

export interface SeoProposalsResponse {
  total: number;
  items: SeoProposal[];
}

export function listSeoProposals(status?: string, limit = 500): Promise<SeoProposalsResponse> {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  params.set("limit", String(limit));
  return fetchJson<SeoProposalsResponse>(`/api/v1/seo/proposals?${params.toString()}`);
}

export function generateSeoProposal(payload: {
  entity_type: string;
  entity_id: number;
  context_metrics?: Record<string, unknown>;
}): Promise<SeoProposal> {
  return fetchJson<SeoProposal>("/api/v1/seo/proposals/generate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateSeoProposal(
  proposalId: string,
  payload: {
    status?: "draft" | "approved" | "rejected";
    proposed_changes?: Record<string, string | string[]>;
    rationale?: string;
  },
): Promise<SeoProposal> {
  return fetchJson<SeoProposal>(`/api/v1/seo/proposals/${encodeURIComponent(proposalId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function applySeoProposal(
  proposalId: string,
  dryRun = false,
): Promise<{ proposal: SeoProposal; wp_result: Record<string, unknown> }> {
  return fetchJson<{ proposal: SeoProposal; wp_result: Record<string, unknown> }>(
    `/api/v1/seo/proposals/${encodeURIComponent(proposalId)}/apply`,
    {
      method: "POST",
      body: JSON.stringify({ dry_run: dryRun }),
    },
  );
}

export function rollbackSeoProposal(
  proposalId: string,
): Promise<{ proposal: SeoProposal; wp_result: Record<string, unknown> }> {
  return fetchJson<{ proposal: SeoProposal; wp_result: Record<string, unknown> }>(
    `/api/v1/seo/proposals/${encodeURIComponent(proposalId)}/rollback`,
    {
      method: "POST",
    },
  );
}
