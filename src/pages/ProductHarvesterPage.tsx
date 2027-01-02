import { ChangeEvent, DragEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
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
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  aiOptimizeHarvesterImage,
  applyHarvesterProposal,
  autoMatchHarvesterProposals,
  buildIstockSearchUrl,
  bulkApplyHarvesterProposals,
  createHarvesterProposalFromSourceProduct,
  createHarvesterProposalFromUrl,
  getHarvesterBacklog,
  getHarvesterOverview,
  HarvesterBacklogItem,
  HarvesterCandidateImage,
  HarvesterOverview,
  HarvesterProposal,
  HarvesterScope,
  HarvesterSourceSearchItem,
  refreshHarvesterFeeds,
  rollbackHarvesterProposal,
  searchHarvesterSources,
  syncHarvesterSource,
  updateHarvesterProposal,
  uploadAndApplyHarvesterImage,
} from "../api/harvesterApi";
import SeedHarvesterPanel from "../components/SeedHarvesterPanel";

const SOURCE_LABELS: Record<string, string> = {
  ausallium: "Ausallium",
  seedmart: "Seedmart",
  happy_valley_seeds: "Happy Valley Seeds",
  bootstrap_farmer: "Bootstrap Farmer",
  greenstalk: "GreenStalk",
  ladbrooke: "Ladbrooke",
  quality_products: "Quality Products",
  istock: "iStock Licensed",
  vertex_ai: "Vertex AI Studio",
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

const MIN_REQUIRED_DIMENSION = 500;
const MAX_UPLOAD_DIMENSION = 1800;
const MAX_CONCURRENT_BACKGROUND_SYNCS = 3;

interface PreparedUploadImage {
  dataUrl: string;
  width: number;
  height: number;
  filename: string;
}

interface RowSyncStatus {
  syncing: boolean;
  label: string;
  previewUrl?: string;
  dimensionsLabel?: string;
  error?: string;
}

interface ToastState {
  severity: "success" | "info" | "warning" | "error";
  message: string;
}

function getRowKey(
  item: Pick<HarvesterBacklogItem, "entity_type" | "entity_id" | "role" | "current_attachment_id">
): string {
  return `${item.entity_type}-${item.entity_id}-${item.role}-${item.current_attachment_id}`;
}

async function prepareImageForUpload(file: File): Promise<PreparedUploadImage> {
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

  const origW = img.naturalWidth;
  const origH = img.naturalHeight;
  if (origW < MIN_REQUIRED_DIMENSION || origH < MIN_REQUIRED_DIMENSION) {
    throw new Error(
      `"${file.name}" is ${origW}×${origH}px — must be at least ${MIN_REQUIRED_DIMENSION}×${MIN_REQUIRED_DIMENSION}px.`
    );
  }

  // Downscale large studio / iStock originals client-side (to <=1800px) so background uploads transfer fast (~250KB instead of ~20MB).
  if (origW > MAX_UPLOAD_DIMENSION || origH > MAX_UPLOAD_DIMENSION) {
    const scaleForMax = Math.min(MAX_UPLOAD_DIMENSION / origW, MAX_UPLOAD_DIMENSION / origH);
    const minScaleAllowed = Math.max(MIN_REQUIRED_DIMENSION / origW, MIN_REQUIRED_DIMENSION / origH);
    const scale = Math.min(1, Math.max(scaleForMax, minScaleAllowed));
    const targetW = Math.round(origW * scale);
    const targetH = Math.round(origH * scale);

    if (targetW < origW && targetH < origH && typeof document !== "undefined") {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const preserveAlpha = file.type === "image/png" || file.type === "image/webp";
          const outMime = preserveAlpha ? "image/webp" : "image/jpeg";
          const resizedDataUrl = canvas.toDataURL(outMime, 0.9);
          if (resizedDataUrl && resizedDataUrl.startsWith("data:image/")) {
            const ext = outMime === "image/webp" ? ".webp" : ".jpg";
            const cleanName = file.name.replace(/\.(jpe?g|png|webp)$/i, "") + ext;
            return {
              dataUrl: resizedDataUrl,
              width: targetW,
              height: targetH,
              filename: cleanName,
            };
          }
        }
      } catch {
        // Fallback to rawDataUrl (e.g. test environments without canvas implementation)
      }
    }
  }

  return {
    dataUrl: rawDataUrl,
    width: origW,
    height: origH,
    filename: file.name,
  };
}

export default function ProductHarvesterPage() {
  const initialParams = useMemo(() => {
    if (typeof window === "undefined") {
      return { tab: "seeds" as const, type: "", scope: "active_primary" as HarvesterScope, search: "" };
    }
    const sp = new URLSearchParams(window.location.search);
    const t = sp.get("tab");
    const rawScope = sp.get("scope") || "active_primary";
    const validScopes: HarvesterScope[] = [
      "active_primary",
      "oos_primary",
      "gallery",
      "all",
      "all_published_primary",
      "all_published_images",
    ];
    return {
      tab: t === "images" ? ("images" as const) : ("seeds" as const),
      type: sp.get("type") || "",
      scope: validScopes.includes(rawScope as HarvesterScope)
        ? (rawScope as HarvesterScope)
        : ("active_primary" as HarvesterScope),
      search: sp.get("search") || "",
    };
  }, []);

  const [activeTab, setActiveTab] = useState<"seeds" | "images">(initialParams.tab);
  const [overview, setOverview] = useState<HarvesterOverview | null>(null);
  const [items, setItems] = useState<HarvesterBacklogItem[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [tableRefreshing, setTableRefreshing] = useState(false);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [rowSyncMap, setRowSyncMap] = useState<Record<string, RowSyncStatus>>({});

  const [scope, setScope] = useState<HarvesterScope>(initialParams.scope);
  const [sourceFilter, setSourceFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState(initialParams.search);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(50);

  const [selectedRowKeys, setSelectedRowKeys] = useState<Record<string, boolean>>({});

  // Vertex AI Studio Settings Modal State
  const [aiDialogOpen, setAiDialogOpen] = useState(false);
  const [aiTargetSize, setAiTargetSize] = useState<number>(1000);
  const [aiFillPercent, setAiFillPercent] = useState<number>(88);
  const [aiPreferCandidate, setAiPreferCandidate] = useState<boolean>(true);
  const [aiAutoApply, setAiAutoApply] = useState<boolean>(false);
  const [aiCustomPrompt, setAiCustomPrompt] = useState<string>("");

  // Candidate Search / URL Drawer state
  const [drawerItem, setDrawerItem] = useState<HarvesterBacklogItem | null>(null);
  const [drawerSourceKey, setDrawerSourceKey] = useState("bootstrap_farmer");
  const [drawerQuery, setDrawerQuery] = useState("");
  const [drawerSearchResults, setDrawerSearchResults] = useState<HarvesterSourceSearchItem[]>([]);
  const [drawerSearching, setDrawerSearching] = useState(false);
  const [drawerUrl, setDrawerUrl] = useState("");
  const [drawerIstockPhrase, setDrawerIstockPhrase] = useState("");
  const [dragActive, setDragActive] = useState(false);

  const hasLoadedOnceRef = useRef(false);
  const activeWorkersRef = useRef(0);
  const taskQueueRef = useRef<Array<() => Promise<void>>>([]);

  const pumpBackgroundQueue = useCallback(() => {
    while (
      activeWorkersRef.current < MAX_CONCURRENT_BACKGROUND_SYNCS &&
      taskQueueRef.current.length > 0
    ) {
      const nextTask = taskQueueRef.current.shift();
      if (!nextTask) break;
      activeWorkersRef.current += 1;
      void nextTask().finally(() => {
        activeWorkersRef.current -= 1;
        pumpBackgroundQueue();
      });
    }
  }, []);

  const enqueueBackgroundTask = useCallback(
    (task: () => Promise<void>) => {
      taskQueueRef.current.push(task);
      pumpBackgroundQueue();
    },
    [pumpBackgroundQueue]
  );

  const refreshOverviewSilent = useCallback(async () => {
    try {
      const ov = await getHarvesterOverview();
      setOverview(ov);
    } catch {
      // Non-critical silent KPI refresh; leave existing overview intact
    }
  }, []);

  const loadAll = useCallback(async () => {
    if (!hasLoadedOnceRef.current) {
      setInitialLoading(true);
    } else {
      setTableRefreshing(true);
    }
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
      hasLoadedOnceRef.current = true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Product Harvester data.");
    } finally {
      setInitialLoading(false);
      setTableRefreshing(false);
    }
  }, [scope, sourceFilter, statusFilter, search]);

  useEffect(() => {
    setPage(0);
  }, [scope, sourceFilter, statusFilter, search]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const updateRowProposalInPlace = useCallback(
    (rowKey: string, updatedProposal: HarvesterProposal) => {
      setItems((prev) =>
        prev.map((it) => (getRowKey(it) === rowKey ? { ...it, proposal: updatedProposal } : it))
      );
      if (updatedProposal.status !== "draft" && updatedProposal.status !== "approved") {
        setSelectedRowKeys((prev) => {
          if (!prev[rowKey]) return prev;
          const next = { ...prev };
          delete next[rowKey];
          return next;
        });
      }
    },
    []
  );

  const setRowStatus = useCallback((rowKey: string, status: RowSyncStatus | null) => {
    setRowSyncMap((prev) => {
      const next = { ...prev };
      if (!status) {
        delete next[rowKey];
      } else {
        next[rowKey] = status;
      }
      return next;
    });
  }, []);

  const activeBackgroundCount = useMemo(
    () => Object.values(rowSyncMap).filter((s) => s.syncing).length,
    [rowSyncMap]
  );

  const selectableItems = useMemo(
    () => items.filter((it) => !rowSyncMap[getRowKey(it)]?.syncing),
    [items, rowSyncMap]
  );

  const selectedItems = useMemo(
    () => selectableItems.filter((it) => Boolean(selectedRowKeys[getRowKey(it)])),
    [selectableItems, selectedRowKeys]
  );

  const actionableProposals = useMemo(
    () =>
      selectableItems
        .map((it) => it.proposal)
        .filter((p): p is NonNullable<typeof p> =>
          Boolean(p && (p.status === "draft" || p.status === "approved"))
        ),
    [selectableItems]
  );

  const checkedIds = useMemo(
    () =>
      selectedItems
        .map((it) => it.proposal)
        .filter((p): p is NonNullable<typeof p> =>
          Boolean(p && (p.status === "draft" || p.status === "approved"))
        )
        .map((p) => p.proposal_id),
    [selectedItems]
  );

  const pagedItems = useMemo(
    () => items.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
    [items, page, rowsPerPage]
  );

  const pagedSelectableKeys = useMemo(
    () =>
      pagedItems
        .filter((it) => !rowSyncMap[getRowKey(it)]?.syncing)
        .map((it) => getRowKey(it)),
    [pagedItems, rowSyncMap]
  );

  const pagedCheckedCount = useMemo(
    () => pagedSelectableKeys.filter((rk) => Boolean(selectedRowKeys[rk])).length,
    [pagedSelectableKeys, selectedRowKeys]
  );

  const handleSyncSource = async (sourceKey: string, label: string) => {
    setBusyMessage(`Syncing ${label} product catalogue...`);
    setError(null);
    try {
      const res = await syncHarvesterSource(sourceKey);
      setToast({
        severity: "success",
        message: `Synced ${label}: ${res.total_products} products (${res.new_products} new, ${res.changed_products} updated).`,
      });
      await refreshOverviewSilent();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to sync ${label}`);
    } finally {
      setBusyMessage(null);
    }
  };

  const handleAutoMatch = async () => {
    setBusyMessage("Harvesting supplier catalogues & matching high-resolution product images...");
    setError(null);
    try {
      const res = await autoMatchHarvesterProposals({
        scope,
        source_key: sourceFilter || undefined,
        sync_missing_sources: true,
      });
      setToast({
        severity: "success",
        message:
          `Matched ${res.created_proposals} of ${res.evaluated_items} eligible items` +
          (res.synced_sources.length ? ` (auto-synced: ${res.synced_sources.join(", ")})` : "") +
          ".",
      });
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
      setToast({
        severity: "error",
        message: err instanceof Error ? err.message : "Failed to switch candidate image.",
      });
    }
  };

  const handleApplySingle = (item: HarvesterBacklogItem, proposal: HarvesterProposal) => {
    const rowKey = getRowKey(item);
    setRowStatus(rowKey, {
      syncing: true,
      label: "Applying in background...",
      previewUrl: proposal.selected_image_url,
      dimensionsLabel: `${proposal.selected_width}×${proposal.selected_height}px`,
    });

    enqueueBackgroundTask(async () => {
      try {
        const updated = await applyHarvesterProposal(proposal.proposal_id);
        updateRowProposalInPlace(rowKey, updated);
        setRowStatus(rowKey, null);
        setToast({
          severity: "success",
          message: `Synced high-res image to "${item.title}".`,
        });
        void refreshOverviewSilent();
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to apply image.";
        setRowStatus(rowKey, { syncing: false, label: "", error: msg });
        setToast({ severity: "error", message: `${item.title}: ${msg}` });
      }
    });
  };

  const handleRejectSingle = (item: HarvesterBacklogItem, proposalId: string) => {
    const rowKey = getRowKey(item);
    setRowStatus(rowKey, { syncing: true, label: "Rejecting..." });

    enqueueBackgroundTask(async () => {
      try {
        const updated = await updateHarvesterProposal(proposalId, { status: "rejected" });
        updateRowProposalInPlace(rowKey, updated);
        setRowStatus(rowKey, null);
        void refreshOverviewSilent();
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to reject proposal.";
        setRowStatus(rowKey, { syncing: false, label: "", error: msg });
        setToast({ severity: "error", message: msg });
      }
    });
  };

  const handleRevertDraftToOriginal = (item: HarvesterBacklogItem, proposalId: string) => {
    const rowKey = getRowKey(item);
    setRowStatus(rowKey, { syncing: true, label: "Reverting to original..." });

    enqueueBackgroundTask(async () => {
      try {
        await updateHarvesterProposal(proposalId, { status: "rejected" });
        setItems((prev) =>
          prev.map((it) => (getRowKey(it) === rowKey ? { ...it, proposal: null } : it))
        );
        setSelectedRowKeys((prev) => {
          if (!prev[rowKey]) return prev;
          const next = { ...prev };
          delete next[rowKey];
          return next;
        });
        setRowStatus(rowKey, null);
        setToast({
          severity: "info",
          message: `Reverted "${item.title}" to its original image.`,
        });
        void refreshOverviewSilent();
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to revert candidate.";
        setRowStatus(rowKey, { syncing: false, label: "", error: msg });
        setToast({ severity: "error", message: msg });
      }
    });
  };

  const handleRollbackSingle = (item: HarvesterBacklogItem, proposalId: string) => {
    const rowKey = getRowKey(item);
    setRowStatus(rowKey, { syncing: true, label: "Rolling back..." });

    enqueueBackgroundTask(async () => {
      try {
        const updated = await rollbackHarvesterProposal(proposalId);
        updateRowProposalInPlace(rowKey, updated);
        setRowStatus(rowKey, null);
        setToast({
          severity: "info",
          message: `Rolled back image on "${item.title}".`,
        });
        void refreshOverviewSilent();
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to roll back image.";
        setRowStatus(rowKey, { syncing: false, label: "", error: msg });
        setToast({ severity: "error", message: msg });
      }
    });
  };

  const resolveAiSourceUrl = useCallback(
    (item: HarvesterBacklogItem): string => {
      if (
        aiPreferCandidate &&
        item.proposal &&
        (item.proposal.status === "draft" || item.proposal.status === "approved") &&
        item.proposal.selected_image_url
      ) {
        return item.proposal.selected_image_url;
      }
      return item.current_image_url;
    },
    [aiPreferCandidate]
  );

  const handleAiOptimizeSingle = useCallback(
    (item: HarvesterBacklogItem, overrideAutoApply?: boolean) => {
      const rowKey = getRowKey(item);
      const effectiveAutoApply = overrideAutoApply ?? aiAutoApply;
      const srcUrl = resolveAiSourceUrl(item);
      setRowStatus(rowKey, {
        syncing: true,
        label: effectiveAutoApply
          ? "Vertex AI White BG + Zoom & Applying..."
          : "Vertex AI White BG + Zoom...",
        previewUrl: srcUrl,
        dimensionsLabel: `Target ${aiTargetSize}×${aiTargetSize}px`,
      });

      enqueueBackgroundTask(async () => {
        try {
          const created = await aiOptimizeHarvesterImage({
            entity_type: item.entity_type,
            entity_id: item.entity_id,
            parent_id: item.parent_id,
            role: item.role,
            sku: item.sku,
            entity_title: item.title,
            categories: item.categories,
            current_attachment_id: item.current_attachment_id,
            current_image_url: item.current_image_url,
            current_width: item.current_width,
            current_height: item.current_height,
            source_image_url: srcUrl,
            target_size: aiTargetSize,
            fill_ratio: Math.min(0.95, Math.max(0.65, aiFillPercent / 100)),
            custom_prompt: aiCustomPrompt.trim(),
            alt_text: item.current_alt || item.title,
            auto_apply: effectiveAutoApply,
          });
          updateRowProposalInPlace(rowKey, created);
          setRowStatus(rowKey, null);
          setToast({
            severity: "success",
            message: effectiveAutoApply
              ? `Vertex AI optimised & applied ${created.applied_width || aiTargetSize}×${created.applied_height || aiTargetSize}px white-background image to "${item.title}".`
              : `Staged ${created.selected_width}×${created.selected_height}px Vertex AI white-background preview for "${item.title}".`,
          });
          void refreshOverviewSilent();
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Vertex AI image optimisation failed.";
          setRowStatus(rowKey, { syncing: false, label: "", error: msg });
          setToast({ severity: "error", message: `${item.title}: ${msg}` });
        }
      });
    },
    [
      aiAutoApply,
      aiCustomPrompt,
      aiFillPercent,
      aiTargetSize,
      enqueueBackgroundTask,
      refreshOverviewSilent,
      resolveAiSourceUrl,
      setRowStatus,
      updateRowProposalInPlace,
    ]
  );

  const handleBatchAiOptimize = useCallback(
    (targets: HarvesterBacklogItem[], overrideAutoApply?: boolean) => {
      if (targets.length === 0) return;
      const effectiveAutoApply = overrideAutoApply ?? aiAutoApply;
      setSelectedRowKeys({});
      setAiDialogOpen(false);

      let completed = 0;
      let failed = 0;
      const total = targets.length;

      for (const target of targets) {
        const rk = getRowKey(target);
        const srcUrl = resolveAiSourceUrl(target);
        setRowStatus(rk, {
          syncing: true,
          label: "Queued for Vertex AI Studio...",
          previewUrl: srcUrl,
          dimensionsLabel: `Target ${aiTargetSize}×${aiTargetSize}px`,
        });

        enqueueBackgroundTask(async () => {
          setRowStatus(rk, {
            syncing: true,
            label: effectiveAutoApply
              ? "Vertex AI White BG + Zoom & Applying..."
              : "Vertex AI White BG + Zoom...",
            previewUrl: srcUrl,
            dimensionsLabel: `Target ${aiTargetSize}×${aiTargetSize}px`,
          });
          try {
            const created = await aiOptimizeHarvesterImage({
              entity_type: target.entity_type,
              entity_id: target.entity_id,
              parent_id: target.parent_id,
              role: target.role,
              sku: target.sku,
              entity_title: target.title,
              categories: target.categories,
              current_attachment_id: target.current_attachment_id,
              current_image_url: target.current_image_url,
              current_width: target.current_width,
              current_height: target.current_height,
              source_image_url: srcUrl,
              target_size: aiTargetSize,
              fill_ratio: Math.min(0.95, Math.max(0.65, aiFillPercent / 100)),
              custom_prompt: aiCustomPrompt.trim(),
              alt_text: target.current_alt || target.title,
              auto_apply: effectiveAutoApply,
            });
            updateRowProposalInPlace(rk, created);
            setRowStatus(rk, null);
            completed += 1;
          } catch (err) {
            const msg = err instanceof Error ? err.message : "Vertex AI optimisation failed.";
            setRowStatus(rk, { syncing: false, label: "", error: msg });
            failed += 1;
          } finally {
            if (completed + failed === total) {
              setToast({
                severity: failed > 0 ? "warning" : "success",
                message:
                  failed > 0
                    ? `Vertex AI batch finished: ${completed} optimised, ${failed} failed.`
                    : effectiveAutoApply
                      ? `Vertex AI optimised & applied all ${completed} product image(s) to WordPress.`
                      : `Vertex AI staged ${completed} white-background zoomed preview(s) — review & click Apply!`,
              });
              void refreshOverviewSilent();
            }
          }
        });
      }
    },
    [
      aiAutoApply,
      aiCustomPrompt,
      aiFillPercent,
      aiTargetSize,
      enqueueBackgroundTask,
      refreshOverviewSilent,
      resolveAiSourceUrl,
      setRowStatus,
      updateRowProposalInPlace,
    ]
  );

  const handleBulkApply = async () => {
    const ids = checkedIds.length > 0 ? checkedIds : actionableProposals.map((p) => p.proposal_id);
    if (ids.length === 0) return;

    const idSet = new Set(ids);
    const targetRows = items.filter((it) => it.proposal && idSet.has(it.proposal.proposal_id));
    setSelectedRowKeys({});

    for (const row of targetRows) {
      const prop = row.proposal;
      if (!prop) continue;
      const rk = getRowKey(row);
      setRowStatus(rk, {
        syncing: true,
        label: "Queued for sync...",
        previewUrl: prop.selected_image_url,
        dimensionsLabel: `${prop.selected_width}×${prop.selected_height}px`,
      });
    }

    // Stream bulk-apply through the background worker pool so the UI stays completely responsive without reloading the page.
    let successCount = 0;
    let failCount = 0;
    const totalToSync = targetRows.length;

    if (totalToSync > 12) {
      // Use server batch endpoint in chunks of 10 while keeping rows mounted in place
      const chunks: HarvesterBacklogItem[][] = [];
      for (let i = 0; i < targetRows.length; i += 10) {
        chunks.push(targetRows.slice(i, i + 10));
      }
      for (const chunk of chunks) {
        enqueueBackgroundTask(async () => {
          const chunkIds = chunk
            .map((r) => r.proposal?.proposal_id)
            .filter((id): id is string => Boolean(id));
          try {
            const res = await bulkApplyHarvesterProposals(chunkIds);
            const appliedById = new Map(res.applied.map((p) => [p.proposal_id, p]));
            const errById = new Map(res.errors.map((e) => [e.proposal_id, e.error]));
            for (const r of chunk) {
              const rk = getRowKey(r);
              const pid = r.proposal?.proposal_id || "";
              const updated = appliedById.get(pid);
              if (updated) {
                updateRowProposalInPlace(rk, updated);
                setRowStatus(rk, null);
                successCount += 1;
              } else {
                setRowStatus(rk, {
                  syncing: false,
                  label: "",
                  error: errById.get(pid) || "Failed to apply",
                });
                failCount += 1;
              }
            }
            if (successCount + failCount === totalToSync) {
              setToast({
                severity: failCount > 0 ? "warning" : "success",
                message:
                  failCount > 0
                    ? `Background sync finished: ${successCount} applied, ${failCount} failed.`
                    : `Synced all ${successCount} product image(s) to WordPress.`,
              });
              void refreshOverviewSilent();
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : "Batch apply failed.";
            for (const r of chunk) {
              setRowStatus(getRowKey(r), { syncing: false, label: "", error: msg });
              failCount += 1;
            }
          }
        });
      }
    } else {
      for (const row of targetRows) {
        const prop = row.proposal;
        if (!prop) continue;
        const rk = getRowKey(row);
        enqueueBackgroundTask(async () => {
          setRowStatus(rk, {
            syncing: true,
            label: "Applying in background...",
            previewUrl: prop.selected_image_url,
            dimensionsLabel: `${prop.selected_width}×${prop.selected_height}px`,
          });
          try {
            const updated = await applyHarvesterProposal(prop.proposal_id);
            updateRowProposalInPlace(rk, updated);
            setRowStatus(rk, null);
            successCount += 1;
          } catch (err) {
            const msg = err instanceof Error ? err.message : "Failed to apply image.";
            setRowStatus(rk, { syncing: false, label: "", error: msg });
            failCount += 1;
          } finally {
            if (successCount + failCount === totalToSync) {
              setToast({
                severity: failCount > 0 ? "warning" : "success",
                message:
                  failCount > 0
                    ? `Background sync finished: ${successCount} applied, ${failCount} failed.`
                    : `Synced ${successCount} product image(s) to WordPress.`,
              });
              void refreshOverviewSilent();
            }
          }
        });
      }
    }
  };

  const handleRefreshFeeds = async () => {
    try {
      const res = await refreshHarvesterFeeds();
      setToast({ severity: "success", message: res.message });
    } catch (err) {
      setToast({
        severity: "error",
        message: err instanceof Error ? err.message : "Failed to queue feed refresh.",
      });
    }
  };

  const scheduleUploadForTarget = useCallback(
    (target: HarvesterBacklogItem, prepared: PreparedUploadImage, sourceKey: "istock" | "manual") => {
      const rowKey = getRowKey(target);
      setRowStatus(rowKey, {
        syncing: true,
        label: "Syncing to WordPress...",
        previewUrl: prepared.dataUrl,
        dimensionsLabel: `${prepared.width}×${prepared.height}px`,
      });

      enqueueBackgroundTask(async () => {
        try {
          const updatedProposal = await uploadAndApplyHarvesterImage({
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
            source_key: sourceKey,
            filename: prepared.filename,
            image_base64: prepared.dataUrl,
            alt_text: target.current_alt || target.title,
          });
          updateRowProposalInPlace(rowKey, updatedProposal);
          setRowStatus(rowKey, null);
          setToast({
            severity: "success",
            message: `Synced "${prepared.filename}" (${updatedProposal.applied_width || prepared.width}×${updatedProposal.applied_height || prepared.height}px) to "${target.title}".`,
          });
          void refreshOverviewSilent();
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Upload failed.";
          setRowStatus(rowKey, { syncing: false, label: "", error: msg });
          setToast({ severity: "error", message: `${target.title}: ${msg}` });
        }
      });
    },
    [enqueueBackgroundTask, refreshOverviewSilent, setRowStatus, updateRowProposalInPlace]
  );

  const handleSingleFileUpload = async (item: HarvesterBacklogItem, file: File) => {
    const rowKey = getRowKey(item);
    setRowStatus(rowKey, { syncing: true, label: "Preparing image..." });
    try {
      const prepared = await prepareImageForUpload(file);
      scheduleUploadForTarget(item, prepared, item.istock_asset_id ? "istock" : "manual");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Upload validation failed.";
      setRowStatus(rowKey, { syncing: false, label: "", error: msg });
      setToast({ severity: "error", message: msg });
    }
  };

  const handleBulkIstockFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    let queuedCount = 0;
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
        const prepared = await prepareImageForUpload(file);
        for (const target of matchingItems) {
          scheduleUploadForTarget(target, prepared, "istock");
          queuedCount += 1;
        }
      } catch (err) {
        unmatchedNames.push(`${file.name} (${err instanceof Error ? err.message : "error"})`);
      }
    }

    if (queuedCount > 0) {
      setToast({
        severity: unmatchedNames.length > 0 ? "warning" : "info",
        message:
          `Syncing ${queuedCount} iStock image(s) in the background` +
          (unmatchedNames.length ? `. Skipped/unmatched: ${unmatchedNames.join(", ")}` : "..."),
      });
    } else if (unmatchedNames.length > 0) {
      setToast({
        severity: "error",
        message: `Could not match dropped file(s) by iStock ID in current view: ${unmatchedNames.join(", ")}. Ensure filenames contain the numeric iStock ID or use a row's Upload button.`,
      });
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
    setDrawerIstockPhrase(
      item.base_title
        .replace(/\b(?:Bootstrap Farmer|Greenstalk|Ladbrooke|Ausallium|Happy Valley|Seedmart)\b/gi, "")
        .replace(/[|]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
    );
    setDrawerSearchResults([]);
  };

  const runDrawerSearch = async () => {
    setDrawerSearching(true);
    try {
      const res = await searchHarvesterSources(drawerSourceKey, drawerQuery);
      setDrawerSearchResults(res.items);
    } catch (err) {
      setToast({
        severity: "error",
        message: err instanceof Error ? err.message : "Supplier search failed.",
      });
    } finally {
      setDrawerSearching(false);
    }
  };

  const handlePickSourceProductImage = (
    sp: HarvesterSourceSearchItem,
    chosenImg: { url: string; width: number; height: number; alt?: string }
  ) => {
    if (!drawerItem) return;
    const targetItem = drawerItem;
    const rowKey = getRowKey(targetItem);
    setDrawerItem(null);

    setRowStatus(rowKey, {
      syncing: true,
      label: "Saving candidate...",
      previewUrl: chosenImg.url,
      dimensionsLabel: `${chosenImg.width}×${chosenImg.height}px`,
    });

    enqueueBackgroundTask(async () => {
      try {
        const created = await createHarvesterProposalFromSourceProduct({
          entity_type: targetItem.entity_type,
          entity_id: targetItem.entity_id,
          parent_id: targetItem.parent_id,
          role: targetItem.role,
          sku: targetItem.sku,
          entity_title: targetItem.title,
          current_attachment_id: targetItem.current_attachment_id,
          current_image_url: targetItem.current_image_url,
          current_width: targetItem.current_width,
          current_height: targetItem.current_height,
          source_key: sp.source_key,
          external_product_id: sp.external_product_id,
          source_product_title: sp.title,
          source_product_url: sp.source_url,
          selected_image_url: chosenImg.url,
          selected_width: chosenImg.width,
          selected_height: chosenImg.height,
          selected_alt_text: targetItem.current_alt || targetItem.title,
          candidate_images: sp.images.map((im) => ({
            url: im.url,
            width: im.width,
            height: im.height,
            alt: im.alt || sp.title,
            label: `${im.width}×${im.height}`,
          })),
        });
        updateRowProposalInPlace(rowKey, created);
        setRowStatus(rowKey, null);
        setToast({
          severity: "success",
          message: `Staged candidate image for "${targetItem.title}".`,
        });
        void refreshOverviewSilent();
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to save candidate proposal.";
        setRowStatus(rowKey, { syncing: false, label: "", error: msg });
        setToast({ severity: "error", message: msg });
      }
    });
  };

  const handleExtractFromUrl = () => {
    if (!drawerItem || !drawerUrl.trim()) return;
    const targetItem = drawerItem;
    const targetUrl = drawerUrl.trim();
    const rowKey = getRowKey(targetItem);
    setDrawerItem(null);

    setRowStatus(rowKey, {
      syncing: true,
      label: "Extracting URL images...",
    });

    enqueueBackgroundTask(async () => {
      try {
        const created = await createHarvesterProposalFromUrl({
          entity_type: targetItem.entity_type,
          entity_id: targetItem.entity_id,
          parent_id: targetItem.parent_id,
          role: targetItem.role,
          sku: targetItem.sku,
          entity_title: targetItem.title,
          current_attachment_id: targetItem.current_attachment_id,
          current_image_url: targetItem.current_image_url,
          current_width: targetItem.current_width,
          current_height: targetItem.current_height,
          target_url: targetUrl,
          alt_text: targetItem.current_alt || targetItem.title,
        });
        updateRowProposalInPlace(rowKey, created);
        setRowStatus(rowKey, null);
        setToast({
          severity: "success",
          message: `Extracted high-resolution candidate(s) for "${targetItem.title}".`,
        });
        void refreshOverviewSilent();
      } catch (err) {
        const msg = err instanceof Error ? err.message : "URL extraction failed.";
        setRowStatus(rowKey, { syncing: false, label: "", error: msg });
        setToast({ severity: "error", message: msg });
      }
    });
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
            Automated seed &amp; supplier catalogue synchronisation, smart supplier selection &amp; GMC (&ge;500&times;500px) image matching
          </Typography>
        </Box>
        {activeTab === "images" && (
          <Stack direction="row" spacing={1.25} alignItems="center" flexWrap="wrap" sx={{ gap: 1 }}>
            {activeBackgroundCount > 0 && (
              <Chip
                color="info"
                icon={<CircularProgress size={14} color="inherit" />}
                label={`Syncing ${activeBackgroundCount} in background...`}
                sx={{ fontWeight: 600 }}
              />
            )}
            <Button
              variant="contained"
              color="secondary"
              disabled={Boolean(busyMessage) || selectedItems.length === 0}
              onClick={() => handleBatchAiOptimize(selectedItems)}
            >
              {selectedItems.length > 0
                ? `AI White BG + Zoom (${selectedItems.length})`
                : "AI White BG + Zoom"}
            </Button>
            <Button
              variant="outlined"
              color="secondary"
              disabled={Boolean(busyMessage)}
              onClick={() => setAiDialogOpen(true)}
            >
              AI Studio Settings
            </Button>
            <Button variant="contained" onClick={() => void handleAutoMatch()} disabled={Boolean(busyMessage)}>
              Auto-Match Suppliers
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
        )}
      </Stack>

      <Paper variant="outlined" sx={{ px: 2 }}>
        <Tabs
          value={activeTab}
          onChange={(_, v: "seeds" | "images") => setActiveTab(v)}
          textColor="primary"
          indicatorColor="primary"
        >
          <Tab value="seeds" label="Seed & Supplier Sync" />
          <Tab
            value="images"
            label={`GMC Image Replacements & AI Studio (${overview?.summary?.primary_active_under_min ?? "≥500px"})`}
          />
        </Tabs>
      </Paper>

      {activeTab === "seeds" ? (
        <SeedHarvesterPanel initialTypeFilter={initialParams.type} />
      ) : (
        <>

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
              licensed original, then drop 1 or multiple <code>iStock-*.jpg</code> files here to auto-match &amp; sync in
              the background!
            </Typography>
            <Button variant="outlined" size="small" component="label">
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
          <Grid size={{ xs: 12, sm: 6, md: 3.5 }}>
            <FormControl fullWidth size="small">
              <InputLabel>Image Scope</InputLabel>
              <Select
                label="Image Scope"
                value={scope}
                onChange={(e) => setScope(e.target.value as HarvesterScope)}
              >
                <MenuItem value="active_primary">In-Stock / Backorder Primary (&lt;500px GMC)</MenuItem>
                <MenuItem value="all_published_primary">All Published Primary Images (incl. &ge;500px)</MenuItem>
                <MenuItem value="all_published_images">All Published Primary + Gallery Images (incl. &ge;500px)</MenuItem>
                <MenuItem value="oos_primary">Out-of-Stock Primary (&lt;500px)</MenuItem>
                <MenuItem value="gallery">Gallery Images (&lt;500px)</MenuItem>
                <MenuItem value="all">All &lt;500&times;500px Usages</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 2.5 }}>
            <FormControl fullWidth size="small">
              <InputLabel>Source / Supplier</InputLabel>
              <Select
                label="Source / Supplier"
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
              >
                <MenuItem value="">All Sources</MenuItem>
                <MenuItem value="ausallium">Ausallium (SD-AL)</MenuItem>
                <MenuItem value="happy_valley_seeds">Happy Valley Seeds (SD-HV)</MenuItem>
                <MenuItem value="seedmart">Seedmart (SD-SM)</MenuItem>
                <MenuItem value="bootstrap_farmer">Bootstrap Farmer</MenuItem>
                <MenuItem value="greenstalk">GreenStalk</MenuItem>
                <MenuItem value="ladbrooke">Ladbrooke</MenuItem>
                <MenuItem value="quality_products">Quality Products (Burgon &amp; Ball / Sophie Conran)</MenuItem>
                <MenuItem value="istock">iStock Licensed Library</MenuItem>
                <MenuItem value="vertex_ai">Vertex AI Studio</MenuItem>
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
                <MenuItem value="unmatched">Unmatched / No Proposal</MenuItem>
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
              label="Search Post ID (e.g. 135024), Product, SKU, or iStock ID"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </Grid>
        </Grid>
        {selectedItems.length > 0 && (
          <Stack
            direction={{ xs: "column", sm: "row" }}
            justifyContent="space-between"
            alignItems={{ xs: "flex-start", sm: "center" }}
            spacing={1}
            sx={{ mt: 1.5, pt: 1.5, borderTop: "1px solid", borderColor: "divider" }}
          >
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
              <Chip
                size="small"
                color="secondary"
                label={`${selectedItems.length} image(s) selected`}
              />
              {selectedItems.length < selectableItems.length && selectableItems.length <= 200 && (
                <Button
                  size="small"
                  onClick={() => {
                    const next: Record<string, boolean> = {};
                    selectableItems.forEach((it) => {
                      next[getRowKey(it)] = true;
                    });
                    setSelectedRowKeys(next);
                  }}
                >
                  Select all {selectableItems.length} filtered rows
                </Button>
              )}
              <Button size="small" color="inherit" onClick={() => setSelectedRowKeys({})}>
                Clear selection
              </Button>
            </Stack>
            <Stack direction="row" spacing={1}>
              <Button
                size="small"
                variant="contained"
                color="secondary"
                onClick={() => handleBatchAiOptimize(selectedItems, false)}
              >
                Stage AI White BG + Zoom ({selectedItems.length})
              </Button>
              <Button
                size="small"
                variant="outlined"
                color="secondary"
                onClick={() => handleBatchAiOptimize(selectedItems, true)}
              >
                AI Optimise &amp; Apply Immediately ({selectedItems.length})
              </Button>
            </Stack>
          </Stack>
        )}
      </Paper>

      {/* Side-by-Side Comparison Table */}
      <TableContainer component={Paper} variant="outlined" sx={{ position: "relative" }}>
        {tableRefreshing && (
          <LinearProgress sx={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 2 }} />
        )}
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell padding="checkbox">
                <Checkbox
                  size="small"
                  indeterminate={
                    pagedCheckedCount > 0 && pagedCheckedCount < pagedSelectableKeys.length
                  }
                  checked={
                    pagedSelectableKeys.length > 0 &&
                    pagedCheckedCount === pagedSelectableKeys.length
                  }
                  onChange={(e) => {
                    setSelectedRowKeys((prev) => {
                      const next = { ...prev };
                      pagedSelectableKeys.forEach((rk) => {
                        if (e.target.checked) {
                          next[rk] = true;
                        } else {
                          delete next[rk];
                        }
                      });
                      return next;
                    });
                  }}
                />
              </TableCell>
              <TableCell sx={{ width: "36%" }}>Current WooCommerce Product &amp; Image</TableCell>
              <TableCell sx={{ width: "40%" }}>Proposed Studio / High-Res Candidate (&ge;500&times;500px)</TableCell>
              <TableCell align="right" sx={{ width: "24%" }}>
                Actions
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {initialLoading ? (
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
              pagedItems.map((item) => {
                const prop = item.proposal;
                const rowKey = getRowKey(item);
                const rowSync = rowSyncMap[rowKey];
                const isRowSyncing = Boolean(rowSync?.syncing);
                const isApplied = prop?.status === "applied";
                const wpEditPostId = item.parent_id > 0 ? item.parent_id : item.entity_id;

                return (
                  <TableRow
                    key={rowKey}
                    hover
                    sx={{
                      verticalAlign: "top",
                      bgcolor: isApplied ? "rgba(46, 125, 50, 0.04)" : undefined,
                      transition: "background-color 0.2s ease",
                    }}
                  >
                    <TableCell padding="checkbox">
                      {!isRowSyncing && (
                        <Checkbox
                          size="small"
                          checked={Boolean(selectedRowKeys[rowKey])}
                          onChange={(e) =>
                            setSelectedRowKeys((prev) => {
                              const next = { ...prev };
                              if (e.target.checked) {
                                next[rowKey] = true;
                              } else {
                                delete next[rowKey];
                              }
                              return next;
                            })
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
                            opacity: isApplied ? 0.65 : 1,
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
                              color={
                                isApplied
                                  ? "default"
                                  : item.under_min_dimensions
                                    ? "error"
                                    : "success"
                              }
                              variant={item.under_min_dimensions || isApplied ? "filled" : "outlined"}
                              label={
                                isApplied
                                  ? `Was ${item.current_width}×${item.current_height}px`
                                  : `${item.current_width}×${item.current_height}px`
                              }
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
                            Post #{wpEditPostId} &bull; Att #{item.current_attachment_id} &bull; {item.current_file}{" "}
                            <Link
                              href={`https://naturalyield.com.au/wp-admin/post.php?post=${wpEditPostId}&action=edit`}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              (WP Edit &#8599;)
                            </Link>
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

                    {/* Middle: Proposed Candidate or Live Background Sync Preview */}
                    <TableCell>
                      {isRowSyncing ? (
                        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ py: 0.5 }}>
                          {rowSync?.previewUrl ? (
                            <Box
                              component="img"
                              src={rowSync.previewUrl}
                              alt="Uploading preview"
                              sx={{
                                width: 84,
                                height: 84,
                                objectFit: "contain",
                                borderRadius: 1,
                                border: "2px solid",
                                borderColor: "info.main",
                                bgcolor: "common.white",
                                flexShrink: 0,
                              }}
                            />
                          ) : (
                            <Box
                              sx={{
                                width: 56,
                                height: 56,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                              }}
                            >
                              <CircularProgress size={22} />
                            </Box>
                          )}
                          <Box sx={{ minWidth: 0 }}>
                            <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" sx={{ gap: 0.5 }}>
                              <Chip
                                size="small"
                                color="info"
                                icon={<CircularProgress size={12} color="inherit" />}
                                label={rowSync?.label || "Syncing..."}
                              />
                              {rowSync?.dimensionsLabel && (
                                <Chip
                                  size="small"
                                  color="success"
                                  variant="outlined"
                                  label={rowSync.dimensionsLabel}
                                />
                              )}
                            </Stack>
                            <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.75 }}>
                              Running in the background — you can continue working on other rows.
                            </Typography>
                          </Box>
                        </Stack>
                      ) : prop ? (
                        <Stack spacing={1}>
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
                              <Stack
                                direction="row"
                                spacing={0.75}
                                alignItems="center"
                                flexWrap="wrap"
                                sx={{ gap: 0.5 }}
                              >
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
                          {rowSync?.error && (
                            <Alert
                              severity="error"
                              sx={{ py: 0, px: 1 }}
                              onClose={() => setRowStatus(rowKey, null)}
                            >
                              {rowSync.error}
                            </Alert>
                          )}
                        </Stack>
                      ) : (
                        <Stack spacing={1}>
                          <Typography variant="body2" color="text.secondary" sx={{ py: 1.5 }}>
                            {item.istock_asset_id
                              ? `Licensed iStock #${item.istock_asset_id} — open link on left & drop downloaded file, or upload directly.`
                              : "No candidate matched yet — click Auto-Match, Search/URL, or Upload."}
                          </Typography>
                          {rowSync?.error && (
                            <Alert
                              severity="error"
                              sx={{ py: 0, px: 1 }}
                              onClose={() => setRowStatus(rowKey, null)}
                            >
                              {rowSync.error}
                            </Alert>
                          )}
                        </Stack>
                      )}
                    </TableCell>

                    {/* Right: Actions */}
                    <TableCell align="right">
                      <Stack spacing={0.75} alignItems="flex-end">
                        {prop && (prop.status === "draft" || prop.status === "approved") && (
                          <Stack direction="row" spacing={0.75} flexWrap="wrap" justifyContent="flex-end">
                            <Button
                              size="small"
                              variant="contained"
                              color="success"
                              disabled={isRowSyncing || Boolean(busyMessage)}
                              onClick={() => handleApplySingle(item, prop)}
                            >
                              Approve &amp; Apply
                            </Button>
                            <Button
                              size="small"
                              color="warning"
                              variant="outlined"
                              disabled={isRowSyncing || Boolean(busyMessage)}
                              onClick={() => handleRevertDraftToOriginal(item, prop.proposal_id)}
                            >
                              Revert to Original
                            </Button>
                          </Stack>
                        )}
                        {prop && prop.status === "applied" && prop.previous_attachment_id && (
                          <Button
                            size="small"
                            color="warning"
                            variant="outlined"
                            disabled={isRowSyncing || Boolean(busyMessage)}
                            onClick={() => handleRollbackSingle(item, prop.proposal_id)}
                          >
                            Revert to Original
                          </Button>
                        )}
                        <Tooltip title="Strict non-creative background removal: keeps every item in the original photo intact, makes the background pure #FFFFFF white, and zooms in">
                          <span>
                            <Button
                              size="small"
                              variant="outlined"
                              color="secondary"
                              disabled={isRowSyncing || Boolean(busyMessage)}
                              onClick={() => handleAiOptimizeSingle(item)}
                            >
                              AI White BG + Zoom
                            </Button>
                          </span>
                        </Tooltip>
                        <Stack direction="row" spacing={0.75} flexWrap="wrap" justifyContent="flex-end" sx={{ gap: 0.5 }}>
                          <Button
                            size="small"
                            variant="outlined"
                            color="warning"
                            href={buildIstockSearchUrl(item.base_title || item.title)}
                            target="_blank"
                            rel="noopener noreferrer"
                            disabled={isRowSyncing || Boolean(busyMessage)}
                          >
                            Find on iStock &#8599;
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            disabled={isRowSyncing || Boolean(busyMessage)}
                            onClick={() => openSearchDrawer(item)}
                          >
                            Search / URL
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            component="label"
                            disabled={isRowSyncing || Boolean(busyMessage)}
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
        {items.length > 0 && (
          <TablePagination
            component="div"
            count={items.length}
            page={page}
            onPageChange={(_, nextPage) => setPage(nextPage)}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={(e) => {
              setRowsPerPage(parseInt(e.target.value, 10) || 50);
              setPage(0);
            }}
            rowsPerPageOptions={[25, 50, 100, 250]}
          />
        )}
      </TableContainer>

      {/* Vertex AI Studio Configuration Dialog */}
      <Dialog open={aiDialogOpen} onClose={() => setAiDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Vertex AI Product Image Studio Settings</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2.5} sx={{ mt: 0.5 }}>
            <Typography variant="body2" color="text.secondary">
              Uses Google Cloud Vertex AI (<code>gemini-2.5-flash-image</code>) plus deterministic
              subject bounding-box framing to remove marble/textured backgrounds, isolate the
              product on pure solid white (<code>#FFFFFF</code>), and maximise subject zoom while
              guaranteeing &ge;500&times;500px Google Merchant Centre compliance.
            </Typography>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <FormControl fullWidth size="small">
                  <InputLabel>Output Square Resolution</InputLabel>
                  <Select
                    label="Output Square Resolution"
                    value={aiTargetSize}
                    onChange={(e) => setAiTargetSize(Number(e.target.value) || 1000)}
                  >
                    <MenuItem value={800}>800 &times; 800 px</MenuItem>
                    <MenuItem value={1000}>1000 &times; 1000 px (Recommended)</MenuItem>
                    <MenuItem value={1200}>1200 &times; 1200 px</MenuItem>
                    <MenuItem value={1500}>1500 &times; 1500 px</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="Subject Zoom / Frame Fill (%)"
                  inputProps={{ min: 70, max: 95, step: 2 }}
                  value={aiFillPercent}
                  onChange={(e) =>
                    setAiFillPercent(Math.min(95, Math.max(70, Number(e.target.value) || 88)))
                  }
                  helperText="Default 88% leaves a clean 6% white border"
                />
              </Grid>
            </Grid>
            <FormControlLabel
              control={
                <Switch
                  checked={aiPreferCandidate}
                  onChange={(e) => setAiPreferCandidate(e.target.checked)}
                />
              }
              label="Prefer staged supplier candidate image when present (otherwise use current WooCommerce image)"
            />
            <FormControlLabel
              control={
                <Switch
                  checked={aiAutoApply}
                  onChange={(e) => setAiAutoApply(e.target.checked)}
                />
              }
              label={
                <Box>
                  <Typography variant="body2" fontWeight={600}>
                    Auto-apply optimised images immediately to WordPress
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    When off (recommended), Vertex AI stages a side-by-side preview proposal so you can review before clicking Approve &amp; Apply. Rollback is always preserved either way.
                  </Typography>
                </Box>
              }
            />
            <TextField
              fullWidth
              multiline
              minRows={2}
              size="small"
              label="Optional Additional Prompt Instruction"
              placeholder="e.g. Keep seed packet text untouched, remove paring knife and cloth props"
              value={aiCustomPrompt}
              onChange={(e) => setAiCustomPrompt(e.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ justifyContent: "space-between", px: 3 }}>
          <Typography variant="caption" color="text.secondary">
            {selectedItems.length > 0
              ? `${selectedItems.length} row(s) currently selected`
              : "Select rows in the table to run a batch"}
          </Typography>
          <Stack direction="row" spacing={1}>
            <Button onClick={() => setAiDialogOpen(false)}>Close</Button>
            {selectedItems.length > 0 && (
              <Button
                variant="contained"
                color="secondary"
                onClick={() => handleBatchAiOptimize(selectedItems)}
              >
                {aiAutoApply
                  ? `Optimise & Apply (${selectedItems.length})`
                  : `Stage AI Previews (${selectedItems.length})`}
              </Button>
            )}
          </Stack>
        </DialogActions>
      </Dialog>

      {/* Non-layout-shifting Background Sync Toast */}
        </>
      )}

      {/* Non-layout-shifting Background Sync Toast */}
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

            {/* Option 0: Licensed iStock Search & Upload */}
            <Box>
              <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                Option 1: Find Alternative on iStock &amp; Upload
              </Typography>
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                Open iStock photography search with your licensed account, download the high-res image, then upload it directly here:
              </Typography>
              <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="iStock Search Phrase"
                  value={drawerIstockPhrase}
                  onChange={(e) => setDrawerIstockPhrase(e.target.value)}
                />
                <Button
                  variant="outlined"
                  color="warning"
                  href={`https://www.istockphoto.com/search/2/image?mediatype=photography&phrase=${encodeURIComponent(
                    drawerIstockPhrase.trim() || drawerItem.base_title || drawerItem.title
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  sx={{ whiteSpace: "nowrap" }}
                >
                  Open iStock &#8599;
                </Button>
              </Stack>
              <Button variant="contained" size="small" component="label">
                Upload Downloaded iStock Image...
                <input
                  type="file"
                  hidden
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e: ChangeEvent<HTMLInputElement>) => {
                    const f = e.target.files?.[0];
                    if (f && drawerItem) {
                      const target = drawerItem;
                      setDrawerItem(null);
                      void handleSingleFileUpload(target, f);
                      e.target.value = "";
                    }
                  }}
                />
              </Button>
            </Box>

            <Divider />

            {/* Option A: Paste Product Page or Direct Image URL */}
            <Box>
              <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                Option 2: Paste Any Supplier Product or Image URL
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
                  disabled={!drawerUrl.trim()}
                  onClick={() => handleExtractFromUrl()}
                >
                  Extract
                </Button>
              </Stack>
            </Box>

            <Divider />

            {/* Option B: Search Synced Supplier Catalogues */}
            <Box>
              <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                Option 3: Search Supplier Catalogue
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
                              onClick={() => handlePickSourceProductImage(sp, im)}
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
