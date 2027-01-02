import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as harvesterApi from "../api/harvesterApi";
import ProductHarvesterPage from "./ProductHarvesterPage";

vi.mock("../api/harvesterApi", () => ({
  getHarvesterOverview: vi.fn(),
  getHarvesterBacklog: vi.fn(),
  buildIstockSearchUrl: vi.fn((t: string) => `https://www.istockphoto.com/search/2/image?mediatype=photography&phrase=${encodeURIComponent(t || "microgreens")}`),
  syncHarvesterSource: vi.fn(),
  autoMatchHarvesterProposals: vi.fn(),
  applyHarvesterProposal: vi.fn(),
  bulkApplyHarvesterProposals: vi.fn(),
  updateHarvesterProposal: vi.fn(),
  rollbackHarvesterProposal: vi.fn(),
  uploadAndApplyHarvesterImage: vi.fn(),
  aiOptimizeHarvesterImage: vi.fn(),
  aiOptimizeHarvesterImagesBatch: vi.fn(),
  refreshHarvesterFeeds: vi.fn(),
  searchHarvesterSources: vi.fn(),
  createHarvesterProposalFromUrl: vi.fn(),
  createHarvesterProposalFromSourceProduct: vi.fn(),
  getSeedHarvesterOverview: vi.fn(),
  listSeedHarvesterProposals: vi.fn(),
  runSeedHarvesterSync: vi.fn(),
  updateSeedHarvesterProposal: vi.fn(),
  applySeedHarvesterProposal: vi.fn(),
  bulkApplySeedHarvesterProposals: vi.fn(),
  updateSeedPricingConfig: vi.fn(),
  generateSeedProposalSeo: vi.fn(),
  optimizeSeedProposalImage: vi.fn(),
  revertSeedProposalImage: vi.fn(),
  uploadSeedProposalImage: vi.fn(),
  notifyHarvesterBellRefresh: vi.fn(),
}));

const MOCK_SEED_OVERVIEW: harvesterApi.SeedHarvesterOverview = {
  woo_summary: {
    seed_parent_products: 32,
    total_variations: 148,
    mapped_variations: 12,
    unmapped_variations: 136,
    physical_in_stock_variations: 44,
  },
  suppliers: [
    { id: 3, name: "Ausallium", default_sku_prefix: "SD-AL", default_currency: "AUD" },
    { id: 9, name: "Seedmart", default_sku_prefix: "SD-SM", default_currency: "AUD" },
  ],
  seed_sources: [
    {
      source_key: "ausallium",
      label: "Ausallium",
      base_url: "https://www.ausallium.com",
      adapter: "shopify_collections",
      currency: "AUD",
      default_sku_prefix: "SD-AL",
      supports_catalog_sync: true,
      product_count: 134,
      last_harvested_at: "2027-01-02T00:00:00Z",
    },
  ],
  proposal_counts: {
    pending_total: 2,
    pending_by_type: { new_product: 1, sku_mapping: 1, price_update: 0, new_variation: 0 },
    by_status: { draft: 2, approved: 0, applied: 0, rejected: 0 },
  },
  pricing_config: {
    standard_pack_grams: [50, 250, 500, 1000],
    repack_tier_multipliers: { "50": 0.13, "250": 0.31, "500": 0.56, "1000": 1.0 },
    min_pack_retail_aud: 6,
    round_repack_to_whole_dollar: true,
    price_change_threshold_aud: 1,
    ausallium_wholesale_discount_pct: 0,
  },
  recent_runs: [],
};

const MOCK_SEED_PROPOSALS: {
  total: number;
  counts: harvesterApi.SeedHarvesterOverview["proposal_counts"];
  items: harvesterApi.SeedProposalItem[];
} = {
  total: 1,
  counts: MOCK_SEED_OVERVIEW.proposal_counts,
  items: [
    {
      proposal_id: "seed-prop-1",
      target_key: "new_product:red-komatsuna",
      created_date: "2027-01-02",
      created_at: "2027-01-02T00:00:00Z",
      updated_at: "2027-01-02T00:00:00Z",
      proposal_type: "new_product",
      status: "draft",
      source_key: "ausallium",
      supplier_id: 3,
      supplier_name: "Ausallium",
      entity_id: 0,
      sku: "SD-AL-KOMARED",
      title: "Komatsuna Red Microgreen Seeds",
      source_product_title: "Komatsuna Red",
      source_product_url: "https://www.ausallium.com/products/komatsuna-red",
      image_url: "https://cdn.shopify.com/komatsuna.jpg",
      match_confidence: 1.0,
      summary_text: "New Microgreen Seeds product from Ausallium ($56.00/kg) with 2 pack sizes",
      payload: {
        proposal_type: "new_product",
        variations: [
          { sku: "SD-AL-KOMARED-500G", size_label: "500 Grams", retail_price: 32, supplier_price: 32 },
          { sku: "SD-AL-KOMARED-1KG", size_label: "1 Kg", retail_price: 56, supplier_price: 56 },
        ],
      },
      applied_result: {},
    },
  ],
};

const MOCK_OVERVIEW: harvesterApi.HarvesterOverview = {
  summary: {
    total_published_entities: 741,
    primary_active_under_min: 75,
    primary_oos_under_min: 7,
    gallery_only_under_min: 111,
    istock_under_min: 23,
  },
  active_feeds: [
    {
      feed_id: 1,
      title: "Bootstrap Farmer Microgreen Trays",
      url: "",
      status_id: 1,
      updated: "",
      products: 155,
    },
  ],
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
};

const MOCK_BACKLOG: harvesterApi.HarvesterBacklogResponse = {
  summary: {},
  active_feeds: [],
  total: 2,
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
          {
            url: "https://cdn.shopify.com/1010-green-hd.jpg",
            width: 1600,
            height: 1600,
            label: "1600×1600",
          },
        ],
        status: "draft",
      },
    },
    {
      entity_type: "product",
      entity_id: 99100,
      parent_id: 0,
      title: "Broccoli Microgreen Seeds | 250g",
      base_title: "Broccoli Microgreen Seeds",
      variation_attributes: {},
      sku: "SEED-BROC-250",
      stock_status: "instock",
      permalink: "https://naturalyield.com.au/shop/seeds/broccoli/",
      brands: [],
      categories: ["Microgreen Seeds"],
      supplier_id: null,
      supplier_name: null,
      supplier_sku: null,
      inferred_source_key: "istock",
      role: "primary",
      under_min_dimensions: true,
      current_attachment_id: 55100,
      current_file: "2023/06/iStock-1309650150-300x200.jpg",
      current_image_url: "https://naturalyield.com.au/wp-content/uploads/2023/06/iStock-1309650150-300x200.jpg",
      current_width: 300,
      current_height: 200,
      current_alt: "Broccoli Microgreens",
      istock_asset_id: "1309650150",
      istock_url: "https://www.istockphoto.com/search/2/image?phrase=1309650150",
      proposal: null,
    },
  ],
};

describe("ProductHarvesterPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(harvesterApi.getHarvesterOverview).mockResolvedValue(MOCK_OVERVIEW);
    vi.mocked(harvesterApi.getHarvesterBacklog).mockResolvedValue(MOCK_BACKLOG);
    vi.mocked(harvesterApi.getSeedHarvesterOverview).mockResolvedValue(MOCK_SEED_OVERVIEW);
    vi.mocked(harvesterApi.listSeedHarvesterProposals).mockResolvedValue(MOCK_SEED_PROPOSALS);
  });

  it("renders Seed & Supplier Sync proposals by default and switches to GMC Image Replacements", async () => {
    render(<ProductHarvesterPage />);

    await waitFor(() => {
      expect(screen.getByText("Product Harvester")).toBeInTheDocument();
      expect(screen.getByText("Komatsuna Red Microgreen Seeds")).toBeInTheDocument();
      expect(screen.getByText("Preferred #1")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("tab", { name: /GMC Image Replacements/i }));

    await waitFor(() => {
      expect(screen.getByText("Bootstrap Farmer 1010 Microgreen Kit | Green")).toBeInTheDocument();
      expect(screen.getByText(/1600×1600px/)).toBeInTheDocument();
      expect(screen.getByText(/91% match/)).toBeInTheDocument();
    });
  });

  it("uploads an iStock image in the background without reloading or unmounting table rows", async () => {
    const OriginalImage = globalThis.Image;
    class MockImage {
      naturalWidth = 1200;
      naturalHeight = 800;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        setTimeout(() => this.onload?.(), 0);
      }
    }
    globalThis.Image = MockImage as unknown as typeof Image;

    let resolveUpload!: (val: harvesterApi.HarvesterProposal) => void;
    vi.mocked(harvesterApi.uploadAndApplyHarvesterImage).mockImplementation(
      () =>
        new Promise((res) => {
          resolveUpload = res;
        })
    );

    try {
      const { container } = render(<ProductHarvesterPage />);
      await screen.findByText("Product Harvester");
      fireEvent.click(screen.getByRole("tab", { name: /GMC Image Replacements/i }));

      const siblingTitle = await screen.findByText("Bootstrap Farmer 1010 Microgreen Kit | Green");
      expect(screen.getByText("Broccoli Microgreen Seeds | 250g")).toBeInTheDocument();
      expect(harvesterApi.getHarvesterBacklog).toHaveBeenCalledTimes(1);

      const fileInputs = container.querySelectorAll('input[type="file"]:not([multiple])');
      expect(fileInputs.length).toBe(2);

      const file = new File(["fake-jpeg-bytes"], "iStock-1309650150.jpg", { type: "image/jpeg" });
      fireEvent.change(fileInputs[1], { target: { files: [file] } });

      await waitFor(() => {
        expect(screen.getByText(/Syncing 1 in background/i)).toBeInTheDocument();
        expect(screen.getByText(/Syncing to WordPress/i)).toBeInTheDocument();
      });

      expect(screen.getByText("Bootstrap Farmer 1010 Microgreen Kit | Green")).toBe(siblingTitle);
      expect(screen.getByRole("button", { name: /Approve & Apply/i })).not.toBeDisabled();

      resolveUpload({
        proposal_id: "prop-istock-uploaded",
        created_date: "2026-12-31",
        created_at: "2026-12-31T23:05:00Z",
        updated_at: "2026-12-31T23:05:00Z",
        proposal_type: "primary_image",
        entity_type: "product",
        entity_id: 99100,
        parent_id: 0,
        role: "primary",
        sku: "SEED-BROC-250",
        entity_title: "Broccoli Microgreen Seeds | 250g",
        current_attachment_id: 55100,
        current_image_url: "https://naturalyield.com.au/wp-content/uploads/2023/06/iStock-1309650150-300x200.jpg",
        current_width: 300,
        current_height: 200,
        source_key: "istock",
        external_product_id: "",
        source_product_title: "iStock-1309650150.jpg",
        source_product_url: "",
        match_confidence: 1.0,
        match_rationale: "Uploaded file (iStock-1309650150.jpg)",
        selected_image_url: "https://naturalyield.com.au/wp-content/uploads/2026/12/iStock-1309650150.jpg",
        selected_width: 1200,
        selected_height: 800,
        selected_alt_text: "Broccoli Microgreens",
        candidate_images: [],
        status: "applied",
        previous_attachment_id: 55100,
        applied_attachment_id: 99999,
        applied_image_url: "https://naturalyield.com.au/wp-content/uploads/2026/12/iStock-1309650150.jpg",
        applied_width: 1200,
        applied_height: 800,
      });

      await waitFor(() => {
        expect(screen.getByText("APPLIED")).toBeInTheDocument();
        expect(screen.getByText("Was 300×200px")).toBeInTheDocument();
        expect(screen.getAllByRole("button", { name: /Revert to Original/i }).length).toBeGreaterThan(0);
      });

      expect(harvesterApi.getHarvesterBacklog).toHaveBeenCalledTimes(1);
      expect(screen.getByText("Bootstrap Farmer 1010 Microgreen Kit | Green")).toBe(siblingTitle);
    } finally {
      globalThis.Image = OriginalImage;
    }
  });

  it("optimises an image via Vertex AI Studio in the background without unmounting rows", async () => {
    vi.mocked(harvesterApi.aiOptimizeHarvesterImage).mockResolvedValue({
      proposal_id: "prop-vertex-1",
      created_date: "2027-01-02",
      created_at: "2027-01-02T04:00:00Z",
      updated_at: "2027-01-02T04:00:00Z",
      proposal_type: "primary_image",
      entity_type: "product",
      entity_id: 99100,
      parent_id: 0,
      role: "primary",
      sku: "SEED-BROC-250",
      entity_title: "Broccoli Microgreen Seeds | 250g",
      current_attachment_id: 55100,
      current_image_url: "https://naturalyield.com.au/wp-content/uploads/2023/06/iStock-1309650150-300x200.jpg",
      current_width: 300,
      current_height: 200,
      source_key: "vertex_ai",
      external_product_id: "",
      source_product_title: "Vertex AI Studio (White BG + Zoom)",
      source_product_url: "https://naturalyield.com.au/wp-content/uploads/2023/06/iStock-1309650150-300x200.jpg",
      match_confidence: 1.0,
      match_rationale: "Vertex AI gemini-2.5-flash-image • Pure #FFFFFF studio background • 88% subject zoom (1000×1000px)",
      selected_image_url: "https://naturalyield.com.au/wp-content/uploads/2027/01/seed-broc-250-studio-white.webp",
      selected_width: 1000,
      selected_height: 1000,
      selected_alt_text: "Broccoli Microgreens",
      candidate_images: [
        {
          url: "https://naturalyield.com.au/wp-content/uploads/2027/01/seed-broc-250-studio-white.webp",
          width: 1000,
          height: 1000,
          label: "Vertex AI 1000×1000",
          staged_attachment_id: 99555,
        },
      ],
      status: "draft",
    });

    render(<ProductHarvesterPage />);
    await screen.findByText("Product Harvester");
    fireEvent.click(screen.getByRole("tab", { name: /GMC Image Replacements/i }));

    await screen.findByText("Broccoli Microgreen Seeds | 250g");
    const aiButtons = screen.getAllByRole("button", { name: "AI White BG + Zoom" });
    // First button is the toolbar button (disabled when 0 selected), row buttons follow
    fireEvent.click(aiButtons[aiButtons.length - 1]);

    await waitFor(() => {
      expect(harvesterApi.aiOptimizeHarvesterImage).toHaveBeenCalledWith(
        expect.objectContaining({
          entity_id: 99100,
          target_size: 1000,
          auto_apply: false,
        })
      );
      expect(screen.getByText(/Vertex AI Studio \(White BG \+ Zoom\)/i)).toBeInTheDocument();
      expect(screen.getAllByText(/1000×1000px/).length).toBeGreaterThan(0);
    });
  });
});
