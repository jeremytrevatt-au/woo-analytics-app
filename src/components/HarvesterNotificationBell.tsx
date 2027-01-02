import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import {
  Badge,
  Box,
  Chip,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  Popover,
  Tooltip,
  Typography,
} from "@mui/material";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getHarvesterNotifications,
  HarvesterNotificationSummary,
} from "../api/harvesterApi";

const EMPTY_NOTIFICATIONS: HarvesterNotificationSummary = {
  total_pending: 0,
  seed_pending: 0,
  seed_by_type: {
    new_product: 0,
    sku_mapping: 0,
    price_update: 0,
    new_variation: 0,
  },
  image_pending: 0,
  last_sync_at: null,
  last_availability_updated: 0,
};

export default function HarvesterNotificationBell() {
  const navigate = useNavigate();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [summary, setSummary] = useState<HarvesterNotificationSummary>(EMPTY_NOTIFICATIONS);
  const [error, setError] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setSummary(await getHarvesterNotifications());
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60_000);
    const handleRefresh = () => void refresh();
    window.addEventListener("nya-harvester-notifications-changed", handleRefresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("nya-harvester-notifications-changed", handleRefresh);
    };
  }, [refresh]);

  const go = (url: string) => {
    setAnchor(null);
    navigate(url);
  };

  const seedRows = [
    {
      key: "new_product",
      label: "New Seed Product Proposals",
      count: summary.seed_by_type?.new_product || 0,
      url: "/product-harvester?tab=seeds&type=new_product",
    },
    {
      key: "sku_mapping",
      label: "Supplier SKU Mapping Proposals",
      count: summary.seed_by_type?.sku_mapping || 0,
      url: "/product-harvester?tab=seeds&type=sku_mapping",
    },
    {
      key: "price_update",
      label: "Retail & Cost Price Updates",
      count: summary.seed_by_type?.price_update || 0,
      url: "/product-harvester?tab=seeds&type=price_update",
    },
    {
      key: "new_variation",
      label: "Missing Pack Size Variations",
      count: summary.seed_by_type?.new_variation || 0,
      url: "/product-harvester?tab=seeds&type=new_variation",
    },
  ];

  return (
    <>
      <Tooltip
        title={
          error
            ? "Product Harvester notifications unavailable"
            : `Product Harvester proposals (${summary.total_pending} pending)`
        }
      >
        <IconButton
          color="inherit"
          aria-label={`${summary.total_pending} pending product harvester proposals`}
          onClick={(event) => setAnchor(event.currentTarget)}
        >
          <Badge badgeContent={summary.total_pending} color="warning" max={999}>
            <Inventory2OutlinedIcon />
          </Badge>
        </IconButton>
      </Tooltip>
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Box sx={{ width: 340 }}>
          <Typography variant="subtitle2" fontWeight={700} sx={{ px: 2, py: 1.5 }}>
            Product Harvester Proposals
          </Typography>
          <Divider />
          <List dense>
            {seedRows.map((row) => (
              <ListItemButton key={row.key} onClick={() => go(row.url)}>
                <ListItemText primary={row.label} />
                <Chip
                  size="small"
                  color={row.count > 0 ? "warning" : "default"}
                  label={row.count}
                />
              </ListItemButton>
            ))}
            <Divider sx={{ my: 0.5 }} />
            <ListItemButton onClick={() => go("/product-harvester?tab=images")}>
              <ListItemText primary="GMC High-Res Image Proposals" />
              <Chip
                size="small"
                color={summary.image_pending > 0 ? "primary" : "default"}
                label={summary.image_pending}
              />
            </ListItemButton>
          </List>
          {summary.last_sync_at && (
            <Box sx={{ px: 2, py: 1, bgcolor: "action.hover" }}>
              <Typography variant="caption" color="text.secondary" display="block">
                Last sync: {summary.last_sync_at.slice(0, 16).replace("T", " ")} UTC &bull;{" "}
                {summary.last_availability_updated} stock/backorder updates
              </Typography>
            </Box>
          )}
        </Box>
      </Popover>
    </>
  );
}
