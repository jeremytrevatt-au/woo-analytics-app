import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SeoPage from "./SeoPage";

vi.mock("../api/seoApi", () => ({
  getSeoOverview: vi.fn().mockResolvedValue({
    status: "ready",
    snapshot_date: "2026-12-30",
    synced_at: "2026-12-30T23:00:00Z",
    analysis_date: "2026-06-13T06:31:36Z",
    total_entities: 552,
    summary: {
      low_ctr_quick_wins: 14,
      indexing_issues: 22,
      striking_distance: 19,
      applied_entities: 10,
      pending_entities: 0,
      avg_seo_score: 82.4,
      avg_score_gain: 21.5,
    },
    by_entity_type: [],
    coverage_breakdown: [],
  }),
  getSeoBacklog: vi.fn().mockResolvedValue({
    status: "ready",
    snapshot_date: "2026-12-30",
    total: 1,
    items: [
      {
        entity_type: "product",
        entity_id: 123,
        url: "/shop/greenstalk-vertical-planter/",
        post_title: "GreenStalk Vertical Planter",
        seo_score: 86,
        focus_keyword: "greenstalk vertical planter",
        rm_title: "",
        rm_description: "",
        canonical: "",
        robots: "",
        content_len: 1200,
        stock_status: "instock",
        has_thumbnail: true,
        thumbnail_has_alt: true,
        internal_link_count: 3,
        external_link_count: 0,
        incoming_link_count: 4,
        gsc_impr_90d: 1515,
        gsc_clicks_90d: 147,
        gsc_ctr_90d: 0.097,
        gsc_avg_pos_90d: 15.8,
        index_verdict: "PASS",
        coverage_state: "Submitted and indexed",
        last_crawl_time: "2026-12-20T00:00:00Z",
        revenue_90d: 12000,
        orders_90d: 35,
        priority_score: 84.5,
        recommended_tier: "tier_1_ai_draft",
        issue_codes: ["missing_rm_title", "striking_distance"],
        priority_reasons: ["Missing custom Rank Math SEO title"],
        latest_proposal_id: "prop-1",
        latest_proposal_status: "applied",
        latest_applied_at: "2026-12-31T02:19:44Z",
        latest_before_seo_score: 65,
        latest_after_seo_score: 86,
      },
    ],
  }),
  listSeoProposals: vi.fn().mockResolvedValue({ total: 0, items: [] }),
  triggerSeoSync: vi.fn(),
  generateSeoProposal: vi.fn(),
  updateSeoProposal: vi.fn(),
  applySeoProposal: vi.fn(),
  rollbackSeoProposal: vi.fn(),
}));

describe("SeoPage", () => {
  it("renders summary cards, stale warning, tabs, and prioritised backlog row", async () => {
    render(<SeoPage />);
    await waitFor(() => {
      expect(screen.getByText("GreenStalk Vertical Planter")).toBeInTheDocument();
    });
    expect(screen.getByText("552")).toBeInTheDocument();
    expect(screen.getByText("22")).toBeInTheDocument();
    expect(screen.getByText(/Rank Math site-wide SEO Analysis was last run on 2026-06-13/)).toBeInTheDocument();
    expect(screen.getByText("84.5")).toBeInTheDocument();
    expect(screen.getByText("applied")).toBeInTheDocument();
    expect(screen.getByText(/10 applied/i)).toBeInTheDocument();
    expect(screen.getByText(/Avg RM Score: 82.4 \(\+21.5 avg gain\)/i)).toBeInTheDocument();
    expect(screen.getByText("65 → 86 (+21)")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Backlog/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Proposals/i })).toBeInTheDocument();
  });
});
