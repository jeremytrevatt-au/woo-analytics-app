import { ChangeEvent, DragEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  CircularProgress,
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
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  applyHarvesterProposal,
  autoMatchHarvesterProposals,
  bulkApplyHarvesterProposals,
  createHarvesterProposalFromSourceProduct,
  createHarvesterProposalFromUrl,
  getHarvesterBacklog,
  getHarvesterOverview,
  HarvesterBacklogItem,
  HarvesterCandidateImage,
  HarvesterOverview,
  HarvesterScope,
  HarvesterSourceSearchItem,
  refreshHarvesterFeeds,
  rollbackHarvesterProposal,
  searchHarvesterSources,
  syncHarvesterSource,
  updateHarvesterProposal,
  uploadAndApplyHarvesterImage,
} from "../api/harvesterApi";

const SOURCE_LABELS: Record<string, string> = {
  bootstrap_farmer: "Bootstrap Farmer",
  greenstalk: "GreenStalk",
  ladbrooke: "Ladbrooke",
  quality_products: "Quality Products",
  istock: "iStock Licensed",
  urban_greens: "Urban Greens",
  aquatree: "Aquatree",
  manual: "Manual / Seeds",
};

const STATUS_COLORS: Record<string, "default" | "primary" | "success" | "warning" | "error"> = {
  draft: "primary",
  approved: "primary",
  applied: "success",
  rejected: "error",
  rolled_back: "warning",
};

function readFileAsDataUrlAndDimensions(
  file: File
): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const img = new Image();
      img.onerror = () => reject(new Error(`${file.name} is not a valid image.`));
      img.onload = () => {
        resolve({ dataUrl, width: img.naturalWidth, height: img.naturalHeight });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export default function ProductHarvesterPage() {
  const [overview, setOverview] = useState<HarvesterOverview | null>(null);
  const [items, setItems] = useState<HarvesterBacklogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [scope, setScope] = useState<HarvesterScope>("active_primary");
  const [sourceFilter, setSourceFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");

  const [selectedProposalIds, setSelectedProposalIds] = useState<Record<string, boolean>>({});

  // Candidate Search / URL Drawer state
  const [drawerItem, setDrawerItem] = useState<HarvesterBacklogItem | null>(null);
  const [drawerSourceKey, setDrawerSourceKey] = useState("bootstrap_farmer");
  const [drawerQuery, setDrawerQuery] = useState("");
  const [drawerSearchResults, setDrawerSearchResults] = useState<HarvesterSourceSearchItem[]>([]);
  const [drawerSearching, setDrawerSearching] = useState(false);
  const [drawerUrl, setDrawerUrl] = useState("");
  const [dragActive, setDragActive] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, bl] = await Promise.all([
        getHarvesterOverview(),
        getHarvesterBacklog({
          scope,
          source_key: sourceFilter || undefined,
          proposal_status: statusFilter || undefined,
          search: search || undefined,
        }),
      ]);
      setOverview(ov);
      setItems(bl.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Product Harvester data.");
    } finally {
      setLoading(false);
    }
  }, [scope, sourceFilter, statusFilter, search]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const actionableProposals = useMemo(
    () =>
      items
        .map((it) => it.proposal)
        .filter((p): p is NonNullable<typeof p> => Boolean(p && (p.status === "draft" || p.status === "approved"))),
    [items]
  );

  const checkedIds = useMemo(
    () => actionableProposals.map((p) => p.proposal_id).filter((id) => selectedProposalIds[id]),
    [actionableProposals, selectedProposalIds]
  );

  const handleSyncSource = async (sourceKey: string, label: string) => {
    setBusyMessage(`Syncing ${label} product catalogue...`);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await syncHarvesterSource(sourceKey);
      setSuccessMsg(
        `Synced ${label}: ${res.total_products} products (${res.new_products} new, ${res.changed_products} updated).`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to sync ${label}`);
    } finally {
      setBusyMessage(null);
    }
  };

  const handleAutoMatch = async () => {
    setBusyMessage("Harvesting supplier catalogues & matching high-resolution product images...");
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await autoMatchHarvesterProposals({
        scope,
        source_key: sourceFilter || undefined,
        sync_missing_sources: true,
      });
      setSuccessMsg(
        `Matched ${res.created_proposals} of ${res.evaluated_items} eligible items` +
          (res.synced_sources.length ? ` (auto-synced: ${res.synced_sources.join(", ")})` : "") +
          "."
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Auto-match failed.");
    } finally {
      setBusyMessage(null);
    }
  };

  const handleSelectCandidateThumb = async (
    proposalId: string,
    cand: HarvesterCandidateImage
  ) => {
    setError(null);
    try {
      const updated = await updateHarvesterProposal(proposalId, {
        selected_image_url: cand.url,
        selected_width: cand.width,
        selected_height: cand.height,
      });
      setItems((prev) =>
        prev.map((it) => (it.proposal?.proposal_id === proposalId ? { ...it, proposal: updated } : it))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to switch candidate image.");
    }
  };

  const handleApplySingle = async (proposalId: string, title: string) => {
    setBusyMessage(`Applying >=500×500px image to "${title}" in WordPress...`);
    setError(null);
    setSuccessMsg(null);
    try {
      await applyHarvesterProposal(proposalId);
      setSuccessMsg(`Applied new high-res image to "${title}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply image.");
    } finally {
      setBusyMessage(null);
    }
  };

  const handleRejectSingle = async (proposalId: string) => {
    setError(null);
    try {
      await updateHarvesterProposal(proposalId, { status: "rejected" });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reject proposal.");
    }
  };

  const handleRollbackSingle = async (proposalId: string, title: string) => {
    setBusyMessage(`Rolling back image on "${title}"...`);
    setError(null);
    try {
      await rollbackHarvesterProposal(proposalId);
      setSuccessMsg(`Rolled back image on "${title}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to roll back image.");
    } finally {
      setBusyMessage(null);
    }
  };

  const handleBulkApply = async () => {
    const ids = checkedIds.length > 0 ? checkedIds : actionableProposals.map((p) => p.proposal_id);
    if (ids.length === 0) return;
    setBusyMessage(`Applying ${ids.length} proposed image(s) to WordPress...`);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await bulkApplyHarvesterProposals(ids);
      setSelectedProposalIds({});
      if (res.error_count > 0) {
        setError(
          `Applied ${res.applied_count}, failed ${res.error_count}: ${res.errors[0]?.error || "Unknown error"}`
        );
      } else {
        setSuccessMsg(`Applied ${res.applied_count} high-resolution product image(s) to WordPress.`);
      }
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bulk apply failed.");
    } finally {
      setBusyMessage(null);
    }
  };

  const handleRefreshFeeds = async () => {
    setBusyMessage("Queuing active Google Merchant Centre XML feeds for regeneration...");
    setError(null);
    try {
      const res = await refreshHarvesterFeeds();
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to queue feed refresh.");
    } finally {
      setBusyMessage(null);
    }
  };

  const handleSingleFileUpload = async (item: HarvesterBacklogItem, file: File) => {
    setBusyMessage(`Validating & uploading "${file.name}" for "${item.title}"...`);
    setError(null);
    setSuccessMsg(null);
    try {
      const { dataUrl, width, height } = await readFileAsDataUrlAndDimensions(file);
      if (width < 500 || height < 500) {
        throw new Error(`"${file.name}" is ${width}×${height}px — must be at least 500×500px.`);
      }
      await uploadAndApplyHarvesterImage({
        entity_type: item.entity_type,
        entity_id: item.entity_id,
        parent_id: item.parent_id,
        role: item.role,
        sku: item.sku,
        entity_title: item.title,
        current_attachment_id: item.current_attachment_id,
        current_image_url: item.current_image_url,
        current_width: item.current_width,
        current_height: item.current_height,
        source_key: item.istock_asset_id ? "istock" : "manual",
        filename: file.name,
        image_base64: dataUrl,
        alt_text: item.current_alt || item.title,
      });
      setSuccessMsg(`Uploaded & applied "${file.name}" (${width}×${height}px) to "${item.title}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusyMessage(null);
    }
  };

  const handleBulkIstockFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setError(null);
    setSuccessMsg(null);
    let appliedCount = 0;
    const unmatchedNames: string[] = [];

    for (const file of files) {
      const idMatch = file.name.match(/(\d{6,12})/);
      const assetId = idMatch ? idMatch[1] : null;
      const matchingItems = assetId
        ? items.filter((it) => it.istock_asset_id === assetId)
        : [];

      if (matchingItems.length === 0) {
        unmatchedNames.push(file.name);
        continue;
      }

      try {
        const { dataUrl, width, height } = await readFileAsDataUrlAndDimensions(file);
        if (width < 500 || height < 500) {
          unmatchedNames.push(`${file.name} (${width}×${height}px < 500×500)`);
          continue;
        }
        for (const target of matchingItems) {
          setBusyMessage(`Uploading & applying iStock #${assetId} (${width}×${height}px) to "${target.title}"...`);
          await uploadAndApplyHarvesterImage({
            entity_type: target.entity_type,
            entity_id: target.entity_id,
            parent_id: target.parent_id,
            role: target.role,
            sku: target.sku,
            entity_title: target.title,
            current_attachment_id: target.current_attachment_id,
            current_image_url: target.current_image_url,
            current_width: target.current_width,
            current_height: target.current_height,
            source_key: "istock",
            filename: file.name,
            image_base64: dataUrl,
            alt_text: target.current_alt || target.title,
          });
          appliedCount += 1;
        }
      } catch (err) {
        unmatchedNames.push(`${file.name} (${err instanceof Error ? err.message : "error"})`);
      }
    }

    setBusyMessage(null);
    if (appliedCount > 0) {
      setSuccessMsg(
        `Applied ${appliedCount} iStock image(s)` +
          (unmatchedNames.length ? `. Skipped/unmatched: ${unmatchedNames.join(", ")}` : ".")
      );
      await loadAll();
    } else if (unmatchedNames.length > 0) {
      setError(
        `Could not auto-match dropped file(s) by iStock ID in current view: ${unmatchedNames.join(", ")}. Ensure filenames contain the numeric iStock ID (e.g. iStock-836603106.jpg) or use a row's Upload button.`
      );
    }
  };

  const openSearchDrawer = (item: HarvesterBacklogItem) => {
    setDrawerItem(item);
    const defaultSrc = ["bootstrap_farmer", "greenstalk", "ladbrooke"].includes(item.inferred_source_key)
      ? item.inferred_source_key
      : "bootstrap_farmer";
    setDrawerSourceKey(defaultSrc);
    const cleanQ = item.base_title
      .replace(/Bootstrap Farmer|Greenstalk|Ladbrooke/gi, "")
      .replace(/\|/g, " ")
      .trim()
      .split(/\s+/)
      .slice(0, 3)
      .join(" ");
    setDrawerQuery(cleanQ);
    setDrawerUrl("");
    setDrawerSearchResults([]);
  };

  const runDrawerSearch = async () => {
    setDrawerSearching(true);
    setError(null);
    try {
      const res = await searchHarvesterSources(drawerSourceKey, drawerQuery);
      setDrawerSearchResults(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Supplier search failed.");
    } finally {
      setDrawerSearching(false);
    }
  };

  const handlePickSourceProductImage = async (
    sp: HarvesterSourceSearchItem,
    chosenImg: { url: string; width: number; height: number; alt?: string }
  ) => {
    if (!drawerItem) return;
    setBusyMessage(`Creating proposal for "${drawerItem.title}"...`);
    setError(null);
    try {
      await createHarvesterProposalFromSourceProduct({
        entity_type: drawerItem.entity_type,
        entity_id: drawerItem.entity_id,
        parent_id: drawerItem.parent_id,
        role: drawerItem.role,
        sku: drawerItem.sku,
        entity_title: drawerItem.title,
        current_attachment_id: drawerItem.current_attachment_id,
        current_image_url: drawerItem.current_image_url,
        current_width: drawerItem.current_width,
        current_height: drawerItem.current_height,
        source_key: sp.source_key,
        external_product_id: sp.external_product_id,
        source_product_title: sp.title,
        source_product_url: sp.source_url,
        selected_image_url: chosenImg.url,
        selected_width: chosenImg.width,
        selected_height: chosenImg.height,
        selected_alt_text: drawerItem.current_alt || drawerItem.title,
        candidate_images: sp.images.map((im) => ({
          url: im.url,
          width: im.width,
          height: im.height,
          alt: im.alt || sp.title,
          label: `${im.width}×${im.height}`,
        })),
      });
      setDrawerItem(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save candidate proposal.");
    } finally {
      setBusyMessage(null);
    }
  };

  const handleExtractFromUrl = async () => {
    if (!drawerItem || !drawerUrl.trim()) return;
    setBusyMessage(`Extracting >=500×500px images from URL...`);
    setError(null);
    try {
      await createHarvesterProposalFromUrl({
        entity_type: drawerItem.entity_type,
        entity_id: drawerItem.entity_id,
        parent_id: drawerItem.parent_id,
        role: drawerItem.role,
        sku: drawerItem.sku,
        entity_title: drawerItem.title,
        current_attachment_id: drawerItem.current_attachment_id,
        current_image_url: drawerItem.current_image_url,
        current_width: drawerItem.current_width,
        current_height: drawerItem.current_height,
        target_url: drawerUrl.trim(),
        alt_text: drawerItem.current_alt || drawerItem.title,
      });
      setDrawerItem(null);
      setSuccessMsg(`Extracted high-resolution candidate(s) for "${drawerItem.title}".`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "URL extraction failed.");
    } finally {
      setBusyMessage(null);
    }
  };

  const syncableSources = (overview?.sources || []).filter((s) => s.supports_catalog_sync);
  const draftAndApprovedCount =
    (overview?.proposal_counts?.draft || 0) + (overview?.proposal_counts?.approved || 0);
  const appliedCount = overview?.proposal_counts?.applied || 0;

  return (
    <Stack spacing={3}>
      <Stack
        direction={{ xs: "column", md: "row" }}
        justifyContent="space-between"
        alignItems={{ xs: "flex-start", md: "center" }}
        spacing={2}
      >
        <Box>
          <Typography variant="h4" fontWeight={700}>
            Product Harvester
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Automated supplier catalogue harvesting &amp; Google Merchant Centre (&ge;500&times;500px) image matching
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.5} flexWrap="wrap">
          <Button variant="contained" onClick={() => void handleAutoMatch()} disabled={Boolean(busyMessage)}>
            Auto-Match Visible Queue
          </Button>
          <Button
            variant="contained"
            color="success"
            disabled={Boolean(busyMessage) || actionableProposals.length === 0}
            onClick={() => void handleBulkApply()}
          >
            {checkedIds.length > 0
              ? `Apply Checked (${checkedIds.length})`
              : `Apply All Ready (${actionableProposals.length})`}
          </Button>
          <Button variant="outlined" onClick={() => void handleRefreshFeeds()} disabled={Boolean(busyMessage)}>
            Refresh GMC Feeds ({overview?.active_feeds?.length || 0})
          </Button>
        </Stack>
      </Stack>

      {busyMessage && (
        <Alert severity="info" icon={<CircularProgress size={18} />}>
          {busyMessage}
        </Alert>
      )}
      {error && (
        <Alert severity="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      {successMsg && (
        <Alert severity="success" onClose={() => setSuccessMsg(null)}>
          {successMsg}
        </Alert>
      )}

      {/* KPI Summary Cards */}
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="caption" color="text.secondary">
                In-Stock Primary &lt;500&times;500px
              </Typography>
              <Typography variant="h4" fontWeight={700} color="error.main">
                {overview?.summary?.primary_active_under_min ?? "—"}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Unique attachments needing &ge;500px
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="caption" color="text.secondary">
                iStock Licensed Re-downloads
              </Typography>
              <Typography variant="h4" fontWeight={700} color="warning.main">
                {overview?.summary?.istock_under_min ?? "—"}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Auto-parsed asset IDs ready to drop
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="caption" color="text.secondary">
                Proposals Ready to Apply
              </Typography>
              <Typography variant="h4" fontWeight={700} color="primary.main">
                {draftAndApprovedCount}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Verified &ge;500&times;500px supplier matches
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="caption" color="text.secondary">
                Applied High-Res Replacements
              </Typography>
              <Typography variant="h4" fontWeight={700} color="success.main">
                {appliedCount}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Gallery-only &lt;500px remaining: {overview?.summary?.gallery_only_under_min ?? "—"}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Supplier Catalogue Connectors & iStock Dropzone */}
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 7 }}>
          <Paper variant="outlined" sx={{ p: 2, height: "100%" }}>
            <Typography variant="subtitle2" fontWeight={700} gutterBottom>
              Authorised Supplier Catalogue Connectors
            </Typography>
            <Stack spacing={1.2}>
              {syncableSources.map((src) => (
                <Stack
                  key={src.source_key}
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  sx={{ py: 0.5 }}
                >
                  <Box>
                    <Typography component="div" variant="body2" fontWeight={600}>
                      {src.label}{" "}
                      <Chip
                        size="small"
                        label={`${src.product_count} products cached`}
                        color={src.product_count > 0 ? "success" : "default"}
                        sx={{ ml: 1 }}
                      />
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {src.base_url} &bull;{" "}
                      {src.last_harvested_at
                        ? `Last synced ${src.last_harvested_at.slice(0, 16).replace("T", " ")} UTC`
                        : "Not synced yet"}
                    </Typography>
                  </Box>
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={Boolean(busyMessage)}
                    onClick={() => void handleSyncSource(src.source_key, src.label)}
                  >
                    Sync Catalogue
                  </Button>
                </Stack>
              ))}
            </Stack>
          </Paper>
        </Grid>
        <Grid size={{ xs: 12, md: 5 }}>
          <Paper
            variant="outlined"
            onDragOver={(e: DragEvent<HTMLDivElement>) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e: DragEvent<HTMLDivElement>) => {
              e.preventDefault();
              setDragActive(false);
              if (e.dataTransfer.files?.length) {
                void handleBulkIstockFiles(e.dataTransfer.files);
              }
            }}
            sx={{
              p: 2,
              height: "100%",
              borderStyle: "dashed",
              borderWidth: 2,
              borderColor: dragActive ? "primary.main" : "divider",
              bgcolor: dragActive ? "action.hover" : "background.paper",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              alignItems: "center",
              textAlign: "center",
            }}
          >
            <Typography variant="subtitle2" fontWeight={700}>
              Bulk iStock Re-Download Dropzone
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, mb: 1.5 }}>
              Click any row&apos;s <strong>Open iStock #ID</strong> link while signed into iStock to re-download your
              licensed original, then drop 1 or multiple <code>iStock-*.jpg</code> files here to auto-match &amp; apply!
            </Typography>
            <Button variant="outlined" size="small" component="label" disabled={Boolean(busyMessage)}>
              Select iStock Files...
              <input
                type="file"
                hidden
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  if (e.target.files?.length) {
                    void handleBulkIstockFiles(e.target.files);
                    e.target.value = "";
                  }
                }}
              />
            </Button>
          </Paper>
        </Grid>
      </Grid>

      {/* Filters */}
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <FormControl fullWidth size="small">
              <InputLabel>Image Scope</InputLabel>
              <Select
                label="Image Scope"
                value={scope}
                onChange={(e) => setScope(e.target.value as HarvesterScope)}
              >
                <MenuItem value="active_primary">In-Stock / Backorder Primary (&lt;500px)</MenuItem>
                <MenuItem value="oos_primary">Out-of-Stock Primary (&lt;500px)</MenuItem>
                <MenuItem value="gallery">Gallery Images (&lt;500px)</MenuItem>
                <MenuItem value="all">All &lt;500&times;500px Usages</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <FormControl fullWidth size="small">
              <InputLabel>Source / Supplier</InputLabel>
              <Select
                label="Source / Supplier"
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
              >
                <MenuItem value="">All Sources</MenuItem>
                <MenuItem value="bootstrap_farmer">Bootstrap Farmer</MenuItem>
                <MenuItem value="greenstalk">GreenStalk</MenuItem>
                <MenuItem value="ladbrooke">Ladbrooke</MenuItem>
                <MenuItem value="quality_products">Quality Products (Burgon &amp; Ball / Sophie Conran)</MenuItem>
                <MenuItem value="istock">iStock Licensed Library</MenuItem>
                <MenuItem value="urban_greens">Urban Greens</MenuItem>
                <MenuItem value="manual">Manual / Other Seeds</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 2.5 }}>
            <FormControl fullWidth size="small">
              <InputLabel>Match Status</InputLabel>
              <Select
                label="Match Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <MenuItem value="">All Statuses</MenuItem>
                <MenuItem value="unmatched">Unmatched</MenuItem>
                <MenuItem value="draft">Draft Proposed</MenuItem>
                <MenuItem value="approved">Approved</MenuItem>
                <MenuItem value="applied">Applied</MenuItem>
                <MenuItem value="rejected">Rejected</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3.5 }}>
            <TextField
              fullWidth
              size="small"
              label="Search Product, SKU, or iStock ID"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </Grid>
        </Grid>
      </Paper>

      {/* Side-by-Side Comparison Table */}
      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell padding="checkbox">
                <Checkbox
                  size="small"
                  indeterminate={checkedIds.length > 0 && checkedIds.length < actionableProposals.length}
                  checked={actionableProposals.length > 0 && checkedIds.length === actionableProposals.length}
                  onChange={(e) => {
                    if (e.target.checked) {
                      const next: Record<string, boolean> = {};
                      actionableProposals.forEach((p) => {
                        next[p.proposal_id] = true;
                      });
                      setSelectedProposalIds(next);
                    } else {
                      setSelectedProposalIds({});
                    }
                  }}
                />
              </TableCell>
              <TableCell sx={{ width: "36%" }}>Current WooCommerce Product &amp; Image</TableCell>
              <TableCell sx={{ width: "42%" }}>Proposed High-Res Candidate (&ge;500&times;500px)</TableCell>
              <TableCell align="right" sx={{ width: "22%" }}>
                Actions
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={4} align="center" sx={{ py: 5 }}>
                  <CircularProgress size={26} />
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} align="center" sx={{ py: 5 }}>
                  <Typography color="text.secondary">
                    No product images matching current filter criteria!
                  </Typography>
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => {
                const prop = item.proposal;
                const canCheck = Boolean(prop && (prop.status === "draft" || prop.status === "approved"));
                const rowKey = `${item.entity_type}-${item.entity_id}-${item.role}-${item.current_attachment_id}`;

                return (
                  <TableRow key={rowKey} hover sx={{ verticalAlign: "top" }}>
                    <TableCell padding="checkbox">
                      {canCheck && prop && (
                        <Checkbox
                          size="small"
                          checked={Boolean(selectedProposalIds[prop.proposal_id])}
                          onChange={(e) =>
                            setSelectedProposalIds((prev) => ({
                              ...prev,
                              [prop.proposal_id]: e.target.checked,
                            }))
                          }
                        />
                      )}
                    </TableCell>

                    {/* Left: Current WooCommerce Product */}
                    <TableCell>
                      <Stack direction="row" spacing={1.5} alignItems="flex-start">
                        <Box
                          component="img"
                          src={item.current_image_url}
                          alt={item.current_alt || item.title}
                          sx={{
                            width: 72,
                            height: 72,
                            objectFit: "cover",
                            borderRadius: 1,
                            border: "1px solid",
                            borderColor: "divider",
                            bgcolor: "grey.100",
                            flexShrink: 0,
                          }}
                        />
                        <Box sx={{ minWidth: 0 }}>
                          <Link
                            href={item.permalink}
                            target="_blank"
                            rel="noopener noreferrer"
                            underline="hover"
                            fontWeight={600}
                            variant="body2"
                          >
                            {item.title}
                          </Link>
                          <Stack direction="row" spacing={0.75} flexWrap="wrap" sx={{ mt: 0.5, gap: 0.5 }}>
                            <Chip
                              size="small"
                              color="error"
                              label={`${item.current_width}×${item.current_height}px`}
                            />
                            <Chip
                              size="small"
                              variant="outlined"
                              label={SOURCE_LABELS[item.inferred_source_key] || item.inferred_source_key}
                            />
                            {item.sku && <Chip size="small" label={`SKU: ${item.sku}`} />}
                            <Chip size="small" label={item.role} />
                          </Stack>
                          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
                            Att #{item.current_attachment_id} &bull; {item.current_file}
                          </Typography>
                          {item.istock_url && (
                            <Button
                              size="small"
                              variant="outlined"
                              color="warning"
                              href={item.istock_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              sx={{ mt: 0.75, textTransform: "none" }}
                            >
                              Open iStock #{item.istock_asset_id} &#8599;
                            </Button>
                          )}
                        </Box>
                      </Stack>
                    </TableCell>

                    {/* Middle: Proposed Candidate */}
                    <TableCell>
                      {prop ? (
                        <Stack direction="row" spacing={1.5} alignItems="flex-start">
                          <Link
                            href={prop.applied_image_url || prop.selected_image_url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <Box
                              component="img"
                              src={prop.applied_image_url || prop.selected_image_url}
                              alt={prop.selected_alt_text}
                              sx={{
                                width: 84,
                                height: 84,
                                objectFit: "contain",
                                borderRadius: 1,
                                border: "2px solid",
                                borderColor: prop.status === "applied" ? "success.main" : "primary.main",
                                bgcolor: "common.white",
                                flexShrink: 0,
                              }}
                            />
                          </Link>
                          <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                            <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" sx={{ gap: 0.5 }}>
                              <Chip
                                size="small"
                                color={STATUS_COLORS[prop.status] || "default"}
                                label={prop.status.toUpperCase()}
                              />
                              <Chip
                                size="small"
                                color="success"
                                variant="outlined"
                                label={`${prop.applied_width || prop.selected_width}×${prop.applied_height || prop.selected_height}px`}
                              />
                              <Chip
                                size="small"
                                label={`${Math.round((prop.match_confidence || 0) * 100)}% match`}
                              />
                            </Stack>
                            {prop.source_product_url ? (
                              <Link
                                href={prop.source_product_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                variant="body2"
                                display="block"
                                sx={{ mt: 0.5 }}
                              >
                                {prop.source_product_title} &#8599;
                              </Link>
                            ) : (
                              <Typography variant="body2" sx={{ mt: 0.5 }}>
                                {prop.source_product_title}
                              </Typography>
                            )}
                            <Typography variant="caption" color="text.secondary" display="block">
                              {prop.match_rationale}
                            </Typography>

                            {/* Alternate candidate thumbnails */}
                            {prop.status !== "applied" && prop.candidate_images?.length > 1 && (
                              <Stack direction="row" spacing={0.75} sx={{ mt: 1, overflowX: "auto", pb: 0.5 }}>
                                {prop.candidate_images.slice(0, 8).map((cand) => {
                                  const isSelected = cand.url === prop.selected_image_url;
                                  return (
                                    <Tooltip key={cand.url} title={cand.label || `${cand.width}×${cand.height}`}>
                                      <Box
                                        component="img"
                                        src={cand.url}
                                        onClick={() => void handleSelectCandidateThumb(prop.proposal_id, cand)}
                                        sx={{
                                          width: 40,
                                          height: 40,
                                          objectFit: "cover",
                                          borderRadius: 0.75,
                                          cursor: "pointer",
                                          border: "2px solid",
                                          borderColor: isSelected ? "primary.main" : "divider",
                                          opacity: isSelected ? 1 : 0.7,
                                          "&:hover": { opacity: 1 },
                                        }}
                                      />
                                    </Tooltip>
                                  );
                                })}
                              </Stack>
                            )}
                          </Box>
                        </Stack>
                      ) : (
                        <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                          {item.istock_asset_id
                            ? `Licensed iStock #${item.istock_asset_id} — open link on left & drop downloaded file, or upload directly.`
                            : "No candidate matched yet — click Auto-Match, Search/URL, or Upload File."}
                        </Typography>
                      )}
                    </TableCell>

                    {/* Right: Actions */}
                    <TableCell align="right">
                      <Stack spacing={0.75} alignItems="flex-end">
                        {prop && (prop.status === "draft" || prop.status === "approved") && (
                          <Stack direction="row" spacing={0.75}>
                            <Button
                              size="small"
                              variant="contained"
                              color="success"
                              disabled={Boolean(busyMessage)}
                              onClick={() => void handleApplySingle(prop.proposal_id, item.title)}
                            >
                              Approve &amp; Apply
                            </Button>
                            <Button
                              size="small"
                              color="error"
                              disabled={Boolean(busyMessage)}
                              onClick={() => void handleRejectSingle(prop.proposal_id)}
                            >
                              Reject
                            </Button>
                          </Stack>
                        )}
                        {prop && prop.status === "applied" && prop.previous_attachment_id && (
                          <Button
                            size="small"
                            color="warning"
                            variant="outlined"
                            disabled={Boolean(busyMessage)}
                            onClick={() => void handleRollbackSingle(prop.proposal_id, item.title)}
                          >
                            Rollback
                          </Button>
                        )}
                        <Stack direction="row" spacing={0.75}>
                          <Button
                            size="small"
                            variant="outlined"
                            disabled={Boolean(busyMessage)}
                            onClick={() => openSearchDrawer(item)}
                          >
                            Search / URL
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            component="label"
                            disabled={Boolean(busyMessage)}
                          >
                            Upload
                            <input
                              type="file"
                              hidden
                              accept="image/jpeg,image/png,image/webp"
                              onChange={(e: ChangeEvent<HTMLInputElement>) => {
                                const f = e.target.files?.[0];
                                if (f) {
                                  void handleSingleFileUpload(item, f);
                                  e.target.value = "";
                                }
                              }}
                            />
                          </Button>
                        </Stack>
                      </Stack>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Candidate Picker / Custom URL Drawer */}
      <Drawer
        anchor="right"
        open={Boolean(drawerItem)}
        onClose={() => setDrawerItem(null)}
        PaperProps={{ sx: { width: { xs: "100%", sm: 540 }, p: 3 } }}
      >
        {drawerItem && (
          <Stack spacing={2.5}>
            <Box>
              <Typography variant="h6" fontWeight={700}>
                Find Replacement Image
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {drawerItem.title} ({drawerItem.current_width}&times;{drawerItem.current_height}px)
              </Typography>
            </Box>

            <Divider />

            {/* Option A: Paste Product Page or Direct Image URL */}
            <Box>
              <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                Option 1: Paste Any Supplier Product or Image URL
              </Typography>
              <Stack direction="row" spacing={1}>
                <TextField
                  fullWidth
                  size="small"
                  placeholder="https://www.bootstrapfarmer.com/products/..."
                  value={drawerUrl}
                  onChange={(e) => setDrawerUrl(e.target.value)}
                />
                <Button
                  variant="contained"
                  disabled={!drawerUrl.trim() || Boolean(busyMessage)}
                  onClick={() => void handleExtractFromUrl()}
                >
                  Extract
                </Button>
              </Stack>
            </Box>

            <Divider />

            {/* Option B: Search Synced Supplier Catalogues */}
            <Box>
              <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                Option 2: Search Supplier Catalogue
              </Typography>
              <Stack direction="row" spacing={1} sx={{ mb: 1.5 }}>
                <FormControl size="small" sx={{ minWidth: 165 }}>
                  <InputLabel>Supplier</InputLabel>
                  <Select
                    label="Supplier"
                    value={drawerSourceKey}
                    onChange={(e) => setDrawerSourceKey(e.target.value)}
                  >
                    <MenuItem value="bootstrap_farmer">Bootstrap Farmer</MenuItem>
                    <MenuItem value="greenstalk">GreenStalk</MenuItem>
                    <MenuItem value="ladbrooke">Ladbrooke</MenuItem>
                  </Select>
                </FormControl>
                <TextField
                  fullWidth
                  size="small"
                  label="Keywords"
                  value={drawerQuery}
                  onChange={(e) => setDrawerQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void runDrawerSearch();
                  }}
                />
                <Button variant="outlined" onClick={() => void runDrawerSearch()} disabled={drawerSearching}>
                  Search
                </Button>
              </Stack>

              {drawerSearching ? (
                <Box sx={{ py: 3, textAlign: "center" }}>
                  <CircularProgress size={24} />
                </Box>
              ) : (
                <Stack spacing={2} sx={{ maxHeight: 460, overflowY: "auto" }}>
                  {drawerSearchResults.map((sp) => (
                    <Paper key={sp.external_product_id} variant="outlined" sx={{ p: 1.5 }}>
                      <Link href={sp.source_url} target="_blank" rel="noopener noreferrer" variant="subtitle2">
                        {sp.title} &#8599;
                      </Link>
                      <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                        Click any &ge;500&times;500px image below to select it:
                      </Typography>
                      <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ gap: 1 }}>
                        {sp.images.map((im) => (
                          <Tooltip key={im.url} title={`${im.width}×${im.height}px — Click to propose`}>
                            <Box
                              component="img"
                              src={im.url}
                              onClick={() => void handlePickSourceProductImage(sp, im)}
                              sx={{
                                width: 76,
                                height: 76,
                                objectFit: "cover",
                                borderRadius: 1,
                                border: "1px solid",
                                borderColor: "divider",
                                cursor: "pointer",
                                "&:hover": { borderColor: "primary.main", boxShadow: 2 },
                              }}
                            />
                          </Tooltip>
                        ))}
                      </Stack>
                    </Paper>
                  ))}
                </Stack>
              )}
            </Box>
          </Stack>
        )}
      </Drawer>
    </Stack>
  );
}
