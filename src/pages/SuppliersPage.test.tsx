import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { suppliersApi } from "../api/suppliersApi";
import SuppliersPage from "./SuppliersPage";

vi.mock("../api/suppliersApi", () => ({
  suppliersApi: {
    getAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

describe("SuppliersPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(suppliersApi.getAll).mockResolvedValue([
      {
        id: 1,
        name: "Bootstrap Farmer",
        contact_name: "Sales",
        email: "sales@bootstrapfarmer.com",
        default_currency: "USD",
        default_lead_time_days: 21,
        default_sku_prefix: "BSF",
      },
      {
        id: 3,
        name: "Ausallium",
        contact_name: "Orders",
        email: "orders@ausallium.com",
        default_currency: "AUD",
        default_lead_time_days: 5,
        default_sku_prefix: "SD-AL",
      },
    ]);
  });

  it("displays Default SKU Prefix chips and edits prefix via modal", async () => {
    vi.mocked(suppliersApi.update).mockResolvedValue({
      id: 1,
      name: "Bootstrap Farmer",
      contact_name: "Sales",
      email: "sales@bootstrapfarmer.com",
      default_currency: "USD",
      default_lead_time_days: 21,
      default_sku_prefix: "BSF",
    });

    render(<SuppliersPage />);

    await waitFor(() => {
      expect(screen.getByText("Bootstrap Farmer")).toBeInTheDocument();
      expect(screen.getByText("BSF")).toBeInTheDocument();
      expect(screen.getByText("SD-AL")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Edit Bootstrap Farmer" }));
    const prefixInput = await screen.findByLabelText(/Default SKU Prefix/i);
    expect(prefixInput).toHaveValue("BSF");

    fireEvent.change(prefixInput, { target: { value: "bsf-au" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(suppliersApi.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ default_sku_prefix: "BSF-AU" })
      );
    });
  });
});
