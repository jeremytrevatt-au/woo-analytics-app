import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ProductHarvesterPage from "./ProductHarvesterPage";

vi.mock("../api/harvesterApi", () => ({
  getHarvesterOverview: vi.fn().mockResolvedValue({
    summary: {
      total_published_entities: 741,
      primary_active_under_min: 75,
      primary_oos_under_min: 7,
      gallery_only_under_min: 111,
      istock_under_min: 23,
    },
    active_feeds: [{ feed_id: 1, title: "Bootstrap Farmer Microgreen Trays", url: "", status_id: 1, updated: "", products: 155 }],
    sources: [
      {
        source_key: "bootstrap_farmer",
        label: "Bootstrap Farmer",
        base_url: "https://www.bootstrapfarmer.com",
        adapter: "shopify_json",
        currency: "USD",
        supports_catalog_sync: true,
        product_count: 180,
        last_harvested_at: "2026-12-31T23:00:00Z",
      },
    ],
    proposal_counts: { draft: 1, applied: 2 },
  }),
  getHarvesterBacklog: vi.fn().mockResolvedValue({
    summary: {},
    active_feeds: [],
    total: 1,
    items: [
      {
        entity_type: "product",
        entity_id: 122836,
        parent_id: 0,
        title: "Bootstrap Farmer 1010 Microgreen Kit | Green",
        base_title: "Bootstrap Farmer 1010 Microgreen Kit | Green",
        variation_attributes: {},
        sku: "BSF-BDL-1010-SH-GR-01",
        stock_status: "instock",
        permalink: "https://naturalyield.com.au/shop/kits/bsf-1010-green/",
        brands: ["Bootstrap Farmer"],
        categories: ["Microgreen Kits"],
        supplier_id: null,
        supplier_name: null,
        supplier_sku: null,
        inferred_source_key: "bootstrap_farmer",
        role: "primary",
        under_min_dimensions: true,
        current_attachment_id: 122817,
        current_file: "2024/10/1010-Pack-with-Lid-Green.webp",
        current_image_url: "https://naturalyield.com.au/wp-content/uploads/2024/10/1010-Pack-with-Lid-Green.webp",
        current_width: 400,
        current_height: 400,
        current_alt: "Bootstrap Farmer 1010 Green Kit",
        istock_asset_id: null,
        istock_url: null,
        proposal: {
          proposal_id: "prop-bsf-1",
          created_date: "2026-12-31",
          created_at: "2026-12-31T23:00:00Z",
          updated_at: "2026-12-31T23:00:00Z",
          proposal_type: "primary_image",
          entity_type: "product",
          entity_id: 122836,
          parent_id: 0,
          role: "primary",
          sku: "BSF-BDL-1010-SH-GR-01",
          entity_title: "Bootstrap Farmer 1010 Microgreen Kit | Green",
          current_attachment_id: 122817,
          current_image_url: "",
          current_width: 400,
          current_height: 400,
          source_key: "bootstrap_farmer",
          external_product_id: "999",
          source_product_title: "1010 Microgreen Kit with Dome - Green",
          source_product_url: "https://www.bootstrapfarmer.com/products/1010-kit",
          match_confidence: 0.91,
          match_rationale: "Matched specs: 1010, dome; Matched colour/style: green",
          selected_image_url: "https://cdn.shopify.com/1010-green-hd.jpg",
          selected_width: 1600,
          selected_height: 1600,
          selected_alt_text: "Bootstrap Farmer 1010 Green Kit",
          candidate_images: [
            { url: "https://cdn.shopify.com/1010-green-hd.jpg", width: 1600, height: 1600, label: "1600×1600" },
          ],
          status: "draft",
        },
      },
    ],
  }),
  syncHarvesterSource: vi.fn(),
  autoMatchHarvesterProposals: vi.fn(),
  applyHarvesterProposal: vi.fn(),
  bulkApplyHarvesterProposals: vi.fn(),
  updateHarvesterProposal: vi.fn(),
  rollbackHarvesterProposal: vi.fn(),
  uploadAndApplyHarvesterImage: vi.fn(),
  refreshHarvesterFeeds: vi.fn(),
  searchHarvesterSources: vi.fn(),
  createHarvesterProposalFromUrl: vi.fn(),
  createHarvesterProposalFromSourceProduct: vi.fn(),
}));

describe("ProductHarvesterPage", () => {
  it("renders summary KPIs, supplier connectors, and matched candidate proposal", async () => {
    render(<ProductHarvesterPage />);

    await waitFor(() => {
      expect(screen.getByText("Product Harvester")).toBeInTheDocument();
      expect(screen.getByText("Bootstrap Farmer 1010 Microgreen Kit | Green")).toBeInTheDocument();
      expect(screen.getByText(/1600×1600px/)).toBeInTheDocument();
      expect(screen.getByText(/91% match/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Approve & Apply/i })).toBeInTheDocument();
    });
  });
});
