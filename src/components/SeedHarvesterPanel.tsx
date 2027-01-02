import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  Grid,
  InputLabel,
  LinearProgress,
  Link,
  MenuItem,
  Paper,
  Select,
  Snackbar,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import {
  applySeedHarvesterProposal,
  buildIstockSearchUrl,
  bulkApplySeedHarvesterProposals,
  generateSeedProposalSeo,
  getSeedHarvesterOverview,
  listSeedHarvesterProposals,
  optimizeSeedProposalImage,
  revertSeedProposalImage,
  runSeedHarvesterSync,
  SeedAvailabilityChange,
  SeedHarvesterOverview,
  SeedPricingConfig,
  SeedProposalItem,
  SeedSyncExecutionResponse,
  syncHarvesterSource,
  updateSeedHarvesterProposal,
  updateSeedPricingConfig,
  uploadSeedProposalImage,
} from "../api/harvesterApi";

const PROPOSAL_TYPE_LABELS: Record<string, string> = {
  new_product: "New Seed Product",
  sku_mapping: "SKU Mapping",
  price_update: "Price Update",
  new_variation: "New Variation",
};

const PROPOSAL_TYPE_COLORS: Record<
  string,
  "default" | "primary" | "secondary" | "success" | "warning" | "info"
> = {
  new_product: "secondary",
  sku_mapping: "info",
  price_update: "warning",
  new_variation: "primary",
};

const STATUS_CHIP_COLORS: Record<string, "default" | "primary" | "success" | "error" | "warning"> = {
  draft: "primary",
  approved: "primary",
  applied: "success",
  rejected: "error",
};

interface Props {
  initialTypeFilter?: string;
}

export default function SeedHarvesterPanel({ initialTypeFilter = "" }: Props) {
  const [overview, setOverview] = useState<SeedHarvesterOverview | null>(null);
  const [proposals, setProposals] = useState<SeedProposalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    severity: "success" | "info" | "warning" | "error";
    message: string;
  } | null>(null);

  const [typeFilter, setTypeFilter] = useState(initialTypeFilter);
  const [statusFilter, setStatusFilter] = useState("draft");
  const [sourceFilter, setSourceFilter] = useState("");
  const [search, setSearch] = useState("");

  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [rowBusy, setRowBusy] = useState<Record<string, string>>({});
  const [lastSyncResult, setLastSyncResult] = useState<SeedSyncExecutionResponse | null>(null);
  const [showAvailDetails, setShowAvailDetails] = useState(false);

  // Pricing Config Modal
  const [pricingOpen, setPricingOpen] = useState(false);
  const [pricingDraft, setPricingDraft] = useState<SeedPricingConfig | null>(null);
  const [savingPricing, setSavingPricing] = useState(false);

  // Copy, Category, Image & Rank Math SEO Editor Modal for new_product proposals
  const [editItem, setEditItem] = useState<SeedProposalItem | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editSku, setEditSku] = useState("");
  const [editCategory, setEditCategory] = useState("Microgreen Seeds");
  const [editGroupName, setEditGroupName] = useState("");
  const [editShortDesc, setEditShortDesc] = useState("");
  const [editFullDesc, setEditFullDesc] = useState("");
  const [editFocusKw, setEditFocusKw] = useState("");
  const [editSeoTitle, setEditSeoTitle] = useState("");
  const [editSeoDesc, setEditSeoDesc] = useState("");
  const [editThumbAlt, setEditThumbAlt] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [generatingModalAi, setGeneratingModalAi] = useState(false);

  const loadedOnceRef = useRef(false);

  useEffect(() => {
    if (initialTypeFilter !== undefined) {
      setTypeFilter(initialTypeFilter);
    }
  }, [initialTypeFilter]);

  const loadData = useCallback(async () => {
    if (!loadedOnceRef.current) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
    setError(null);
    try {
      const [ov, pr] = await Promise.all([
        getSeedHarvesterOverview(),
        listSeedHarvesterProposals({
          proposal_type: typeFilter || undefined,
          status: statusFilter || undefined,
          source_key: sourceFilter || undefined,
          search: search || undefined,
        }),
      ]);
      setOverview(ov);
      setProposals(pr.items);
      loadedOnceRef.current = true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Seed Harvester workspace.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [typeFilter, statusFilter, sourceFilter, search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const refreshOverviewSilent = useCallback(async () => {
    try {
      const ov = await getSeedHarvesterOverview();
      setOverview(ov);
    } catch {
      // Non-critical silent refresh
    }
  }, []);

  const actionableProposals = useMemo(
    () =>
      proposals.filter(
        (p) => !rowBusy[p.proposal_id] && (p.status === "draft" || p.status === "approved")
      ),
    [proposals, rowBusy]
  );

  const checkedIds = useMemo(
    () => actionableProposals.map((p) => p.proposal_id).filter((id) => selectedIds[id]),
    [actionableProposals, selectedIds]
  );

  const handleSyncSingleSupplier = async (sourceKey: string, label: string) => {
    setBusyMessage(`Harvesting ${label} seed catalogue...`);
    setError(null);
    try {
      const res = await syncHarvesterSource(sourceKey);
      setToast({
        severity: "success",
        message: `Synced ${label}: ${res.total_products} seed products (${res.new_products} new, ${res.changed_products} updated).`,
      });
      await refreshOverviewSilent();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to sync ${label}`);
    } finally {
      setBusyMessage(null);
    }
  };

  const handleExecuteSync = async (dryRun: boolean) => {
    setBusyMessage(
      dryRun
        ? "Running dry-run harvest & previewing availability/proposal changes..."
        : "Harvesting Ausallium, Seedmart & Happy Valley Seeds, applying guarded stock sync & staging proposals..."
    );
    setError(null);
    try {
      const res = await runSeedHarvesterSync({
        dry_run: dryRun,
        refresh_sources: true,
        send_notification: !dryRun,
      });
      setLastSyncResult(res);
      setShowAvailDetails(res.availability_updated_count > 0 || res.supplier_selection_decisions.length > 0);
      const autoCount = Number(res.auto_applied_count || 0);
      setToast({
        severity: "success",
        message: dryRun
          ? `Dry-Run Preview: ${res.availability_updated_count} stock/backorder updates & ${Object.values(res.candidate_counts_by_type).reduce((a, b) => a + b, 0)} candidate proposals evaluated.`
          : `Sync Complete: ${res.availability_updated_count} stock/backorder updates, ${autoCount} proposal(s) auto-applied, ${res.proposals_created_count} new proposal(s) queued (${res.proposals_refreshed_count} refreshed).`,
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Seed synchronisation failed.");
    } finally {
      setBusyMessage(null);
    }
  };

  const handleApplyProposal = (item: SeedProposalItem) => {
    const pid = item.proposal_id;
    setRowBusy((prev) => ({ ...prev, [pid]: "Applying to WordPress..." }));
    void (async () => {
      try {
        const updated = await applySeedHarvesterProposal(pid);
        setProposals((prev) => prev.map((p) => (p.proposal_id === pid ? updated : p)));
        setSelectedIds((prev) => {
          const next = { ...prev };
          delete next[pid];
          return next;
        });
        setToast({
          severity: "success",
          message: `Applied ${PROPOSAL_TYPE_LABELS[item.proposal_type] || item.proposal_type}: "${item.title}".`,
        });
        void refreshOverviewSilent();
      } catch (err) {
        setToast({
          severity: "error",
          message: `${item.title}: ${err instanceof Error ? err.message : "Apply failed."}`,
        });
      } finally {
        setRowBusy((prev) => {
          const next = { ...prev };
          delete next[pid];
          return next;
        });
      }
    })();
  };

  const handleRejectProposal = (item: SeedProposalItem) => {
    const pid = item.proposal_id;
    setRowBusy((prev) => ({ ...prev, [pid]: "Rejecting..." }));
    void (async () => {
      try {
        const updated = await updateSeedHarvesterProposal(pid, { status: "rejected" });
        setProposals((prev) =>
          statusFilter === "draft"
            ? prev.filter((p) => p.proposal_id !== pid)
            : prev.map((p) => (p.proposal_id === pid ? updated : p))
        );
        void refreshOverviewSilent();
      } catch (err) {
        setToast({
          severity: "error",
          message: err instanceof Error ? err.message : "Failed to reject proposal.",
        });
      } finally {
        setRowBusy((prev) => {
          const next = { ...prev };
          delete next[pid];
          return next;
        });
      }
    })();
  };

  const handleBulkApply = async () => {
    const ids = checkedIds.length > 0 ? checkedIds : actionableProposals.map((p) => p.proposal_id);
    if (ids.length === 0) return;
    setSelectedIds({});
    setRowBusy((prev) => {
      const next = { ...prev };
      ids.forEach((id) => {
        next[id] = "Applying...";
      });
      return next;
    });

    try {
      const res = await bulkApplySeedHarvesterProposals(ids);
      const appliedMap = new Map(res.applied.map((p) => [p.proposal_id, p]));
      setProposals((prev) =>
        prev.map((p) => appliedMap.get(p.proposal_id) || p)
      );
      setToast({
        severity: res.error_count > 0 ? "warning" : "success",
        message:
          res.error_count > 0
            ? `Applied ${res.applied_count} proposal(s), ${res.error_count} failed.`
            : `Applied ${res.applied_count} seed proposal(s) to WordPress.`,
      });
      void refreshOverviewSilent();
    } catch (err) {
      setToast({
        severity: "error",
        message: err instanceof Error ? err.message : "Bulk apply failed.",
      });
    } finally {
      setRowBusy((prev) => {
        const next = { ...prev };
        ids.forEach((id) => delete next[id]);
        return next;
      });
    }
  };

  const openPricingModal = () => {
    if (overview?.pricing_config) {
      const cfg = overview.pricing_config;
      setPricingDraft({
        ...cfg,
        repack_tier_multipliers: { ...cfg.repack_tier_multipliers },
        default_shipping_class: cfg.default_shipping_class ?? "Global Packages",
        auto_apply_availability: cfg.auto_apply_availability ?? true,
        auto_apply_price_updates: cfg.auto_apply_price_updates ?? false,
        auto_apply_new_variations: cfg.auto_apply_new_variations ?? false,
        auto_apply_sku_mappings: cfg.auto_apply_sku_mappings ?? false,
        auto_sku_mapping_min_confidence: cfg.auto_sku_mapping_min_confidence ?? 0.9,
        auto_apply_new_products: cfg.auto_apply_new_products ?? false,
        use_vertex_ai_copy: cfg.use_vertex_ai_copy ?? true,
        auto_optimize_new_product_images: cfg.auto_optimize_new_product_images ?? false,
        send_digest_notifications: cfg.send_digest_notifications ?? true,
        notification_recipient: cfg.notification_recipient ?? "",
      });
      setPricingOpen(true);
    }
  };

  const handleSavePricing = async () => {
    if (!pricingDraft) return;
    setSavingPricing(true);
    try {
      const saved = await updateSeedPricingConfig(pricingDraft);
      setOverview((prev) => (prev ? { ...prev, pricing_config: saved } : prev));
      setPricingOpen(false);
      setToast({
        severity: "success",
        message: "Saved seed sync preferences, auto-apply rules & repack tier pricing.",
      });
    } catch (err) {
      setToast({
        severity: "error",
        message: err instanceof Error ? err.message : "Failed to save pricing configuration.",
      });
    } finally {
      setSavingPricing(false);
    }
  };

  const openEditProposalModal = (item: SeedProposalItem) => {
    const p = item.payload || {};
    const seo = p.seo || {};
    setEditItem(item);
    setEditTitle(String(p.title || item.title || ""));
    setEditSku(String(p.parent_sku || item.sku || ""));
    setEditCategory(String(p.category_name || "Microgreen Seeds"));
    setEditGroupName(String(p.wsvi_group_name || `All ${p.title || item.title}`));
    setEditShortDesc(String(p.short_description || ""));
    setEditFullDesc(String(p.description || ""));
    setEditFocusKw(String(seo.rank_math_focus_keyword || ""));
    setEditSeoTitle(String(seo.rank_math_title || ""));
    setEditSeoDesc(String(seo.rank_math_description || ""));
    setEditThumbAlt(String(seo.thumbnail_alt || ""));
  };

  const handleSaveProposalEdits = async () => {
    if (!editItem) return;
    setSavingEdit(true);
    try {
      const nextPayload = {
        ...(editItem.payload || {}),
        title: editTitle.trim(),
        parent_sku: editSku.trim(),
        category_name: editCategory.trim() || "Microgreen Seeds",
        wsvi_group_name: editGroupName.trim() || `All ${editTitle.trim()}`,
        short_description: editShortDesc,
        description: editFullDesc,
        seo: {
          ...((editItem.payload || {}).seo || {}),
          rank_math_focus_keyword: editFocusKw.trim(),
          rank_math_title: editSeoTitle.trim(),
          rank_math_description: editSeoDesc.trim(),
          thumbnail_alt: editThumbAlt.trim(),
        },
      };
      const updated = await updateSeedHarvesterProposal(editItem.proposal_id, {
        title: editTitle.trim(),
        sku: editSku.trim(),
        payload: nextPayload,
      });
      setProposals((prev) =>
        prev.map((p) => (p.proposal_id === editItem.proposal_id ? updated : p))
      );
      setEditItem(null);
      setToast({
        severity: "success",
        message: `Updated copy, WSVI group & Rank Math SEO for "${editTitle.trim()}".`,
      });
    } catch (err) {
      setToast({
        severity: "error",
        message: err instanceof Error ? err.message : "Failed to save proposal edits.",
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleRevertSeedImage = (item: SeedProposalItem) => {
    const pid = item.proposal_id;
    setRowBusy((prev) => ({ ...prev, [pid]: "Reverting to original..." }));
    void (async () => {
      try {
        const updated = await revertSeedProposalImage(pid);
        setProposals((prev) => prev.map((p) => (p.proposal_id === pid ? updated : p)));
        if (editItem?.proposal_id === pid) {
          setEditItem(updated);
        }
        setToast({
          severity: "info",
          message: `Reverted "${item.title}" back to the original supplier image.`,
        });
      } catch (err) {
        setToast({
          severity: "error",
          message: err instanceof Error ? err.message : "Failed to revert image.",
        });
      } finally {
        setRowBusy((prev) => {
          const next = { ...prev };
          delete next[pid];
          return next;
        });
      }
    })();
  };

  const handleUploadSeedImageFile = async (item: SeedProposalItem, file: File) => {
    const pid = item.proposal_id;
    setRowBusy((prev) => ({ ...prev, [pid]: "Uploading replacement image..." }));
    try {
      const rawDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
        reader.onload = () => resolve(String(reader.result || ""));
        reader.readAsDataURL(file);
      });

      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onerror = () => reject(new Error(`${file.name} is not a valid image.`));
        el.onload = () => resolve(el);
        el.src = rawDataUrl;
      });

      if (img.naturalWidth < 500 || img.naturalHeight < 500) {
        throw new Error(
          `"${file.name}" is ${img.naturalWidth}×${img.naturalHeight}px — must be at least 500×500px.`
        );
      }

      let finalDataUrl = rawDataUrl;
      let finalFilename = file.name;
      if ((img.naturalWidth > 1800 || img.naturalHeight > 1800) && typeof document !== "undefined") {
        try {
          const scale = Math.min(1800 / img.naturalWidth, 1800 / img.naturalHeight);
          const tw = Math.max(500, Math.round(img.naturalWidth * scale));
          const th = Math.max(500, Math.round(img.naturalHeight * scale));
          const canvas = document.createElement("canvas");
          canvas.width = tw;
          canvas.height = th;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, tw, th);
            const outMime = file.type === "image/png" || file.type === "image/webp" ? "image/webp" : "image/jpeg";
            const scaled = canvas.toDataURL(outMime, 0.9);
            if (scaled.startsWith("data:image/")) {
              finalDataUrl = scaled;
              finalFilename =
                file.name.replace(/\.(jpe?g|png|webp)$/i, "") +
                (outMime === "image/webp" ? ".webp" : ".jpg");
            }
          }
        } catch {
          // Keep rawDataUrl fallback
        }
      }

      const updated = await uploadSeedProposalImage(pid, {
        filename: finalFilename,
        image_base64: finalDataUrl,
        alt_text: String(item.payload?.seo?.thumbnail_alt || item.title),
      });
      setProposals((prev) => prev.map((p) => (p.proposal_id === pid ? updated : p)));
      if (editItem?.proposal_id === pid) {
        setEditItem(updated);
      }
      setToast({
        severity: "success",
        message: `Uploaded "${finalFilename}" onto "${item.title}".`,
      });
    } catch (err) {
      setToast({
        severity: "error",
        message: err instanceof Error ? err.message : "Image upload failed.",
      });
    } finally {
      setRowBusy((prev) => {
        const next = { ...prev };
        delete next[pid];
        return next;
      });
    }
  };

  const handleAiOptimizeSeedImage = (item: SeedProposalItem) => {
    const pid = item.proposal_id;
    setRowBusy((prev) => ({ ...prev, [pid]: "Vertex AI White BG + Zoom..." }));
    void (async () => {
      try {
        const updated = await optimizeSeedProposalImage(pid, { include_gallery: true });
        setProposals((prev) => prev.map((p) => (p.proposal_id === pid ? updated : p)));
        if (editItem?.proposal_id === pid) {
          setEditItem(updated);
        }
        setToast({
          severity: "success",
          message: `Optimised supplier image(s) onto pure white #FFFFFF studio background (1000×1000px zoomed) for "${item.title}".`,
        });
      } catch (err) {
        setToast({
          severity: "error",
          message: err instanceof Error ? err.message : "Vertex AI image optimisation failed.",
        });
      } finally {
        setRowBusy((prev) => {
          const next = { ...prev };
          delete next[pid];
          return next;
        });
      }
    })();
  };

  const handleAiRefineSeo = (item: SeedProposalItem) => {
    const pid = item.proposal_id;
    setRowBusy((prev) => ({ ...prev, [pid]: "Generating Vertex AI Copy & SEO..." }));
    void (async () => {
      try {
        const updated = await generateSeedProposalSeo(pid);
        setProposals((prev) => prev.map((p) => (p.proposal_id === pid ? updated : p)));
        setToast({
          severity: "success",
          message: `Generated Vertex AI description, short description & Rank Math SEO for "${item.title}".`,
        });
      } catch (err) {
        setToast({
          severity: "error",
          message: err instanceof Error ? err.message : "Vertex AI generation failed.",
        });
      } finally {
        setRowBusy((prev) => {
          const next = { ...prev };
          delete next[pid];
          return next;
        });
      }
    })();
  };

  const handleModalGenerateVertexAi = async () => {
    if (!editItem) return;
    setGeneratingModalAi(true);
    try {
      const updated = await generateSeedProposalSeo(editItem.proposal_id);
      setProposals((prev) =>
        prev.map((p) => (p.proposal_id === editItem.proposal_id ? updated : p))
      );
      const up = updated.payload || {};
      const useo = up.seo || {};
      setEditItem(updated);
      setEditTitle(String(up.title || updated.title || ""));
      setEditCategory(String(up.category_name || "Microgreen Seeds"));
      setEditGroupName(String(up.wsvi_group_name || `All ${up.title || updated.title}`));
      setEditShortDesc(String(up.short_description || ""));
      setEditFullDesc(String(up.description || ""));
      setEditFocusKw(String(useo.rank_math_focus_keyword || ""));
      setEditSeoTitle(String(useo.rank_math_title || ""));
      setEditSeoDesc(String(useo.rank_math_description || ""));
      setEditThumbAlt(String(useo.thumbnail_alt || ""));
      setToast({
        severity: "success",
        message: "Generated SEO-friendly product description, short description & Rank Math metadata with Vertex AI.",
      });
    } catch (err) {
      setToast({
        severity: "error",
        message: err instanceof Error ? err.message : "Vertex AI generation failed.",
      });
    } finally {
      setGeneratingModalAi(false);
    }
  };

  const latestChanges: SeedAvailabilityChange[] = useMemo(() => {
    if (lastSyncResult) return lastSyncResult.availability_changes;
    return overview?.recent_runs?.[0]?.availability_changes || [];
  }, [lastSyncResult, overview]);

  const pendingByType = overview?.proposal_counts?.pending_by_type || {};

  const renderProposalDetails = (item: SeedProposalItem) => {
    const p = item.payload || {};
    if (item.proposal_type === "sku_mapping" && Array.isArray(p.mappings)) {
      return (
        <Stack spacing={0.5} sx={{ mt: 0.75 }}>
          {p.mappings.slice(0, 6).map((m: any) => (
            <Typography key={m.entity_id} variant="caption" sx={{ fontFamily: "monospace" }}>
              &bull; {m.variation_sku || `#${m.entity_id}`} ({m.size_label}) &rarr;{" "}
              <strong>{m.supplier_sku}</strong> | Cost: ${Number(m.supplier_price || 0).toFixed(2)} |
              Retail: ${Number(m.current_retail_price || 0).toFixed(2)} (suggested $
              {Number(m.suggested_retail_price || 0).toFixed(2)})
              {m.pricing_basis ? ` [${m.pricing_basis}]` : ""}
            </Typography>
          ))}
        </Stack>
      );
    }

    if (item.proposal_type === "price_update" && Array.isArray(p.price_updates)) {
      return (
        <Stack spacing={0.5} sx={{ mt: 0.75 }}>
          {p.price_updates.map((u: any) => (
            <Typography key={u.entity_id} variant="caption" sx={{ fontFamily: "monospace" }}>
              &bull; {u.variation_sku} ({u.size_label}): Retail{" "}
              <strong>
                ${Number(u.current_retail_price).toFixed(2)} &rarr; $
                {Number(u.new_retail_price).toFixed(2)}
              </strong>{" "}
              | Cost: ${Number(u.supplier_price).toFixed(2)} ({u.pricing_basis})
            </Typography>
          ))}
        </Stack>
      );
    }

    if (
      (item.proposal_type === "new_variation" || item.proposal_type === "new_product") &&
      Array.isArray(p.variations)
    ) {
      const seo = p.seo || {};
      const dims = p.default_dimensions || { weight: "100", length: "20", width: "10", height: "2" };
      const shortPlain = String(p.short_description || "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();

      return (
        <Stack spacing={0.75} sx={{ mt: 0.75 }}>
          <Stack direction="row" spacing={0.75} flexWrap="wrap" sx={{ gap: 0.5 }}>
            {p.variations.map((v: any) => {
              const dimInfo = v.shipping_weight_grams
                ? ` • ${v.shipping_weight_grams}g, ${v.length_cm}×${v.width_cm}×${v.height_cm}cm`
                : "";
              return (
                <Chip
                  key={v.sku}
                  size="small"
                  variant="outlined"
                  label={`${v.size_label}: $${Number(v.retail_price).toFixed(2)} (cost $${Number(v.supplier_price).toFixed(2)}${dimInfo})`}
                />
              );
            })}
          </Stack>
          {item.proposal_type === "new_product" && (
            <Stack direction="row" spacing={0.75} flexWrap="wrap" sx={{ gap: 0.5 }}>
              <Chip
                size="small"
                color="default"
                label={`Shipping: ${p.shipping_class || "Global Packages"}`}
              />
              <Chip
                size="small"
                color="default"
                label={`WSVI Group: ${p.wsvi_group_name || `All ${item.title}`} (qty 0)`}
              />
              <Chip
                size="small"
                color="default"
                label={`Parent Default: ${dims.weight}g • ${dims.length}×${dims.width}×${dims.height}cm`}
              />
              {Array.isArray(p.category_labels) && p.category_labels.length > 1 && (
                <Chip
                  size="small"
                  color="info"
                  variant="outlined"
                  label={`Categories: ${p.category_labels.join(" • ")}`}
                />
              )}
              {p.ai_generated_copy && (
                <Chip
                  size="small"
                  color="secondary"
                  variant="outlined"
                  label={`Vertex AI Copy (${p.ai_model || "Gemini"})`}
                />
              )}
              <Chip
                size="small"
                color={item.image_url || p.image_url ? "success" : "warning"}
                variant="outlined"
                label={
                  item.image_url || p.image_url
                    ? `Primary Image${Array.isArray(p.gallery_image_urls) && p.gallery_image_urls.length > 0 ? ` + ${p.gallery_image_urls.length} Gallery` : ""}`
                    : "No Supplier ≥500px Image"
                }
              />
            </Stack>
          )}
          {item.proposal_type === "new_product" && shortPlain && (
            <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
              <strong>Short Description:</strong> {shortPlain.slice(0, 210)}
              {shortPlain.length > 210 ? "…" : ""}
            </Typography>
          )}
          {item.proposal_type === "new_product" && seo.rank_math_focus_keyword && (
            <Box
              sx={{
                p: 1,
                borderRadius: 1,
                bgcolor: "action.hover",
                border: "1px solid",
                borderColor: "divider",
              }}
            >
              <Typography variant="caption" display="block">
                <strong>Rank Math Focus KW:</strong> {seo.rank_math_focus_keyword} &bull;{" "}
                <strong>SEO Title:</strong> {seo.rank_math_title}
              </Typography>
              <Typography variant="caption" color="text.secondary" display="block">
                <strong>Meta Desc:</strong> {seo.rank_math_description}
              </Typography>
            </Box>
          )}
          {Array.isArray(p.alternative_suppliers) && p.alternative_suppliers.length > 1 && (
            <Typography variant="caption" color="text.secondary">
              Supplier comparison:{" "}
              {p.alternative_suppliers
                .map(
                  (alt: any) =>
                    `${alt.supplier_name} ($${Number(alt.effective_price_per_kg || 0).toFixed(2)}/kg)`
                )
                .join(" vs ")}
            </Typography>
          )}
        </Stack>
      );
    }

    return null;
  };

  return (
    <Stack spacing={3}>
      {/* Top Action Bar */}
      <Stack
        direction={{ xs: "column", md: "row" }}
        justifyContent="space-between"
        alignItems={{ xs: "flex-start", md: "center" }}
        spacing={1.5}
      >
        <Box>
          <Typography variant="h6" fontWeight={700}>
            Seed Supplier Synchronisation &amp; Smart Selection
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Ausallium preferred wholesale &bull; Seedmart largest-pack retail match &bull; Physical NY
            stock protected from premature OOS
          </Typography>
          {overview?.pricing_config && (
            <Stack direction="row" spacing={0.75} flexWrap="wrap" sx={{ mt: 0.75, gap: 0.5 }}>
              <Chip
                size="small"
                color={overview.pricing_config.auto_apply_availability !== false ? "success" : "default"}
                variant="outlined"
                label={`Stock/Backorders: ${overview.pricing_config.auto_apply_availability !== false ? "Auto" : "Manual Preview"}`}
              />
              <Chip
                size="small"
                color={overview.pricing_config.auto_apply_price_updates ? "success" : "default"}
                variant="outlined"
                label={`Price Updates: ${overview.pricing_config.auto_apply_price_updates ? "Auto-Apply" : "Manual Approval"}`}
              />
              <Chip
                size="small"
                color={overview.pricing_config.auto_apply_new_variations ? "success" : "default"}
                variant="outlined"
                label={`New Pack Sizes: ${overview.pricing_config.auto_apply_new_variations ? "Auto-Apply" : "Manual Approval"}`}
              />
              <Chip
                size="small"
                color={overview.pricing_config.auto_apply_sku_mappings ? "success" : "default"}
                variant="outlined"
                label={`SKU Mappings: ${overview.pricing_config.auto_apply_sku_mappings ? "Auto-Apply" : "Manual Approval"}`}
              />
              <Chip
                size="small"
                color={overview.pricing_config.auto_apply_new_products ? "success" : "default"}
                variant="outlined"
                label={`New Products: ${overview.pricing_config.auto_apply_new_products ? "Auto-Apply" : "Manual Approval"}`}
              />
            </Stack>
          )}
        </Box>
        <Stack direction="row" spacing={1.25} flexWrap="wrap">
          <Button
            variant="outlined"
            disabled={Boolean(busyMessage)}
            onClick={openPricingModal}
          >
            Sync Preferences &amp; Pricing
          </Button>
          <Button
            variant="outlined"
            disabled={Boolean(busyMessage)}
            onClick={() => void handleExecuteSync(true)}
          >
            Preview Sync (Dry Run)
          </Button>
          <Button
            variant="contained"
            disabled={Boolean(busyMessage)}
            onClick={() => void handleExecuteSync(false)}
          >
            Run Seed Sync Now
          </Button>
          <Button
            variant="contained"
            color="success"
            disabled={Boolean(busyMessage) || actionableProposals.length === 0}
            onClick={() => void handleBulkApply()}
          >
            {checkedIds.length > 0
              ? `Approve & Apply Checked (${checkedIds.length})`
              : `Approve & Apply Visible (${actionableProposals.length})`}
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

      {/* KPI Cards */}
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="caption" color="text.secondary">
                WooCommerce Seed Catalogue
              </Typography>
              <Typography variant="h4" fontWeight={700}>
                {overview?.woo_summary?.seed_parent_products ?? "—"}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {overview?.woo_summary?.mapped_variations ?? 0} /{" "}
                {overview?.woo_summary?.total_variations ?? 0} variations mapped &bull;{" "}
                {overview?.woo_summary?.physical_in_stock_variations ?? 0} holding NY stock
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="caption" color="text.secondary">
                SKU Mapping Proposals
              </Typography>
              <Typography variant="h4" fontWeight={700} color="info.main">
                {pendingByType.sku_mapping ?? 0}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Pattern-matched to supplier SKUs
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="caption" color="text.secondary">
                New Seed Product Proposals
              </Typography>
              <Typography variant="h4" fontWeight={700} color="secondary.main">
                {pendingByType.new_product ?? 0}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Best-priced microgreen &amp; sprout varieties
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="caption" color="text.secondary">
                Price &amp; Pack Size Updates
              </Typography>
              <Typography variant="h4" fontWeight={700} color="warning.main">
                {(pendingByType.price_update || 0) + (pendingByType.new_variation || 0)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {pendingByType.price_update || 0} price &bull; {pendingByType.new_variation || 0}{" "}
                missing pack variations
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Seed Supplier Cards */}
      <Grid container spacing={2}>
        {(overview?.seed_sources || []).map((src) => (
          <Grid key={src.source_key} size={{ xs: 12, md: 4 }}>
            <Paper variant="outlined" sx={{ p: 2, height: "100%" }}>
              <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                <Box>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Typography variant="subtitle1" fontWeight={700}>
                      {src.label}
                    </Typography>
                    {src.default_sku_prefix && (
                      <Chip
                        size="small"
                        label={src.default_sku_prefix}
                        color="primary"
                        variant="outlined"
                        sx={{ fontFamily: "monospace", fontWeight: 700 }}
                      />
                    )}
                    {src.source_key === "ausallium" && (
                      <Chip size="small" color="success" label="Preferred #1" />
                    )}
                  </Stack>
                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
                    {src.base_url} &bull; {src.product_count} target seed products cached
                  </Typography>
                  <Typography variant="caption" color="text.secondary" display="block">
                    {src.last_harvested_at
                      ? `Last harvested: ${src.last_harvested_at.slice(0, 16).replace("T", " ")} UTC`
                      : "Not harvested yet"}
                  </Typography>
                </Box>
                <Button
                  size="small"
                  variant="outlined"
                  disabled={Boolean(busyMessage)}
                  onClick={() => void handleSyncSingleSupplier(src.source_key, src.label)}
                >
                  Harvest
                </Button>
              </Stack>
            </Paper>
          </Grid>
        ))}
      </Grid>

      {/* Latest Availability & Smart Supplier Selection Audit */}
      {(lastSyncResult || (overview?.recent_runs && overview.recent_runs.length > 0)) && (
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Box>
              <Typography variant="subtitle2" fontWeight={700}>
                {lastSyncResult?.dry_run
                  ? "Dry-Run Availability & Smart Supplier Selection Preview"
                  : "Latest Automated Availability & Smart Supplier Sync"}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {lastSyncResult
                  ? `Evaluated ${lastSyncResult.evaluated_woo_products} seed parents (${lastSyncResult.mapped_variations_checked} mapped variations) — ${lastSyncResult.availability_updated_count} stock/backorder updates`
                  : `Last run ${overview?.recent_runs?.[0]?.completed_at?.slice(0, 16).replace("T", " ")} UTC (${overview?.recent_runs?.[0]?.trigger_source}) — ${overview?.recent_runs?.[0]?.availability_updated_count || 0} stock/backorder updates`}
              </Typography>
            </Box>
            <Button size="small" onClick={() => setShowAvailDetails((v) => !v)}>
              {showAvailDetails ? "Hide Details" : `View Changes (${latestChanges.length})`}
            </Button>
          </Stack>
          <Collapse in={showAvailDetails}>
            {lastSyncResult?.supplier_selection_decisions?.length ? (
              <Stack spacing={0.75} sx={{ mt: 1.5 }}>
                {lastSyncResult.supplier_selection_decisions.map((dec) => (
                  <Alert key={dec.product_id} severity="info" sx={{ py: 0.25 }}>
                    <strong>{dec.title}:</strong> Active supplier &rarr;{" "}
                    <strong>{dec.active_supplier_name}</strong> ({dec.reason})
                  </Alert>
                ))}
              </Stack>
            ) : null}
            {latestChanges.length > 0 ? (
              <Table size="small" sx={{ mt: 1.5 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>SKU / Variation</TableCell>
                    <TableCell>NY Physical Units</TableCell>
                    <TableCell>Before</TableCell>
                    <TableCell>After</TableCell>
                    <TableCell>Rule Applied</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {latestChanges.slice(0, 30).map((ch) => (
                    <TableRow key={ch.entity_id}>
                      <TableCell sx={{ fontFamily: "monospace" }}>
                        {ch.sku || `#${ch.entity_id}`}
                      </TableCell>
                      <TableCell>{ch.physical_units}</TableCell>
                      <TableCell>
                        {ch.before.post_status} / {ch.before.stock_status} (bo: {ch.before.backorders})
                      </TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>
                        {ch.after.post_status} / {ch.after.stock_status} (bo: {ch.after.backorders})
                      </TableCell>
                      <TableCell>{ch.reason}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1.5 }}>
                All mapped variations are already aligned with live supplier stock and NY physical inventory.
              </Typography>
            )}
          </Collapse>
        </Paper>
      )}

      {/* Proposal Filters */}
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <FormControl fullWidth size="small">
              <InputLabel>Proposal Type</InputLabel>
              <Select
                label="Proposal Type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <MenuItem value="">All Proposal Types</MenuItem>
                <MenuItem value="sku_mapping">SKU Mappings</MenuItem>
                <MenuItem value="new_product">New Seed Products</MenuItem>
                <MenuItem value="price_update">Price Updates</MenuItem>
                <MenuItem value="new_variation">Missing Pack Variations</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 2.5 }}>
            <FormControl fullWidth size="small">
              <InputLabel>Supplier</InputLabel>
              <Select
                label="Supplier"
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
              >
                <MenuItem value="">All Seed Suppliers</MenuItem>
                <MenuItem value="ausallium">Ausallium (SD-AL)</MenuItem>
                <MenuItem value="seedmart">Seedmart (SD-SM)</MenuItem>
                <MenuItem value="happy_valley_seeds">Happy Valley Seeds (SD-HV)</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 2.5 }}>
            <FormControl fullWidth size="small">
              <InputLabel>Status</InputLabel>
              <Select
                label="Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <MenuItem value="">All Statuses</MenuItem>
                <MenuItem value="draft">Pending Approval (Draft)</MenuItem>
                <MenuItem value="applied">Applied</MenuItem>
                <MenuItem value="rejected">Rejected</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <TextField
              fullWidth
              size="small"
              label="Search Variety, SKU, or Supplier Title"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </Grid>
        </Grid>
      </Paper>

      {/* Proposals Queue Table */}
      <TableContainer component={Paper} variant="outlined" sx={{ position: "relative" }}>
        {refreshing && (
          <LinearProgress sx={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 2 }} />
        )}
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell padding="checkbox">
                <Checkbox
                  size="small"
                  indeterminate={
                    checkedIds.length > 0 && checkedIds.length < actionableProposals.length
                  }
                  checked={
                    actionableProposals.length > 0 &&
                    checkedIds.length === actionableProposals.length
                  }
                  onChange={(e) => {
                    if (e.target.checked) {
                      const next: Record<string, boolean> = {};
                      actionableProposals.forEach((p) => {
                        next[p.proposal_id] = true;
                      });
                      setSelectedIds(next);
                    } else {
                      setSelectedIds({});
                    }
                  }}
                />
              </TableCell>
              <TableCell sx={{ width: "26%" }}>Product / Target SKU</TableCell>
              <TableCell sx={{ width: "52%" }}>Proposed Synchronisation Details</TableCell>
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
            ) : proposals.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} align="center" sx={{ py: 5 }}>
                  <Typography color="text.secondary">
                    No seed proposals matching the current filter. Click &ldquo;Run Seed Sync Now&rdquo; to
                    harvest and evaluate suppliers.
                  </Typography>
                </TableCell>
              </TableRow>
            ) : (
              proposals.map((item) => {
                const busyLabel = rowBusy[item.proposal_id];
                const canAction =
                  !busyLabel && (item.status === "draft" || item.status === "approved");

                return (
                  <TableRow key={item.proposal_id} hover sx={{ verticalAlign: "top" }}>
                    <TableCell padding="checkbox">
                      {canAction && (
                        <Checkbox
                          size="small"
                          checked={Boolean(selectedIds[item.proposal_id])}
                          onChange={(e) =>
                            setSelectedIds((prev) => ({
                              ...prev,
                              [item.proposal_id]: e.target.checked,
                            }))
                          }
                        />
                      )}
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={1.25} alignItems="flex-start">
                        {item.image_url && (
                          <Box
                            component="img"
                            src={item.image_url}
                            alt={item.title}
                            sx={{
                              width: 56,
                              height: 56,
                              objectFit: "cover",
                              borderRadius: 1,
                              border: "1px solid",
                              borderColor: "divider",
                              flexShrink: 0,
                            }}
                          />
                        )}
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" fontWeight={700}>
                            {item.title}
                          </Typography>
                          <Stack
                            direction="row"
                            spacing={0.5}
                            flexWrap="wrap"
                            sx={{ mt: 0.5, gap: 0.5 }}
                          >
                            <Chip
                              size="small"
                              color={PROPOSAL_TYPE_COLORS[item.proposal_type] || "default"}
                              label={
                                PROPOSAL_TYPE_LABELS[item.proposal_type] || item.proposal_type
                              }
                            />
                            <Chip
                              size="small"
                              variant="outlined"
                              label={item.supplier_name || item.source_key}
                            />
                            {item.payload?.category_name && (
                              <Chip
                                size="small"
                                color={
                                  item.payload.category_name === "Microgreen Seeds"
                                    ? "default"
                                    : "warning"
                                }
                                variant="outlined"
                                label={String(item.payload.category_name)}
                              />
                            )}
                            {item.sku && (
                              <Chip
                                size="small"
                                label={item.sku}
                                sx={{ fontFamily: "monospace" }}
                              />
                            )}
                          </Stack>
                        </Box>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Stack spacing={0.5}>
                        <Stack direction="row" spacing={0.75} alignItems="center">
                          <Chip
                            size="small"
                            color={STATUS_CHIP_COLORS[item.status] || "default"}
                            label={item.status.toUpperCase()}
                          />
                          {item.match_confidence > 0 && item.proposal_type === "sku_mapping" && (
                            <Chip
                              size="small"
                              label={`${Math.round(item.match_confidence * 100)}% match`}
                            />
                          )}
                          {item.source_product_url && (
                            <Link
                              href={item.source_product_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              variant="caption"
                            >
                              Supplier: {item.source_product_title} &#8599;
                            </Link>
                          )}
                        </Stack>
                        <Typography variant="body2">{item.summary_text}</Typography>
                        {item.payload?.visual_subject_note && (
                          <Alert severity="warning" sx={{ py: 0, px: 1 }}>
                            <Typography variant="caption">
                              <strong>Image / Variety Note:</strong>{" "}
                              {String(item.payload.visual_subject_note)}
                            </Typography>
                          </Alert>
                        )}
                        {renderProposalDetails(item)}
                      </Stack>
                    </TableCell>
                    <TableCell align="right">
                      {busyLabel ? (
                        <Chip
                          size="small"
                          color="info"
                          icon={<CircularProgress size={12} color="inherit" />}
                          label={busyLabel}
                        />
                      ) : canAction ? (
                        <Stack spacing={0.75} alignItems="flex-end">
                          <Stack direction="row" spacing={0.75} justifyContent="flex-end">
                            <Button
                              size="small"
                              variant="contained"
                              color="success"
                              onClick={() => handleApplyProposal(item)}
                            >
                              Approve &amp; Apply
                            </Button>
                            <Button
                              size="small"
                              color="error"
                              onClick={() => handleRejectProposal(item)}
                            >
                              Reject
                            </Button>
                          </Stack>
                          {item.proposal_type === "new_product" && (
                            <Stack spacing={0.5} alignItems="flex-end">
                              <Stack direction="row" spacing={0.75} justifyContent="flex-end" flexWrap="wrap" sx={{ gap: 0.5 }}>
                                <Button
                                  size="small"
                                  variant="outlined"
                                  onClick={() => openEditProposalModal(item)}
                                >
                                  Edit Details &amp; SEO
                                </Button>
                                <Button
                                  size="small"
                                  variant="outlined"
                                  color="secondary"
                                  onClick={() => handleAiRefineSeo(item)}
                                >
                                  Vertex AI Copy &amp; SEO
                                </Button>
                              </Stack>
                              <Stack direction="row" spacing={0.75} justifyContent="flex-end" flexWrap="wrap" sx={{ gap: 0.5 }}>
                                {(item.image_url || item.payload?.image_url) && (
                                  <Button
                                    size="small"
                                    variant={item.payload?.ai_optimized_image ? "contained" : "outlined"}
                                    color="secondary"
                                    onClick={() => handleAiOptimizeSeedImage(item)}
                                  >
                                    {item.payload?.ai_optimized_image
                                      ? "AI Studio Image ✓"
                                      : "AI White BG + Zoom"}
                                  </Button>
                                )}
                                {Boolean(
                                  item.payload?.original_supplier_image_url &&
                                    (item.payload?.ai_optimized_image ||
                                      item.payload?.custom_uploaded_image ||
                                      item.payload.original_supplier_image_url !== item.image_url)
                                ) && (
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    color="warning"
                                    onClick={() => handleRevertSeedImage(item)}
                                  >
                                    Revert to Original
                                  </Button>
                                )}
                                <Button
                                  size="small"
                                  variant="outlined"
                                  color="warning"
                                  href={buildIstockSearchUrl(item.title)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  Find on iStock &#8599;
                                </Button>
                                <Button size="small" variant="outlined" component="label">
                                  Upload Image
                                  <input
                                    type="file"
                                    hidden
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={(e: ChangeEvent<HTMLInputElement>) => {
                                      const f = e.target.files?.[0];
                                      if (f) {
                                        void handleUploadSeedImageFile(item, f);
                                        e.target.value = "";
                                      }
                                    }}
                                  />
                                </Button>
                              </Stack>
                            </Stack>
                          )}
                        </Stack>
                      ) : (
                        <Stack spacing={0.5} alignItems="flex-end">
                          {item.applied_result?.seo_result?.seo_score != null && (
                            <Chip
                              size="small"
                              color="success"
                              variant="outlined"
                              label={`RM Score: ${item.applied_result.seo_result.seo_score}/100`}
                            />
                          )}
                          {item.applied_result?.permalink && (
                            <Button
                              size="small"
                              variant="outlined"
                              href={String(item.applied_result.permalink)}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              View in Store &#8599;
                            </Button>
                          )}
                        </Stack>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Sync Preferences, Auto-Apply Rules & Repack Tier Pricing Modal */}
      <Dialog open={pricingOpen} onClose={() => setPricingOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Seed Sync Preferences, Auto-Apply Rules &amp; Pricing</DialogTitle>
        <DialogContent dividers>
          {pricingDraft && (
            <Stack spacing={2.5} sx={{ mt: 0.5 }}>
              <Box>
                <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                  Synchronisation &amp; Auto-Apply Preferences
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                  Choose which update types are applied automatically during daily and manual sync runs
                  versus staged in the proposal queue for manual review. Every auto-applied change is
                  still recorded in the proposal history for full auditability.
                </Typography>
                <Stack spacing={0.75}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={pricingDraft.auto_apply_availability !== false}
                        onChange={(e) =>
                          setPricingDraft((prev) =>
                            prev ? { ...prev, auto_apply_availability: e.target.checked } : prev
                          )
                        }
                      />
                    }
                    label={
                      <Box>
                        <Typography variant="body2" fontWeight={600}>
                          Auto-apply stock, backorder &amp; smart supplier availability updates
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Updates backorders &amp; active supplier variations while always protecting NY physical stock (&ge;1 pack).
                        </Typography>
                      </Box>
                    }
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        checked={Boolean(pricingDraft.auto_apply_price_updates)}
                        onChange={(e) =>
                          setPricingDraft((prev) =>
                            prev ? { ...prev, auto_apply_price_updates: e.target.checked } : prev
                          )
                        }
                      />
                    }
                    label={
                      <Box>
                        <Typography variant="body2" fontWeight={600}>
                          Auto-apply retail &amp; cost price updates on existing mapped products
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Automatically updates variation retail and supplier cost prices when the difference meets the threshold below.
                        </Typography>
                      </Box>
                    }
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        checked={Boolean(pricingDraft.auto_apply_new_variations)}
                        onChange={(e) =>
                          setPricingDraft((prev) =>
                            prev ? { ...prev, auto_apply_new_variations: e.target.checked } : prev
                          )
                        }
                      />
                    }
                    label={
                      <Box>
                        <Typography variant="body2" fontWeight={600}>
                          Auto-apply missing standard pack size variations on mapped products
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Adds missing standard pack sizes (50g, 250g, 500g, 1kg) linked to the product&apos;s WSVI shared inventory group.
                        </Typography>
                      </Box>
                    }
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        checked={Boolean(pricingDraft.auto_apply_sku_mappings)}
                        onChange={(e) =>
                          setPricingDraft((prev) =>
                            prev ? { ...prev, auto_apply_sku_mappings: e.target.checked } : prev
                          )
                        }
                      />
                    }
                    label={
                      <Box>
                        <Typography variant="body2" fontWeight={600}>
                          Auto-apply high-confidence supplier SKU mappings
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Automatically binds unmapped seed variations when pattern match confidence meets the threshold below.
                        </Typography>
                      </Box>
                    }
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        checked={Boolean(pricingDraft.auto_apply_new_products)}
                        onChange={(e) =>
                          setPricingDraft((prev) =>
                            prev ? { ...prev, auto_apply_new_products: e.target.checked } : prev
                          )
                        }
                      />
                    }
                    label={
                      <Box>
                        <Typography variant="body2" fontWeight={600}>
                          Auto-create newly discovered supplier seed products
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Recommended off (manual review) so new catalogue additions can be reviewed before publishing.
                        </Typography>
                      </Box>
                    }
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        checked={pricingDraft.use_vertex_ai_copy !== false}
                        onChange={(e) =>
                          setPricingDraft((prev) =>
                            prev ? { ...prev, use_vertex_ai_copy: e.target.checked } : prev
                          )
                        }
                      />
                    }
                    label="Use Vertex AI (Gemini) to author SEO-friendly product descriptions, short descriptions & Rank Math metadata"
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        checked={Boolean(pricingDraft.auto_optimize_new_product_images)}
                        onChange={(e) =>
                          setPricingDraft((prev) =>
                            prev
                              ? { ...prev, auto_optimize_new_product_images: e.target.checked }
                              : prev
                          )
                        }
                      />
                    }
                    label="Auto-optimise new product supplier images with Vertex AI (pure #FFFFFF background & 88% zoom, 1000×1000px)"
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        checked={pricingDraft.send_digest_notifications !== false}
                        onChange={(e) =>
                          setPricingDraft((prev) =>
                            prev ? { ...prev, send_digest_notifications: e.target.checked } : prev
                          )
                        }
                      />
                    }
                    label="Send daily email digest when proposals are staged or updates are auto-applied"
                  />
                </Stack>
                <Grid container spacing={1.5} sx={{ mt: 1 }}>
                  <Grid size={{ xs: 12, sm: 5 }}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Notification Email (blank = WP admin email)"
                      placeholder="shop@naturalyield.com.au"
                      value={pricingDraft.notification_recipient ?? ""}
                      onChange={(e) =>
                        setPricingDraft((prev) =>
                          prev ? { ...prev, notification_recipient: e.target.value } : prev
                        )
                      }
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      label="Default New Product Shipping Class"
                      value={pricingDraft.default_shipping_class ?? "Global Packages"}
                      onChange={(e) =>
                        setPricingDraft((prev) =>
                          prev ? { ...prev, default_shipping_class: e.target.value } : prev
                        )
                      }
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 3 }}>
                    <TextField
                      fullWidth
                      size="small"
                      type="number"
                      label="Auto SKU Match Min Conf"
                      inputProps={{ min: 0.5, max: 1.0, step: 0.05 }}
                      value={pricingDraft.auto_sku_mapping_min_confidence ?? 0.9}
                      onChange={(e) =>
                        setPricingDraft((prev) =>
                          prev
                            ? {
                                ...prev,
                                auto_sku_mapping_min_confidence: Math.min(
                                  1,
                                  Math.max(0.5, parseFloat(e.target.value) || 0.9)
                                ),
                              }
                            : prev
                        )
                      }
                    />
                  </Grid>
                </Grid>
              </Box>

              <Divider />

              <Box>
                <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                  Retail Pricing &amp; Repack Tier Multipliers
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                  Exact supplier pack sizes (e.g. 250g, 500g, 1kg) match the supplier&apos;s retail
                  pack price. Smaller repacked sizes multiply the 1kg reference price by the tier
                  factors below.
                </Typography>
              <Grid container spacing={1.5}>
                {["25", "50", "100", "250", "500", "1000"].map((gKey) => (
                  <Grid key={gKey} size={{ xs: 6, sm: 4 }}>
                    <TextField
                      fullWidth
                      size="small"
                      type="number"
                      label={`${gKey}g Multiplier`}
                      inputProps={{ step: "0.01" }}
                      value={pricingDraft.repack_tier_multipliers[gKey] ?? ""}
                      onChange={(e) =>
                        setPricingDraft((prev) =>
                          prev
                            ? {
                                ...prev,
                                repack_tier_multipliers: {
                                  ...prev.repack_tier_multipliers,
                                  [gKey]: parseFloat(e.target.value) || 0,
                                },
                              }
                            : prev
                        )
                      }
                    />
                  </Grid>
                ))}
              </Grid>
              <Grid container spacing={1.5}>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Minimum Pack Price ($)"
                    value={pricingDraft.min_pack_retail_aud}
                    onChange={(e) =>
                      setPricingDraft((prev) =>
                        prev
                          ? { ...prev, min_pack_retail_aud: parseFloat(e.target.value) || 6 }
                          : prev
                      )
                    }
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Proposal Diff Threshold ($)"
                    value={pricingDraft.price_change_threshold_aud}
                    onChange={(e) =>
                      setPricingDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              price_change_threshold_aud: parseFloat(e.target.value) || 1,
                            }
                          : prev
                      )
                    }
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Ausallium Wholesale Disc %"
                    value={pricingDraft.ausallium_wholesale_discount_pct}
                    onChange={(e) =>
                      setPricingDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              ausallium_wholesale_discount_pct:
                                parseFloat(e.target.value) || 0,
                            }
                          : prev
                      )
                    }
                  />
                </Grid>
              </Grid>
              <FormControlLabel
                control={
                  <Switch
                    checked={pricingDraft.round_repack_to_whole_dollar}
                    onChange={(e) =>
                      setPricingDraft((prev) =>
                        prev
                          ? { ...prev, round_repack_to_whole_dollar: e.target.checked }
                          : prev
                      )
                    }
                  />
                }
                label="Round calculated repack tier prices to whole AUD dollars"
              />
              </Box>
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPricingOpen(false)} disabled={savingPricing}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => void handleSavePricing()}
            disabled={savingPricing}
          >
            {savingPricing ? <CircularProgress size={20} /> : "Save Preferences"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit New Product Copy, Image, WSVI Group & Rank Math SEO Dialog */}
      <Dialog
        open={Boolean(editItem)}
        onClose={() => setEditItem(null)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>Edit New Product Details, Image &amp; Rank Math SEO</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            {editItem && (
              <Paper variant="outlined" sx={{ p: 1.5, bgcolor: "grey.50" }}>
                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  spacing={2}
                  alignItems={{ xs: "flex-start", sm: "center" }}
                  justifyContent="space-between"
                >
                  <Stack direction="row" spacing={1.5} alignItems="center">
                    {editItem.image_url && (
                      <Box
                        component="img"
                        src={editItem.image_url}
                        alt={editTitle}
                        sx={{
                          width: 84,
                          height: 84,
                          objectFit: "contain",
                          bgcolor: "common.white",
                          borderRadius: 1,
                          border: "1px solid",
                          borderColor: "divider",
                        }}
                      />
                    )}
                    {editItem.payload?.original_supplier_image_url &&
                      editItem.payload.original_supplier_image_url !== editItem.image_url && (
                        <Box>
                          <Typography variant="caption" color="text.secondary" display="block">
                            Original Supplier Photo:
                          </Typography>
                          <Box
                            component="img"
                            src={String(editItem.payload.original_supplier_image_url)}
                            alt="Original supplier"
                            sx={{
                              width: 56,
                              height: 56,
                              objectFit: "cover",
                              borderRadius: 1,
                              border: "1px solid",
                              borderColor: "divider",
                            }}
                          />
                        </Box>
                      )}
                    <Box>
                      <Typography variant="subtitle2" fontWeight={700}>
                        Product Image Controls
                      </Typography>
                      {editItem.payload?.visual_subject_note && (
                        <Typography variant="caption" color="warning.dark" display="block">
                          {String(editItem.payload.visual_subject_note)}
                        </Typography>
                      )}
                    </Box>
                  </Stack>
                  <Stack direction="row" spacing={0.75} flexWrap="wrap" sx={{ gap: 0.5 }}>
                    <Button
                      size="small"
                      variant="outlined"
                      color="secondary"
                      disabled={Boolean(rowBusy[editItem.proposal_id])}
                      onClick={() => handleAiOptimizeSeedImage(editItem)}
                    >
                      AI White BG + Zoom
                    </Button>
                    {Boolean(
                      editItem.payload?.original_supplier_image_url &&
                        editItem.payload.original_supplier_image_url !== editItem.image_url
                    ) && (
                      <Button
                        size="small"
                        variant="outlined"
                        color="warning"
                        disabled={Boolean(rowBusy[editItem.proposal_id])}
                        onClick={() => handleRevertSeedImage(editItem)}
                      >
                        Revert to Original
                      </Button>
                    )}
                    <Button
                      size="small"
                      variant="outlined"
                      color="warning"
                      href={buildIstockSearchUrl(editTitle || editItem.title)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Find on iStock &#8599;
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      component="label"
                      disabled={Boolean(rowBusy[editItem.proposal_id])}
                    >
                      Upload Image
                      <input
                        type="file"
                        hidden
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e: ChangeEvent<HTMLInputElement>) => {
                          const f = e.target.files?.[0];
                          if (f && editItem) {
                            void handleUploadSeedImageFile(editItem, f);
                            e.target.value = "";
                          }
                        }}
                      />
                    </Button>
                  </Stack>
                </Stack>
              </Paper>
            )}
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Product Title"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 2.5 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Parent SKU"
                  value={editSku}
                  onChange={(e) => setEditSku(e.target.value.toUpperCase())}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 2.5 }}>
                <FormControl fullWidth size="small">
                  <InputLabel>Category</InputLabel>
                  <Select
                    label="Category"
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                  >
                    <MenuItem value="Microgreen Seeds">Microgreen Seeds</MenuItem>
                    <MenuItem value="Sprouting Seeds">Sprouting Seeds</MenuItem>
                    <MenuItem value="Baby Leaf & Salad Greens">Baby Leaf &amp; Salad Greens</MenuItem>
                    <MenuItem value="Brassicas & Leafy Vegetables">Brassicas &amp; Leafy Vegetables</MenuItem>
                    <MenuItem value="Asian Vegetable Greens">Asian Vegetable Greens</MenuItem>
                    <MenuItem value="Root & Garden Vegetables">Root &amp; Garden Vegetables</MenuItem>
                    <MenuItem value="Culinary Herb Seeds">Culinary Herb Seeds</MenuItem>
                    <MenuItem value="Basil Seeds">Basil Seeds</MenuItem>
                    <MenuItem value="Tea & Medicinal Herbs">Tea &amp; Medicinal Herbs</MenuItem>
                    <MenuItem value="Onion Bulbs">Onion Bulbs</MenuItem>
                    <MenuItem value="Shallot & Leek Bulbs">Shallot &amp; Leek Bulbs</MenuItem>
                    <MenuItem value="Garlic Bulbs">Garlic Bulbs</MenuItem>
                    <MenuItem value="Edible & Cut Flower Seeds">Edible &amp; Cut Flower Seeds</MenuItem>
                    <MenuItem value="Bee & Pollinator Seed Mixes">Bee &amp; Pollinator Seed Mixes</MenuItem>
                    <MenuItem value="Flowering Bulbs & Corms">Flowering Bulbs &amp; Corms</MenuItem>
                    <MenuItem value="Green Manure & Soil Builders">Green Manure &amp; Soil Builders</MenuItem>
                    <MenuItem value="Nitrogen-Fixing Legumes">Nitrogen-Fixing Legumes</MenuItem>
                    <MenuItem value="Pasture & Grazing Grains">Pasture &amp; Grazing Grains</MenuItem>
                    <MenuItem value="Poultry, Forage & Pet Greens">Poultry, Forage &amp; Pet Greens</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid size={{ xs: 12, sm: 3 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="WSVI Shared Inventory Group"
                  value={editGroupName}
                  onChange={(e) => setEditGroupName(e.target.value)}
                />
              </Grid>
            </Grid>
            <TextField
              fullWidth
              multiline
              minRows={3}
              size="small"
              label="Product Short Description (HTML)"
              value={editShortDesc}
              onChange={(e) => setEditShortDesc(e.target.value)}
            />
            <TextField
              fullWidth
              multiline
              minRows={6}
              size="small"
              label="Product Full Description (HTML — SEO Optimised)"
              value={editFullDesc}
              onChange={(e) => setEditFullDesc(e.target.value)}
            />
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 5 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Rank Math Focus Keyword"
                  value={editFocusKw}
                  onChange={(e) => setEditFocusKw(e.target.value)}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 7 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Rank Math SEO Title (target 45–60 chars)"
                  value={editSeoTitle}
                  onChange={(e) => setEditSeoTitle(e.target.value)}
                  helperText={`${editSeoTitle.length} chars`}
                />
              </Grid>
            </Grid>
            <TextField
              fullWidth
              multiline
              minRows={2}
              size="small"
              label="Rank Math Meta Description (target 135–158 chars)"
              value={editSeoDesc}
              onChange={(e) => setEditSeoDesc(e.target.value)}
              helperText={`${editSeoDesc.length} chars`}
            />
            <TextField
              fullWidth
              size="small"
              label="Primary Image Alt Text"
              value={editThumbAlt}
              onChange={(e) => setEditThumbAlt(e.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ justifyContent: "space-between", px: 3 }}>
          <Button
            variant="outlined"
            color="secondary"
            onClick={() => void handleModalGenerateVertexAi()}
            disabled={savingEdit || generatingModalAi}
          >
            {generatingModalAi ? (
              <>
                <CircularProgress size={16} sx={{ mr: 1 }} /> Generating with Vertex AI...
              </>
            ) : (
              "Regenerate Copy & SEO with Vertex AI"
            )}
          </Button>
          <Stack direction="row" spacing={1}>
            <Button onClick={() => setEditItem(null)} disabled={savingEdit || generatingModalAi}>
              Cancel
            </Button>
            <Button
              variant="contained"
              onClick={() => void handleSaveProposalEdits()}
              disabled={savingEdit || generatingModalAi}
            >
              {savingEdit ? <CircularProgress size={20} /> : "Save Proposal Details"}
            </Button>
          </Stack>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={4500}
        onClose={(_, reason) => {
          if (reason === "clickaway") return;
          setToast(null);
        }}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        {toast ? (
          <Alert
            severity={toast.severity}
            variant="filled"
            onClose={() => setToast(null)}
            sx={{ boxShadow: 4 }}
          >
            {toast.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </Stack>
  );
}
