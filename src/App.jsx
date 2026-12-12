import { useEffect, useState } from "react";
import "./style.css";

const PRODUCT_API = "/api/products";
const ORDER_API = "/api/orders";

const emptyProduct = { name: "", category: "", quantity: "", price: "" };
const emptyOrder = { product_id: "", quantity: "", customer_name: "" };

const LOW_STOCK_THRESHOLD = 20;

async function request(url, options) {
  const response = await fetch(url, options);
  if (response.ok) return response.status === 204 ? null : response.json();

  const body = await response.json().catch(() => ({}));
  throw new Error(body.detail || "Request failed. Please try again.");
}

function stockBadge(product) {
  if (product.quantity === 0) {
    return <span className="badge badge-stock-out">Out of stock</span>;
  }
  if (product.quantity < LOW_STOCK_THRESHOLD) {
    return (
      <span className="badge badge-stock-low">
        {product.quantity} · Low stock
      </span>
    );
  }
  return (
    <span className="badge badge-stock-ok">{product.quantity} in stock</span>
  );
}

function App() {
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [productForm, setProductForm] = useState(emptyProduct);
  const [orderForm, setOrderForm] = useState(emptyOrder);
  const [searchQuery, setSearchQuery] = useState("");
  const [orderSearchQuery, setOrderSearchQuery] = useState("");
  const [editingProductId, setEditingProductId] = useState(null);
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [productSort, setProductSort] = useState({ key: null, dir: 1 });
  const [orderSort, setOrderSort] = useState({ key: null, dir: 1 });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [productData, orderData] = await Promise.all([
        request(PRODUCT_API),
        request(ORDER_API),
      ]);
      setProducts(productData);
      setOrders(orderData);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Success notices fade away on their own; errors stay until dismissed by
  // a successful load, so nothing important disappears unnoticed.
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const addProduct = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    const payload = {
      ...productForm,
      quantity: Number(productForm.quantity),
      price: Number(productForm.price),
    };
    try {
      if (editingProductId) {
        await request(`${PRODUCT_API}/${editingProductId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        setNotice("Product updated successfully.");
      } else {
        await request(PRODUCT_API, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        setNotice("Product added to inventory.");
      }
      setProductForm(emptyProduct);
      setEditingProductId(null);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const startEditProduct = (product) => {
    setEditingProductId(product.id);
    setProductForm({
      name: product.name,
      category: product.category,
      quantity: String(product.quantity),
      price: String(product.price),
    });
    setError("");
    setNotice("");
  };

  const cancelEditProduct = () => {
    setEditingProductId(null);
    setProductForm(emptyProduct);
  };

  const deleteProduct = async (product) => {
    if (!window.confirm(`Delete ${product.name} from inventory?`)) return;
    try {
      await request(`${PRODUCT_API}/${product.id}`, { method: "DELETE" });
      if (editingProductId === product.id) cancelEditProduct();
      setNotice("Product deleted.");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const deleteOrder = async (order) => {
    if (
      !window.confirm(
        `Delete order #${order.id}? The reserved stock will be restored.`,
      )
    )
      return;
    try {
      await request(`${ORDER_API}/${order.id}`, { method: "DELETE" });
      setNotice("Order deleted. Stock has been restored.");
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const createOrder = async (event) => {
    event.preventDefault();
    const selectedProduct = products.find(
      (product) => product.id === Number(orderForm.product_id),
    );
    if (
      selectedProduct &&
      Number(orderForm.quantity) > selectedProduct.quantity
    ) {
      setError(
        `Only ${selectedProduct.quantity} in stock for ${selectedProduct.name}.`,
      );
      return;
    }
    setSubmitting(true);
    try {
      await request(ORDER_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...orderForm,
          product_id: Number(orderForm.product_id),
          quantity: Number(orderForm.quantity),
        }),
      });
      setOrderForm(emptyOrder);
      setNotice("Order created successfully.");
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const updateProductForm = (event) =>
    setProductForm({ ...productForm, [event.target.name]: event.target.value });

  const updateOrderForm = (event) =>
    setOrderForm({ ...orderForm, [event.target.name]: event.target.value });

  const query = searchQuery.trim().toLowerCase();
  const filteredProducts = products.filter((product) => {
    const matchesSearch =
      !query ||
      product.name.toLowerCase().includes(query) ||
      product.category.toLowerCase().includes(query);
    const matchesStock =
      !lowStockOnly || product.quantity < LOW_STOCK_THRESHOLD;
    return matchesSearch && matchesStock;
  });

  const cycleSort = (current, key) =>
    current.key === key ? { key, dir: -current.dir } : { key, dir: 1 };

  const sortedProducts = [...filteredProducts].sort((a, b) => {
    if (!productSort.key) return 0;
    const result =
      productSort.key === "name"
        ? a.name.localeCompare(b.name)
        : a[productSort.key] - b[productSort.key];
    return result * productSort.dir;
  });

  const totalStockUnits = products.reduce(
    (sum, product) => sum + product.quantity,
    0,
  );
  const inventoryValue = products.reduce(
    (sum, product) => sum + product.quantity * product.price,
    0,
  );
  const orderRevenue = orders.reduce(
    (sum, order) => sum + order.total_price,
    0,
  );

  // Stat cards show compact values (₹32K, ₹1.2L, ₹1Cr) so large amounts
  // always fit; the exact figure stays available via the card tooltip.
  const inrCompact = (value) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(value);
  const inrExact = (value) =>
    `₹${value.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  const productNameFor = (productId) =>
    products.find((product) => product.id === productId)?.name ??
    `#${productId}`;

  const orderQuery = orderSearchQuery.trim().toLowerCase();
  const filteredOrders = orderQuery
    ? orders.filter(
        (order) =>
          order.customer_name.toLowerCase().includes(orderQuery) ||
          productNameFor(order.product_id).toLowerCase().includes(orderQuery),
      )
    : orders;

  const sortedOrders = [...filteredOrders].sort((a, b) => {
    if (!orderSort.key) return 0;
    const result =
      orderSort.key === "customer_name"
        ? a.customer_name.localeCompare(b.customer_name)
        : a[orderSort.key] - b[orderSort.key];
    return result * orderSort.dir;
  });

  const selectedOrderProduct = products.find(
    (product) => product.id === Number(orderForm.product_id),
  );

  const lowStockCount = products.filter(
    (product) => product.quantity < LOW_STOCK_THRESHOLD,
  ).length;

  const stats = [
    {
      icon: "💊",
      label: "Products",
      value: products.length,
      info: `${products.length} product${products.length === 1 ? "" : "s"} in the inventory catalogue`,
      tint: "stat-teal",
    },
    {
      icon: "📦",
      label: "Stock units",
      value: totalStockUnits,
      info: "Total units available across all products",
      tint: "stat-blue",
    },
    {
      icon: "⚠️",
      label: "Low stock",
      value: lowStockCount,
      hint: lowStockOnly ? "Showing low stock only" : "Click to filter",
      info: `Products with fewer than ${LOW_STOCK_THRESHOLD} units in stock. Click to filter inventory.`,
      tint: "stat-red",
      action: "lowStock",
    },
    {
      icon: "₹",
      label: "Inventory value",
      value: inrCompact(inventoryValue),
      info: `Actual total: ${inrExact(inventoryValue)}`,
      tint: "stat-green",
    },
    {
      icon: "🧾",
      label: "Orders placed",
      value: orders.length,
      hint: `${inrExact(orderRevenue)} revenue`,
      info: `Total orders placed · Revenue: ${inrExact(orderRevenue)}`,
      tint: "stat-amber",
    },
  ];

  return (
    <>
      <header className="topbar">
        <div className="brand">
          <span className="logo-mark" aria-hidden="true">
            +
          </span>
          <span className="brand-text">
            <strong>Pharma Inventory</strong>
            <small>Pharma operations</small>
          </span>
        </div>
        <button
          className="btn btn-ghost-light"
          type="button"
          onClick={loadData}
          disabled={loading}
        >
          {loading ? "Refreshing…" : "↻ Refresh data"}
        </button>
      </header>

      <main>
        <div className="page-head">
          <p className="eyebrow">Pharma operations</p>
          <h1>Inventory &amp; orders</h1>
          <p>
            Manage stock and create customer orders through the microservices.
          </p>
        </div>

        {error && (
          <p className="alert alert-error" role="alert">
            <span aria-hidden="true">⚠️</span> {error}
          </p>
        )}
        {notice && (
          <p className="alert alert-success" role="status">
            <span aria-hidden="true">✅</span> {notice}
          </p>
        )}

        <section className="stats" aria-label="Overview">
          {stats.map((stat) => {
            const content = (
              <>
                <span className={`stat-icon ${stat.tint}`} aria-hidden="true">
                  {stat.icon}
                </span>
                <div>
                  <p className="stat-label">{stat.label}</p>
                  <p className="stat-value">{stat.value}</p>
                  <p className="stat-hint">{stat.hint ?? " "}</p>
                </div>
              </>
            );
            if (stat.action === "lowStock") {
              return (
                <button
                  className={`stat-card stat-button${lowStockOnly ? " stat-active" : ""}`}
                  key={stat.label}
                  type="button"
                  aria-pressed={lowStockOnly}
                  data-tooltip={stat.info}
                  onClick={() => setLowStockOnly((active) => !active)}
                >
                  {content}
                </button>
              );
            }
            return (
              <article className="stat-card" key={stat.label} data-tooltip={stat.info}>
                {content}
              </article>
            );
          })}
        </section>

        <section className="forms" aria-label="Inventory and order forms">
          <form onSubmit={addProduct} className="card form-card">
            <h2>{editingProductId ? "Edit inventory" : "Add inventory"}</h2>
            <p className="form-hint">
              {editingProductId
                ? "Update the selected product details."
                : "Add a new medicine or product to stock."}
            </p>
            <label>
              Name
              <input
                name="name"
                placeholder="e.g. Paracetamol 500mg"
                value={productForm.name}
                onChange={updateProductForm}
                minLength="2"
                required
              />
            </label>
            <label>
              Category
              <input
                name="category"
                placeholder="e.g. Tablets"
                value={productForm.category}
                onChange={updateProductForm}
                minLength="2"
                required
              />
            </label>
            <div className="row">
              <label>
                Quantity
                <input
                  name="quantity"
                  type="number"
                  min="0"
                  placeholder="0"
                  value={productForm.quantity}
                  onChange={updateProductForm}
                  required
                />
              </label>
              <label>
                Price (₹)
                <input
                  name="price"
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="0.00"
                  value={productForm.price}
                  onChange={updateProductForm}
                  required
                />
              </label>
            </div>
            <div className="form-actions">
              <button
                className="btn btn-primary"
                type="submit"
                disabled={submitting}
              >
                {submitting
                  ? "Saving…"
                  : editingProductId
                    ? "Save changes"
                    : "Add product"}
              </button>
              {editingProductId && (
                <button
                  className="btn btn-ghost"
                  type="button"
                  onClick={cancelEditProduct}
                >
                  Cancel edit
                </button>
              )}
            </div>
          </form>

          <form onSubmit={createOrder} className="card form-card">
            <h2>Create order</h2>
            <p className="form-hint">
              Reserving stock happens automatically on the server.
            </p>
            <label>
              Product
              <select
                name="product_id"
                value={orderForm.product_id}
                onChange={updateOrderForm}
                required
              >
                <option value="">Choose a product</option>
                {products.map((product) => (
                  <option
                    key={product.id}
                    value={product.id}
                    disabled={product.quantity === 0}
                  >
                    {product.quantity === 0
                      ? `${product.name} (out of stock)`
                      : `${product.name} (${product.quantity} in stock)`}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Customer name
              <input
                name="customer_name"
                placeholder="Customer full name"
                value={orderForm.customer_name}
                onChange={updateOrderForm}
                minLength="2"
                required
              />
            </label>
            <label>
              Quantity
              <input
                name="quantity"
                type="number"
                min="1"
                max={selectedOrderProduct?.quantity}
                placeholder="1"
                value={orderForm.quantity}
                onChange={updateOrderForm}
                required
              />
            </label>
            {selectedOrderProduct && (
              <p className="form-hint">
                {selectedOrderProduct.quantity} available in stock
              </p>
            )}
            <div className="form-actions">
              <button
                className="btn btn-primary"
                type="submit"
                disabled={submitting || products.length === 0}
              >
                {submitting ? "Saving…" : "Create order"}
              </button>
            </div>
          </form>
        </section>

        <section className="card list-card">
          <div className="section-head">
            <div className="section-title">
              <h2>Inventory</h2>
              <span className="count-pill">{products.length}</span>
            </div>
            <label className="search-label">
              Search inventory
              <input
                type="search"
                placeholder="Search name or category…"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
              />
            </label>
          </div>

          {loading ? (
            <p className="loading">
              <span className="spinner" aria-hidden="true" /> Loading
              inventory…
            </p>
          ) : (
            <>
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th className="text-center">ID</th>
                      <th aria-sort={productSort.key === "name" ? (productSort.dir === 1 ? "ascending" : "descending") : "none"}>
                        <button type="button" className="sort-btn" aria-label="Sort by name" onClick={() => setProductSort((s) => cycleSort(s, "name"))}>
                          Name{productSort.key === "name" ? (productSort.dir === 1 ? " ↑" : " ↓") : ""}
                        </button>
                      </th>
                      <th>Category</th>
                      <th aria-sort={productSort.key === "quantity" ? (productSort.dir === 1 ? "ascending" : "descending") : "none"}>
                        <button type="button" className="sort-btn" aria-label="Sort by stock" onClick={() => setProductSort((s) => cycleSort(s, "quantity"))}>
                          Stock{productSort.key === "quantity" ? (productSort.dir === 1 ? " ↑" : " ↓") : ""}
                        </button>
                      </th>
                      <th className="text-right" aria-sort={productSort.key === "price" ? (productSort.dir === 1 ? "ascending" : "descending") : "none"}>
                        <button type="button" className="sort-btn" aria-label="Sort by price" onClick={() => setProductSort((s) => cycleSort(s, "price"))}>
                          Price{productSort.key === "price" ? (productSort.dir === 1 ? " ↑" : " ↓") : ""}
                        </button>
                      </th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedProducts.map((product) => (
                      <tr key={product.id}>
                        <td className="text-center text-muted">
                          #{product.id}
                        </td>
                        <td className="product-name">{product.name}</td>
                        <td>{product.category}</td>
                        <td>{stockBadge(product)}</td>
                        <td className="text-right">
                          ₹{product.price.toFixed(2)}
                        </td>
                        <td className="row-actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            aria-label={`Edit ${product.name}`}
                            onClick={() => startEditProduct(product)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            aria-label={`Delete ${product.name}`}
                            onClick={() => deleteProduct(product)}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {products.length === 0 && (
                <p className="empty">
                  No products yet. Add your first item above.
                </p>
              )}
              {products.length > 0 && filteredProducts.length === 0 && (
                <p className="empty">
                  {lowStockOnly && !query
                    ? "No low-stock products. Everything is well stocked."
                    : "No products match your search."}
                </p>
              )}
            </>
          )}
        </section>

        <section className="card list-card">
          <div className="section-head">
            <div className="section-title">
              <h2>Recent orders</h2>
              <span className="count-pill">{orders.length}</span>
            </div>
            <label className="search-label">
              Search orders
              <input
                type="search"
                placeholder="Search customer or product…"
                value={orderSearchQuery}
                onChange={(event) =>
                  setOrderSearchQuery(event.target.value)
                }
              />
            </label>
          </div>

          {loading ? (
            <p className="loading">
              <span className="spinner" aria-hidden="true" /> Loading orders…
            </p>
          ) : (
            <>
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th className="text-center">ID</th>
                      <th aria-sort={orderSort.key === "customer_name" ? (orderSort.dir === 1 ? "ascending" : "descending") : "none"}>
                        <button type="button" className="sort-btn" aria-label="Sort by customer" onClick={() => setOrderSort((s) => cycleSort(s, "customer_name"))}>
                          Customer{orderSort.key === "customer_name" ? (orderSort.dir === 1 ? " ↑" : " ↓") : ""}
                        </button>
                      </th>
                      <th>Product</th>
                      <th className="text-right" aria-sort={orderSort.key === "quantity" ? (orderSort.dir === 1 ? "ascending" : "descending") : "none"}>
                        <button type="button" className="sort-btn" aria-label="Sort by quantity" onClick={() => setOrderSort((s) => cycleSort(s, "quantity"))}>
                          Quantity{orderSort.key === "quantity" ? (orderSort.dir === 1 ? " ↑" : " ↓") : ""}
                        </button>
                      </th>
                      <th className="text-right" aria-sort={orderSort.key === "total_price" ? (orderSort.dir === 1 ? "ascending" : "descending") : "none"}>
                        <button type="button" className="sort-btn" aria-label="Sort by total" onClick={() => setOrderSort((s) => cycleSort(s, "total_price"))}>
                          Total{orderSort.key === "total_price" ? (orderSort.dir === 1 ? " ↑" : " ↓") : ""}
                        </button>
                      </th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedOrders.map((order) => (
                      <tr key={order.id}>
                        <td className="text-center text-muted">#{order.id}</td>
                        <td className="product-name">
                          {order.customer_name}
                        </td>
                        <td>{productNameFor(order.product_id)}</td>
                        <td className="text-right">{order.quantity}</td>
                        <td className="text-right">
                          ₹{order.total_price.toFixed(2)}
                        </td>
                        <td className="row-actions">
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            aria-label={`Delete order ${order.id}`}
                            onClick={() => deleteOrder(order)}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {orders.length === 0 && <p className="empty">No orders yet.</p>}
              {orders.length > 0 && filteredOrders.length === 0 && (
                <p className="empty">No orders match your search.</p>
              )}
            </>
          )}
        </section>
      </main>
    </>
  );
}

export default App;
