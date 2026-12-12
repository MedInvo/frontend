import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";

import "@testing-library/jest-dom/vitest";
import App from "./App.jsx";

describe("Pharma frontend", () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders the inventory and order forms", async () => {
    globalThis.fetch.mockImplementation(async (url) => ({
      ok: true,
      status: 200,
      json: async () => (url === "/api/products" ? [] : []),
    }));

    render(<App />);

    expect(
      screen.getByRole("heading", { name: "Inventory & orders" }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: "Add inventory" }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: "Create order" }),
    ).toBeInTheDocument();

    await screen.findByText("No products yet. Add your first item above.");
  });

  it("displays products returned by the API", async () => {
    globalThis.fetch.mockImplementation(async (url) => ({
      ok: true,
      status: 200,
      json: async () =>
        url === "/api/products"
          ? [
              {
                id: 1,
                name: "Paracetamol",
                category: "Medicine",
                quantity: 100,
                price: 25,
              },
            ]
          : [],
    }));

    render(<App />);

    expect(await screen.findByText("Paracetamol")).toBeInTheDocument();

    expect(screen.getByText("Medicine")).toBeInTheDocument();
    expect(screen.getByText("₹25.00")).toBeInTheDocument();
  });

  it("filters recent orders by customer name or product name", async () => {
    globalThis.fetch.mockImplementation(async (url) => ({
      ok: true,
      status: 200,
      json: async () =>
        url === "/api/products"
          ? [
              { id: 1, name: "Paracetamol", category: "Medicine", quantity: 100, price: 25 },
              { id: 2, name: "Ibuprofen", category: "Medicine", quantity: 40, price: 60 },
            ]
          : [
              { id: 1, product_id: 1, quantity: 2, customer_name: "Aisha Khan", total_price: 50 },
              { id: 2, product_id: 2, quantity: 1, customer_name: "Rahul Verma", total_price: 60 },
            ],
    }));

    render(<App />);

    expect(await screen.findByText("Aisha Khan")).toBeInTheDocument();
    expect(screen.getByText("Rahul Verma")).toBeInTheDocument();

    const searchOrders = screen.getByLabelText("Search orders");

    // Filter by customer name (case-insensitive).
    fireEvent.change(searchOrders, { target: { value: "aisha" } });
    await waitFor(() =>
      expect(screen.queryByText("Rahul Verma")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Aisha Khan")).toBeInTheDocument();

    // Filter by product name.
    fireEvent.change(searchOrders, { target: { value: "ibuprofen" } });
    await waitFor(() =>
      expect(screen.queryByText("Aisha Khan")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Rahul Verma")).toBeInTheDocument();

    // No match shows the empty-search message.
    fireEvent.change(searchOrders, { target: { value: "nobody" } });
    expect(
      await screen.findByText("No orders match your search."),
    ).toBeInTheDocument();
  });

  it("edits a product via PUT from the row action", async () => {
    globalThis.fetch.mockImplementation(async (url, options = {}) => {
      if (options.method === "PUT" || options.method === "POST") {
        return { ok: true, status: 200, json: async () => ({ id: 1 }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () =>
          url === "/api/products"
            ? [{ id: 1, name: "Paracetamol", category: "Medicine", quantity: 100, price: 25 }]
            : [],
      };
    });

    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit Paracetamol" }));

    const editForm = screen
      .getByRole("heading", { name: "Edit inventory" })
      .closest("form");
    const form = within(editForm);
    expect(form.getByLabelText("Name")).toHaveValue("Paracetamol");

    fireEvent.change(form.getByLabelText("Quantity"), { target: { value: "90" } });
    fireEvent.click(form.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(globalThis.fetch).toHaveBeenCalledWith(
        "/api/products/1",
        expect.objectContaining({
          method: "PUT",
          body: JSON.stringify({ name: "Paracetamol", category: "Medicine", quantity: 90, price: 25 }),
        }),
      ),
    );
    expect(await screen.findByText("Product updated successfully.")).toBeInTheDocument();
  });

  it("filters low stock and disables out-of-stock order options", async () => {
    globalThis.fetch.mockImplementation(async (url) => ({
      ok: true,
      status: 200,
      json: async () =>
        url === "/api/products"
          ? [
              { id: 1, name: "Paracetamol", category: "Medicine", quantity: 100, price: 25 },
              { id: 2, name: "Bandage", category: "Supplies", quantity: 5, price: 10 },
              { id: 3, name: "Antiseptic", category: "Supplies", quantity: 0, price: 40 },
            ]
          : [],
    }));

    render(<App />);
    expect(await screen.findByText("Paracetamol")).toBeInTheDocument();

    expect(
      screen.getByRole("option", { name: "Antiseptic (out of stock)" }),
    ).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /low stock/i }));
    await waitFor(() =>
      expect(screen.queryByText("Paracetamol")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Bandage")).toBeInTheDocument();
  });

  it("deletes an order after confirmation", async () => {
    window.confirm = vi.fn(() => true);
    globalThis.fetch.mockImplementation(async (url, options = {}) => {
      if (options.method === "DELETE") {
        return { ok: true, status: 204, json: async () => null };
      }
      return {
        ok: true,
        status: 200,
        json: async () =>
          url === "/api/products"
            ? [{ id: 1, name: "Paracetamol", category: "Medicine", quantity: 100, price: 25 }]
            : [{ id: 1, product_id: 1, quantity: 2, customer_name: "Aisha Khan", total_price: 50 }],
      };
    });

    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Delete order 1" }));

    await waitFor(() =>
      expect(globalThis.fetch).toHaveBeenCalledWith("/api/orders/1", { method: "DELETE" }),
    );
    expect(
      await screen.findByText("Order deleted. Stock has been restored."),
    ).toBeInTheDocument();
  });

  it("shows each stat card its info tooltip, with the exact inventory total", async () => {
    globalThis.fetch.mockImplementation(async (url) => ({
      ok: true,
      status: 200,
      json: async () =>
        url === "/api/products"
          ? [{ id: 1, name: "Paracetamol", category: "Medicine", quantity: 100, price: 25 }]
          : [{ id: 1, product_id: 1, quantity: 2, customer_name: "Aisha Khan", total_price: 50 }],
    }));

    render(<App />);

    const inventoryCard = (
      await screen.findByText("Inventory value")
    ).closest(".stat-card");
    // Card shows the compact ₹2.5K, tooltip carries the actual total.
    expect(inventoryCard.dataset.tooltip).toBe("Actual total: ₹2,500.00");

    const productsCard = screen.getByText("Products").closest(".stat-card");
    expect(productsCard.dataset.tooltip).toContain("1 product");

    const ordersCard = screen.getByText("Orders placed").closest(".stat-card");
    expect(ordersCard.dataset.tooltip).toContain("Revenue: ₹50.00");
  });

  it("displays an error when the API request fails", async () => {
    globalThis.fetch.mockRejectedValue(new Error("API unavailable"));

    render(<App />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "API unavailable",
    );
  });

  it("submits a new product with numeric quantity and price", async () => {
    globalThis.fetch.mockImplementation(async (url, options = {}) => {
      if (options.method === "POST") {
        return {
          ok: true,
          status: 201,
          json: async () => ({ id: 1 }),
        };
      }

      return {
        ok: true,
        status: 200,
        json: async () => [],
      };
    });

    render(<App />);

    await screen.findByText("No products yet. Add your first item above.");

    // Select the Add inventory form only.
    const inventoryForm = screen
      .getByRole("heading", { name: "Add inventory" })
      .closest("form");

    expect(inventoryForm).not.toBeNull();

    const inventory = within(inventoryForm);

    fireEvent.change(inventory.getByLabelText("Name"), {
      target: { value: "Paracetamol" },
    });

    fireEvent.change(inventory.getByLabelText("Category"), {
      target: { value: "Medicine" },
    });

    // This no longer conflicts with Create order's Quantity field.
    fireEvent.change(inventory.getByLabelText("Quantity"), {
      target: { value: "100" },
    });

    fireEvent.change(inventory.getByLabelText("Price (₹)"), {
      target: { value: "25.50" },
    });

    fireEvent.click(inventory.getByRole("button", { name: "Add product" }));

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        "/api/products",
        expect.objectContaining({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: "Paracetamol",
            category: "Medicine",
            quantity: 100,
            price: 25.5,
          }),
        }),
      );
    });

    expect(
      await screen.findByText("Product added to inventory."),
    ).toBeInTheDocument();
  });
});
