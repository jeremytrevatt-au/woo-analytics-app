import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  Drawer,
  FormControl,
  Grid,
  InputLabel,
  Link,
  MenuItem,
  Paper,
  Select,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import {
  applySeoProposal,
  generateSeoProposal,
  getSeoBacklog,
  getSeoOverview,
  listSeoProposals,
  rollbackSeoProposal,
  SeoBacklogItem,
  SeoBacklogQuery,
  SeoOverview,
  SeoProposal,
  triggerSeoSync,
  updateSeoProposal,
} from "../api/seoApi";

const TIER_LABELS: Record<string, { label: string; color: "primary" | "warning" | "default" }> = {
  tier_1_ai_draft: { label: "Tier 1: AI Draft", color: "primary" },
  tier_2_config_rule: { label: "Tier 2: Config/Rule", color: "warning" },
  tier_3_infra: { label: "Tier 3: Infra", color: "default" },
};

const PROPOSAL_STATUS_COLORS: Record<string, "default" | "primary" | "success" | "warning" | "error"> = {
  draft: "default",
  approved: "primary",
  applied: "success",
  rejected: "error",
  rolled_back: "warning",
};

const ISSUE_LABELS: Record<string, string> = {
  indexing_coverage: "Indexing",
  missing_rm_title: "No Title",
  missing_rm_description: "No Desc",
  missing_focus_keyword: "No KW",
  focus_kw_not_in_title: "KW != Title",
  low_seo_score: "Score <70",
  thin_content: "Thin Content",
  missing_thumbnail_alt: "No Img Alt",
  orphan_with_impressions: "Orphan",
  low_ctr_quick_win: "Low CTR",
  striking_distance: "Pos 8-25",
  tag_taxonomy_review: "Tag Review",
};

const FIELD_LABELS: Record<string, string> = {
  rank_math_focus_keyword: "Focus Keyword",
  rank_math_title: "SEO Title (45–60 chars)",
  rank_math_description: "Meta Description (135–158 chars)",
  thumbnail_alt: "Thumbnail Alt Text (≤125 chars)",
  rank_math_canonical_url: "Canonical URL",
  rank_math_robots: "Robots",
};

function formatAud(value: number): string {
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

function formatDate(iso: string | null): string {
  if (!iso) return "Unknown";
  return iso.slice(0, 10);
}

function displayFieldValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value.join(", ");
  return value ?? "";
}

function rmScoreColor(score: number | null | undefined): "success" | "warning" | "error" | "default" {
  if (score == null) return "default";
  if (score >= 81) return "success";
  if (score >= 51) return "warning";
  return "error";
}

function formatScoreDelta(before?: number | null, after?: number | null): string | null {
  if (before == null || after == null) return null;
  const diff = after - before;
  const sign = diff > 0 ? `+${diff}` : `${diff}`;
  return `${before} → ${after} (${sign})`;
}

export default function SeoPage() {
  const [tab, setTab] = useState<"backlog" | "proposals">("backlog");
  const [overview, setOverview] = useState<SeoOverview | null>(null);
  const [items, setItems] = useState<SeoBacklogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [proposals, setProposals] = useState<SeoProposal[]>([]);
  const [proposalsTotal, setProposalsTotal] = useState(0);
  const [proposalFilter, setProposalFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const [selected, setSelected] = useState<SeoBacklogItem | null>(null);
  const [activeProposal, setActiveProposal] = useState<SeoProposal | null>(null);
  const [editedChanges, setEditedChanges] = useState<Record<string, string>>({});

  const [entityType, setEntityType] = useState("");
  const [tier, setTier] = useState("");
  const [issueCode, setIssueCode] = useState("");
  const [backlogStatusFilter, setBacklogStatusFilter] = useState("");
  const [minImpressions, setMinImpressions] = useState(0);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<NonNullable<SeoBacklogQuery["sort_by"]>>("priority_score");

  const openProposal = (proposal: SeoProposal) => {
    setActiveProposal(proposal);
    const nextEdits: Record<string, string> = {};
    for (const [k, v] of Object.entries(proposal.proposed_changes || {})) {
      nextEdits[k] = displayFieldValue(v);
    }
    setEditedChanges(nextEdits);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, bl, propResp] = await Promise.all([
        getSeoOverview(),
        getSeoBacklog({
          entity_type: entityType || undefined,
          recommended_tier: tier || undefined,
          issue_code: issueCode || undefined,
          proposal_status: backlogStatusFilter || undefined,
          min_impressions: minImpressions || 0,
          search: search || undefined,
          sort_by: sortBy,
          sort_dir: sortBy === "gsc_avg_pos_90d" ? "asc" : "desc",
          limit: 100,
        }),
        listSeoProposals(proposalFilter || undefined),
      ]);
      setOverview(ov);
      setItems(bl.items);
      setTotal(bl.total);
      setProposals(propResp.items);
      setProposalsTotal(propResp.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [entityType, tier, issueCode, backlogStatusFilter, minImpressions, search, sortBy, proposalFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleGenerateDraft = async (item: SeoBacklogItem) => {
    setActionBusy(true);
    setError(null);
    setActionMessage(null);
    try {
      const proposal = await generateSeoProposal({
        entity_type: item.entity_type,
        entity_id: item.entity_id,
        context_metrics: {
          gsc_impr_90d: item.gsc_impr_90d,
          gsc_clicks_90d: item.gsc_clicks_90d,
          gsc_ctr_90d: item.gsc_ctr_90d,
          gsc_avg_pos_90d: item.gsc_avg_pos_90d,
          revenue_90d: item.revenue_90d,
          issue_codes: item.issue_codes,
        },
      });
      setSelected(null);
      setTab("proposals");
      openProposal(proposal);
      setActionMessage(`AI draft created for ${item.post_title || item.url}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleUpdateProposal = async (status: "approved" | "rejected") => {
    if (!activeProposal) return;
    setActionBusy(true);
    setError(null);
    setActionMessage(null);
    try {
      const updated = await updateSeoProposal(activeProposal.proposal_id, {
        status,
        proposed_changes: editedChanges,
      });
      openProposal(updated);
      setActionMessage(`Proposal marked ${status}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleApplyProposal = async (dryRun: boolean) => {
    if (!activeProposal) return;
    setActionBusy(true);
    setError(null);
    setActionMessage(null);
    try {
      const result = await applySeoProposal(activeProposal.proposal_id, dryRun);
      openProposal(result.proposal);
      const bScore = result.wp_result?.before_seo_score as number | undefined;
      const aScore = result.wp_result?.after_seo_score as number | undefined;
      const scoreInfo =
        bScore != null && aScore != null
          ? ` (RM Score: ${bScore} → ${aScore}${aScore - bScore >= 0 ? `, +${aScore - bScore}` : `, ${aScore - bScore}`})`
          : "";
      if (dryRun) {
        setActionMessage(`Dry-run check succeeded — no conflicts detected in WordPress${scoreInfo}.`);
      } else {
        const extras: string[] = [];
        if (scoreInfo) extras.push(`RM Score ${bScore} → ${aScore}`);
        extras.push("page cache purged");
        if (result.wp_result?.sitemap_updated) extras.push("XML sitemap <lastmod> updated");
        if (result.wp_result?.indexnow_submitted) extras.push("IndexNow notified");
        setActionMessage(`Changes applied to WordPress (${extras.join(", ")}).`);
      }
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleRollbackProposal = async () => {
    if (!activeProposal) return;
    setActionBusy(true);
    setError(null);
    setActionMessage(null);
    try {
      const result = await rollbackSeoProposal(activeProposal.proposal_id);
      openProposal(result.proposal);
      setActionMessage("Previous WordPress SEO values restored and cache purged.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleSyncSnapshot = async () => {
    setActionBusy(true);
    setError(null);
    setActionMessage(null);
    try {
      const res = await triggerSeoSync();
      const recalcNote =
        typeof res.recalculated_scores === "number"
          ? `, ${res.recalculated_scores} RM scores refreshed`
          : "";
      setActionMessage(`Snapshot synced (${res.written_rows} entities${recalcNote}).`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setActionBusy(false);
    }
  };

  const isAnalysisStale = (() => {
    if (!overview?.analysis_date) return false;
    const ageDays = (Date.now() - Date.parse(overview.analysis_date)) / (1000 * 60 * 60 * 24);
    return Number.isFinite(ageDays) && ageDays > 30;
  })();

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
        <Box>
          <Typography variant="h4">SEO Prioritisation Queue</Typography>
          <Typography color="text.secondary">
            Rank Math metadata, GSC performance, indexing status, AI drafts, and guarded WordPress updates.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" onClick={() => void handleSyncSnapshot()} disabled={loading || actionBusy}>
            Sync Snapshot
          </Button>
          <Button variant="outlined" onClick={() => void loadData()} disabled={loading || actionBusy}>
            Refresh
          </Button>
        </Stack>
      </Stack>

      {error ? (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      ) : null}

      {actionMessage ? (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setActionMessage(null)}>
          {actionMessage}
        </Alert>
      ) : null}

      {overview?.status === "empty" ? (
        <Alert severity="info" sx={{ mb: 2 }}>
          No SEO snapshot has been synced yet. Run <code>python -m scripts.sync_seo_snapshot</code> to populate BigQuery.
        </Alert>
      ) : null}

      {isAnalysisStale ? (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Rank Math site-wide SEO Analysis was last run on {formatDate(overview?.analysis_date ?? null)}. Re-run it in WordPress Admin after infrastructure fixes.
        </Alert>
      ) : null}

      {overview && overview.status === "ready" ? (
        <Grid container spacing={2} sx={{ mb: 2 }}>
          <Grid size={{ xs: 6, md: 3 }}>
            <Card>
              <CardContent>
                <Typography variant="overline" color="text.secondary">Tracked Entities</Typography>
                <Typography variant="h5">{overview.total_entities.toLocaleString()}</Typography>
                <Typography variant="caption" color="text.secondary" display="block">
                  {overview.summary.applied_entities ?? 0} applied · {overview.summary.pending_entities ?? 0} pending
                </Typography>
                {overview.summary.avg_seo_score != null ? (
                  <Typography variant="caption" color="success.main" fontWeight={600}>
                    Avg RM Score: {overview.summary.avg_seo_score}
                    {overview.summary.avg_score_gain != null
                      ? ` (${overview.summary.avg_score_gain >= 0 ? "+" : ""}${overview.summary.avg_score_gain} avg gain)`
                      : ""}
                  </Typography>
                ) : null}
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 6, md: 3 }}>
            <Card>
              <CardContent>
                <Typography variant="overline" color="text.secondary">Indexing / Canonical Issues</Typography>
                <Typography variant="h5" color="warning.main">
                  {overview.summary.indexing_issues}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Duplicate canonical or not indexed
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 6, md: 3 }}>
            <Card>
              <CardContent>
                <Typography variant="overline" color="text.secondary">Low-CTR Quick Wins</Typography>
                <Typography variant="h5" color="primary.main">
                  {overview.summary.low_ctr_quick_wins}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Pos 1–15, underperforming CTR
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 6, md: 3 }}>
            <Card>
              <CardContent>
                <Typography variant="overline" color="text.secondary">Striking Distance</Typography>
                <Typography variant="h5">{overview.summary.striking_distance}</Typography>
                <Typography variant="caption" color="text.secondary">
                  Positions 8–25 with &ge;100 impr
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      ) : null}

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
        <Tab value="backlog" label={`Backlog (${total})`} />
        <Tab value="proposals" label={`Proposals (${proposalsTotal || proposals.length})`} />
      </Tabs>

      {tab === "backlog" ? (
        <>
          <Paper sx={{ p: 2, mb: 2 }}>
            <Stack direction={{ xs: "column", md: "row" }} spacing={2} alignItems="center">
              <FormControl size="small" sx={{ minWidth: 150 }}>
                <InputLabel id="seo-entity-label">Entity Type</InputLabel>
                <Select labelId="seo-entity-label" label="Entity Type" value={entityType} onChange={(e) => setEntityType(e.target.value)}>
                  <MenuItem value="">All</MenuItem>
                  <MenuItem value="product">Products</MenuItem>
                  <MenuItem value="page">Pages</MenuItem>
                  <MenuItem value="post">Blog Posts</MenuItem>
                  <MenuItem value="product_cat">Product Categories</MenuItem>
                  <MenuItem value="product_tag">Product Tags</MenuItem>
                  <MenuItem value="category">Blog Categories</MenuItem>
                </Select>
              </FormControl>

              <FormControl size="small" sx={{ minWidth: 170 }}>
                <InputLabel id="seo-tier-label">Tier</InputLabel>
                <Select labelId="seo-tier-label" label="Tier" value={tier} onChange={(e) => setTier(e.target.value)}>
                  <MenuItem value="">All Tiers</MenuItem>
                  <MenuItem value="tier_1_ai_draft">Tier 1: AI Draft</MenuItem>
                  <MenuItem value="tier_2_config_rule">Tier 2: Config/Rule</MenuItem>
                </Select>
              </FormControl>

              <FormControl size="small" sx={{ minWidth: 170 }}>
                <InputLabel id="seo-issue-label">Issue</InputLabel>
                <Select labelId="seo-issue-label" label="Issue" value={issueCode} onChange={(e) => setIssueCode(e.target.value)}>
                  <MenuItem value="">All Issues</MenuItem>
                  {Object.entries(ISSUE_LABELS).map(([code, label]) => (
                    <MenuItem key={code} value={code}>{label}</MenuItem>
                  ))}
                </Select>
              </FormControl>

              <FormControl size="small" sx={{ minWidth: 165 }}>
                <InputLabel id="seo-workflow-label">Workflow</InputLabel>
                <Select
                  labelId="seo-workflow-label"
                  label="Workflow"
                  value={backlogStatusFilter}
                  onChange={(e) => setBacklogStatusFilter(e.target.value)}
                >
                  <MenuItem value="">All Items</MenuItem>
                  <MenuItem value="unactioned">Hide Applied</MenuItem>
                  <MenuItem value="none">No Proposal Yet</MenuItem>
                  <MenuItem value="draft">Draft</MenuItem>
                  <MenuItem value="approved">Approved</MenuItem>
                  <MenuItem value="applied">Applied</MenuItem>
                  <MenuItem value="rolled_back">Rolled Back</MenuItem>
                </Select>
              </FormControl>

              <FormControl size="small" sx={{ minWidth: 160 }}>
                <InputLabel id="seo-sort-label">Sort By</InputLabel>
                <Select
                  labelId="seo-sort-label"
                  label="Sort By"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as NonNullable<SeoBacklogQuery["sort_by"]>)}
                >
                  <MenuItem value="priority_score">Priority Score</MenuItem>
                  <MenuItem value="revenue_90d">90d Revenue</MenuItem>
                  <MenuItem value="gsc_impr_90d">90d Impressions</MenuItem>
                  <MenuItem value="gsc_ctr_90d">CTR</MenuItem>
                  <MenuItem value="gsc_avg_pos_90d">Best Position</MenuItem>
                  <MenuItem value="seo_score">Rank Math Score</MenuItem>
                </Select>
              </FormControl>

              <TextField
                size="small"
                type="number"
                label="Min Impr"
                value={minImpressions}
                onChange={(e) => setMinImpressions(Math.max(0, Number(e.target.value) || 0))}
                sx={{ width: 110 }}
              />

              <TextField
                size="small"
                label="Search title / URL / KW"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                sx={{ flexGrow: 1, minWidth: 180 }}
              />
            </Stack>
          </Paper>

          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            Showing {items.length} of {total} entities
          </Typography>

          <TableContainer component={Paper}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Score</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Tier</TableCell>
                  <TableCell>Entity</TableCell>
                  <TableCell align="right">RM Score</TableCell>
                  <TableCell align="right">90d Revenue</TableCell>
                  <TableCell align="right">Impr</TableCell>
                  <TableCell align="right">CTR</TableCell>
                  <TableCell align="right">Pos</TableCell>
                  <TableCell>Issues</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((item) => {
                  const tierInfo = TIER_LABELS[item.recommended_tier] ?? { label: item.recommended_tier, color: "default" as const };
                  const pStatus = item.latest_proposal_status ?? null;
                  return (
                    <TableRow
                      key={`${item.entity_type}-${item.entity_id}`}
                      hover
                      sx={{ cursor: "pointer", opacity: pStatus === "applied" ? 0.85 : 1 }}
                      onClick={() => setSelected(item)}
                    >
                      <TableCell><strong>{item.priority_score.toFixed(1)}</strong></TableCell>
                      <TableCell>
                        {pStatus ? (
                          <Chip
                            size="small"
                            label={pStatus}
                            color={PROPOSAL_STATUS_COLORS[pStatus] ?? "default"}
                          />
                        ) : (
                          <Typography variant="caption" color="text.secondary">—</Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Chip size="small" label={tierInfo.label} color={tierInfo.color} variant="outlined" />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>
                          {item.post_title || item.url}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {item.entity_type} · {item.url}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        {item.seo_score != null ? (
                          <Stack alignItems="flex-end" spacing={0.25}>
                            <Chip
                              size="small"
                              label={item.seo_score}
                              color={rmScoreColor(item.seo_score)}
                            />
                            {pStatus === "applied" &&
                            formatScoreDelta(item.latest_before_seo_score, item.latest_after_seo_score) ? (
                              <Typography variant="caption" color="success.main" sx={{ whiteSpace: "nowrap" }}>
                                {formatScoreDelta(item.latest_before_seo_score, item.latest_after_seo_score)}
                              </Typography>
                            ) : null}
                          </Stack>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell align="right">{item.revenue_90d > 0 ? formatAud(item.revenue_90d) : "—"}</TableCell>
                      <TableCell align="right">{item.gsc_impr_90d.toLocaleString()}</TableCell>
                      <TableCell align="right">{item.gsc_impr_90d > 0 ? `${(item.gsc_ctr_90d * 100).toFixed(2)}%` : "—"}</TableCell>
                      <TableCell align="right">{item.gsc_avg_pos_90d != null ? item.gsc_avg_pos_90d.toFixed(1) : "—"}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                          {item.issue_codes.slice(0, 4).map((code) => (
                            <Chip key={code} size="small" label={ISSUE_LABELS[code] ?? code} />
                          ))}
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {!loading && items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} align="center" sx={{ py: 4 }}>
                      <Typography color="text.secondary">No matching SEO entities.</Typography>
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </TableContainer>
        </>
      ) : (
        <>
          <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2 }}>
            <FormControl size="small" sx={{ minWidth: 180 }}>
              <InputLabel id="seo-prop-status-label">Proposal Status</InputLabel>
              <Select
                labelId="seo-prop-status-label"
                label="Proposal Status"
                value={proposalFilter}
                onChange={(e) => setProposalFilter(e.target.value)}
              >
                <MenuItem value="">All</MenuItem>
                <MenuItem value="draft">Draft</MenuItem>
                <MenuItem value="approved">Approved</MenuItem>
                <MenuItem value="applied">Applied</MenuItem>
                <MenuItem value="rejected">Rejected</MenuItem>
                <MenuItem value="rolled_back">Rolled Back</MenuItem>
              </Select>
            </FormControl>
          </Stack>

          <TableContainer component={Paper}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Status</TableCell>
                  <TableCell>Entity</TableCell>
                  <TableCell>RM Score</TableCell>
                  <TableCell>Fields</TableCell>
                  <TableCell>Model</TableCell>
                  <TableCell>Updated</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {proposals.map((prop) => (
                  <TableRow
                    key={prop.proposal_id}
                    hover
                    sx={{ cursor: "pointer" }}
                    onClick={() => openProposal(prop)}
                  >
                    <TableCell>
                      <Chip
                        size="small"
                        label={prop.status}
                        color={PROPOSAL_STATUS_COLORS[prop.status] ?? "default"}
                      />
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>
                        {prop.post_title || prop.url}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {prop.entity_type} #{prop.entity_id}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>
                      {formatScoreDelta(prop.before_seo_score, prop.after_seo_score) ??
                        (prop.before_seo_score != null ? `${prop.before_seo_score} (before)` : "—")}
                    </TableCell>
                    <TableCell>{Object.keys(prop.proposed_changes || {}).join(", ")}</TableCell>
                    <TableCell>{prop.model_name || "—"}</TableCell>
                    <TableCell>{formatDate(prop.updated_at)}</TableCell>
                  </TableRow>
                ))}
                {!loading && proposals.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} align="center" sx={{ py: 4 }}>
                      <Typography color="text.secondary">
                        No SEO proposals yet. Select an item in the Backlog tab and click "Draft AI Improvements".
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </TableContainer>
        </>
      )}

      <Drawer anchor="right" open={Boolean(selected)} onClose={() => setSelected(null)}>
        {selected ? (
          <Box sx={{ width: 440, maxWidth: "92vw", p: 3 }}>
            <Typography variant="h6" gutterBottom>
              {selected.post_title || selected.url}
            </Typography>
            <Link
              href={`https://naturalyield.com.au${selected.url}`}
              target="_blank"
              rel="noreferrer"
              variant="body2"
            >
              https://naturalyield.com.au{selected.url}
            </Link>

            <Stack spacing={2} sx={{ mt: 2 }}>
              {selected.latest_proposal_id ? (
                <Button
                  variant="outlined"
                  onClick={() => {
                    const match = proposals.find((p) => p.proposal_id === selected.latest_proposal_id);
                    if (match) {
                      setSelected(null);
                      openProposal(match);
                    } else {
                      setSelected(null);
                      setTab("proposals");
                    }
                  }}
                >
                  Open Latest Proposal ({selected.latest_proposal_status})
                </Button>
              ) : null}
              <Button
                variant="contained"
                onClick={() => void handleGenerateDraft(selected)}
                disabled={actionBusy}
              >
                {actionBusy ? "Generating..." : "Draft AI Improvements"}
              </Button>

              <Divider />

              <Box>
                <Typography variant="subtitle2">Priority Reasons ({selected.priority_score.toFixed(1)})</Typography>
                <Stack spacing={0.5} sx={{ mt: 0.5 }}>
                  {selected.priority_reasons.map((r, i) => (
                    <Typography key={i} variant="body2" color="text.secondary">• {r}</Typography>
                  ))}
                </Stack>
              </Box>
              <Box>
                <Typography variant="subtitle2">Current Rank Math Metadata</Typography>
                <Typography variant="body2"><strong>Focus KW:</strong> {selected.focus_keyword || "(missing)"}</Typography>
                <Typography variant="body2"><strong>SEO Title:</strong> {selected.rm_title || "(missing)"}</Typography>
                <Typography variant="body2"><strong>Meta Desc:</strong> {selected.rm_description || "(missing)"}</Typography>
                <Typography variant="body2"><strong>Coverage:</strong> {selected.coverage_state || "(none)"}</Typography>
                <Typography variant="body2"><strong>Incoming Links:</strong> {selected.incoming_link_count ?? 0}</Typography>
              </Box>
            </Stack>
          </Box>
        ) : null}
      </Drawer>

      <Drawer anchor="right" open={Boolean(activeProposal)} onClose={() => setActiveProposal(null)}>
        {activeProposal ? (
          <Box sx={{ width: 560, maxWidth: "95vw", p: 3 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
              <Typography variant="h6">
                {activeProposal.post_title || activeProposal.url}
              </Typography>
              <Chip
                size="small"
                label={activeProposal.status}
                color={PROPOSAL_STATUS_COLORS[activeProposal.status] ?? "default"}
              />
            </Stack>
            <Typography variant="caption" color="text.secondary" display="block">
              {activeProposal.entity_type} #{activeProposal.entity_id} · {activeProposal.model_name}
            </Typography>
            {formatScoreDelta(activeProposal.before_seo_score, activeProposal.after_seo_score) ? (
              <Chip
                size="small"
                color={rmScoreColor(activeProposal.after_seo_score)}
                label={`RM Score: ${formatScoreDelta(activeProposal.before_seo_score, activeProposal.after_seo_score)}`}
                sx={{ mt: 1 }}
              />
            ) : activeProposal.before_seo_score != null ? (
              <Chip
                size="small"
                variant="outlined"
                label={`Current RM Score: ${activeProposal.before_seo_score}`}
                sx={{ mt: 1 }}
              />
            ) : null}

            {activeProposal.rationale ? (
              <Alert severity="info" sx={{ my: 2 }}>
                {activeProposal.rationale}
              </Alert>
            ) : null}

            <Stack spacing={2} sx={{ mt: 2 }}>
              {Object.keys(activeProposal.proposed_changes || {}).map((field) => {
                const beforeVal = displayFieldValue(activeProposal.expected_before?.[field]);
                const afterVal = editedChanges[field] ?? "";
                const readOnly = activeProposal.status === "applied" || activeProposal.status === "rolled_back";
                return (
                  <Paper key={field} variant="outlined" sx={{ p: 2 }}>
                    <Typography variant="subtitle2" gutterBottom>
                      {FIELD_LABELS[field] ?? field}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Current: {beforeVal || "(empty)"}
                    </Typography>
                    <TextField
                      fullWidth
                      multiline={field === "rank_math_description"}
                      rows={field === "rank_math_description" ? 3 : 1}
                      size="small"
                      sx={{ mt: 1 }}
                      value={afterVal}
                      disabled={readOnly || actionBusy}
                      helperText={`${afterVal.length} chars`}
                      onChange={(e) =>
                        setEditedChanges((prev) => ({ ...prev, [field]: e.target.value }))
                      }
                    />
                  </Paper>
                );
              })}

              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                {(activeProposal.status === "draft" || activeProposal.status === "rejected") ? (
                  <>
                    <Button
                      variant="contained"
                      disabled={actionBusy}
                      onClick={() => void handleUpdateProposal("approved")}
                    >
                      Save &amp; Approve
                    </Button>
                    <Button
                      variant="outlined"
                      color="error"
                      disabled={actionBusy}
                      onClick={() => void handleUpdateProposal("rejected")}
                    >
                      Reject
                    </Button>
                  </>
                ) : null}

                {(activeProposal.status === "draft" || activeProposal.status === "approved") ? (
                  <Button
                    variant="outlined"
                    disabled={actionBusy}
                    onClick={() => void handleApplyProposal(true)}
                  >
                    Dry Run Check
                  </Button>
                ) : null}

                {activeProposal.status === "approved" ? (
                  <Button
                    variant="contained"
                    color="success"
                    disabled={actionBusy}
                    onClick={() => void handleApplyProposal(false)}
                  >
                    Apply to WordPress
                  </Button>
                ) : null}

                {activeProposal.status === "applied" ? (
                  <Button
                    variant="outlined"
                    color="warning"
                    disabled={actionBusy}
                    onClick={() => void handleRollbackProposal()}
                  >
                    Rollback
                  </Button>
                ) : null}
              </Stack>
            </Stack>
          </Box>
        ) : null}
      </Drawer>
    </Box>
  );
}
