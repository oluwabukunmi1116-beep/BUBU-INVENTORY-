"use strict";

const STORAGE_KEY = "bubu-inventory-v1";
const LOW_STOCK_LIMIT = 5;
const pageContent = document.getElementById("page-content");
const productDialog = document.getElementById("product-dialog");
const saleDialog = document.getElementById("sale-dialog");
const productForm = document.getElementById("product-form");
const saleForm = document.getElementById("sale-form");
const toast = document.getElementById("toast");

let products = [];
let sales = [];
let activeView = "overview";
let searchTerm = "";
let categoryFilter = "all";
let toastTimer;

function loadData() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    products = Array.isArray(saved.products) ? saved.products : [];
    sales = Array.isArray(saved.sales) ? saved.sales : [];
  } catch (error) {
    console.error("Could not read saved inventory data.", error);
    showToast("Saved data could not be read. Your current session will start empty.", true);
  }
}

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ products, sales }));
    return true;
  } catch (error) {
    console.error("Could not save inventory data.", error);
    showToast("Could not save changes on this device. Check available browser storage.", true);
    return false;
  }
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function money(value) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency", currency: "NGN", maximumFractionDigits: 2
  }).format(Number(value) || 0);
}

function shortDate(value, options) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown date";
  return date.toLocaleDateString("en-NG", options || { day: "numeric", month: "short", year: "numeric" });
}

function showToast(message, isError) {
  window.clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.toggle("error", Boolean(isError));
  toast.classList.add("show");
  toastTimer = window.setTimeout(() => toast.classList.remove("show"), 3200);
}

function totals() {
  const revenue = sales.reduce((sum, sale) => sum + sale.revenue, 0);
  const profit = sales.reduce((sum, sale) => sum + sale.profit, 0);
  const stockValue = products.reduce((sum, product) => sum + product.cost * product.stock, 0);
  const lowStock = products.filter((product) => product.stock <= LOW_STOCK_LIMIT).length;
  return { revenue, profit, stockValue, lowStock };
}

function productInitial(name) {
  return escapeHtml((name.trim()[0] || "?").toUpperCase());
}

function stockStatus(stock) {
  if (stock <= 0) return '<span class="stock-badge out">Out of stock</span>';
  if (stock <= LOW_STOCK_LIMIT) return `<span class="stock-badge low">${stock} left · Low</span>`;
  return `<span class="stock-badge">${stock} in stock</span>`;
}

function productRows(list, options) {
  const showActions = options && options.showActions;
  const showProfit = options && options.showProfit;
  return list.map((product) => `
    <tr>
      <td><div class="product-cell"><div class="product-swatch">${productInitial(product.name)}</div><div><strong>${escapeHtml(product.name)}</strong><span>${escapeHtml(product.sku || product.category || "No SKU")}</span></div></div></td>
      <td>${escapeHtml(product.category || "—")}</td>
      <td>${money(product.price)}</td>
      <td>${stockStatus(product.stock)}</td>
      ${showProfit ? `<td><span class="profit-text">${money(product.price - product.cost)}</span></td>` : ""}
      ${showActions ? `<td><div class="table-actions"><button class="icon-button" data-action="sell" data-id="${escapeHtml(product.id)}" aria-label="Record sale for ${escapeHtml(product.name)}" title="Record sale">↗</button><button class="icon-button" data-action="edit" data-id="${escapeHtml(product.id)}" aria-label="Edit ${escapeHtml(product.name)}" title="Edit product">✎</button><button class="icon-button danger" data-action="delete" data-id="${escapeHtml(product.id)}" aria-label="Delete ${escapeHtml(product.name)}" title="Delete product">×</button></div></td>` : ""}
    </tr>
  `).join("");
}

function tableMarkup(list, options) {
  const showActions = options && options.showActions;
  const showProfit = options && options.showProfit;
  return `<div class="table-wrap"><table>
    <thead><tr><th>PRODUCT</th><th>CATEGORY</th><th>SELL PRICE</th><th>STOCK</th>${showProfit ? "<th>PROFIT / UNIT</th>" : ""}${showActions ? "<th>ACTIONS</th>" : ""}</tr></thead>
    <tbody>${productRows(list, options)}</tbody>
  </table></div>`;
}

function emptyState(title, message, buttonText) {
  return `<div class="empty-state"><div class="empty-illustration">✳</div><strong>${title}</strong><p>${message}</p>${buttonText ? `<button class="button button-primary button-small" data-action="add-product">${buttonText} <span>↗</span></button>` : ""}</div>`;
}

function recentSalesMarkup(limit) {
  const recent = [...sales].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, limit);
  if (!recent.length) {
    return `<div class="empty-state sales-empty"><div class="empty-illustration">↗</div><strong>No sales recorded yet</strong><p>Your sales and profit will show here when you record your first sale.</p></div>`;
  }
  return `<div class="transaction-list">${recent.map((sale) => `
    <div class="transaction">
      <div class="transaction-icon">↗</div>
      <div class="transaction-copy"><strong>${escapeHtml(sale.productName)}</strong><span>${sale.quantity} sold · ${shortDate(sale.date, { day: "numeric", month: "short" })}</span></div>
      <div class="transaction-amount"><strong>+${money(sale.profit)}</strong><span>profit</span></div>
    </div>`).join("")}</div>`;
}

function statCard(label, value, note, icon, className) {
  return `<article class="stat-card ${className || ""}"><div class="stat-top"><span>${label}</span><span class="stat-icon">${icon}</span></div><div class="stat-value">${value}</div><div class="stat-foot">${note}</div></article>`;
}

function renderOverview() {
  const { revenue, profit, stockValue, lowStock } = totals();
  const latestProducts = [...products].sort((a, b) => a.name.localeCompare(b.name)).slice(0, 5);
  return `
    <div class="page-heading"><div><span class="eyebrow">YOUR BUSINESS AT A GLANCE</span><h1>Good to see you, Bubu <span aria-hidden="true">✳</span></h1><p>Here’s what’s happening with your store today.</p></div><button class="button button-primary" data-action="add-product">Add a product <span>↗</span></button></div>
    <div class="stat-grid">
      ${statCard("Total sales", money(revenue), "Revenue from recorded sales", "↗")}
      ${statCard("Gross profit", money(profit), "After product costs", "✳", "profit")}
      ${statCard("Stock value", money(stockValue), "Cost value of current stock", "▤")}
      ${statCard("Low stock items", lowStock, lowStock ? `<span class="positive">Restock soon</span> · 5 or fewer units` : "Everything is well stocked", "◷")}
    </div>
    <div class="content-grid">
      <section class="panel">
        <div class="panel-header"><div><h2 class="panel-title">Your products</h2><p class="panel-subtitle">${products.length} ${products.length === 1 ? "product" : "products"} in your inventory</p></div><button class="text-link" data-view="inventory">View inventory →</button></div>
        ${latestProducts.length ? tableMarkup(latestProducts, { showProfit: true }) : emptyState("Your inventory starts here", "Add your first product to keep track of stock, sales, and profit.", "Add first product")}
      </section>
      <section class="panel">
        <div class="panel-header"><div><h2 class="panel-title">Recent sales</h2><p class="panel-subtitle">A little progress adds up</p></div><button class="text-link" data-view="sales">View all →</button></div>
        ${recentSalesMarkup(5)}
      </section>
    </div>`;
}

function getFilteredProducts() {
  return products.filter((product) => {
    const matchesSearch = `${product.name} ${product.sku} ${product.category}`.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = categoryFilter === "all" || product.category === categoryFilter;
    return matchesSearch && matchesCategory;
  }).sort((a, b) => a.name.localeCompare(b.name));
}

function renderInventory() {
  const categories = [...new Set(products.map((product) => product.category).filter(Boolean))].sort();
  const list = getFilteredProducts();
  const categoryOptions = categories.map((category) => `<option value="${escapeHtml(category)}" ${categoryFilter === category ? "selected" : ""}>${escapeHtml(category)}</option>`).join("");
  return `
    <div class="page-heading"><div><span class="eyebrow">KEEP THINGS IN CHECK</span><h1>Your inventory</h1><p>Everything you have in stock, all in one place.</p></div><button class="button button-primary" data-action="add-product">Add a product <span>↗</span></button></div>
    <section class="panel full-panel">
      <div class="panel-header"><div><h2 class="panel-title">All products <span class="optional">(${products.length})</span></h2><p class="panel-subtitle">Add, update, or record a sale for your products.</p></div>
        <div class="inventory-toolbar"><label class="search-box"><span>⌕</span><input id="product-search" class="search-input" type="search" placeholder="Search products..." value="${escapeHtml(searchTerm)}" aria-label="Search products"></label><select id="category-filter" class="category-select" aria-label="Filter by category"><option value="all">All categories</option>${categoryOptions}</select></div>
      </div>
      ${list.length ? tableMarkup(list, { showActions: true }) : emptyState(products.length ? "No matching products" : "Nothing in your inventory yet", products.length ? "Try a different search or category." : "Add a product to get started with your inventory.", products.length ? "" : "Add first product")}
    </section>`;
}

function renderSales() {
  const { revenue, profit } = totals();
  const sortedSales = [...sales].sort((a, b) => new Date(b.date) - new Date(a.date));
  return `
    <div class="page-heading"><div><span class="eyebrow">EVERY SALE COUNTS</span><h1>Sales & profit</h1><p>Track what you’ve sold and how much you’ve earned.</p></div><button class="button button-primary" data-action="open-sale" ${products.every((product) => product.stock <= 0) ? "disabled" : ""}>Record a sale <span>↗</span></button></div>
    <div class="sales-summary"><div class="sales-summary-item"><span>Total revenue</span><strong>${money(revenue)}</strong></div><div class="sales-summary-item"><span>Gross profit</span><strong class="green">${money(profit)}</strong></div><div class="sales-summary-item"><span>Sales recorded</span><strong>${sales.length}</strong></div></div>
    <section class="panel full-panel"><div class="panel-header"><div><h2 class="panel-title">Sale history</h2><p class="panel-subtitle">Your recorded transactions, newest first.</p></div></div>
      ${sortedSales.length ? `<div class="table-wrap"><table><thead><tr><th>PRODUCT</th><th>DATE</th><th>QUANTITY</th><th>REVENUE</th><th>GROSS PROFIT</th></tr></thead><tbody>${sortedSales.map((sale) => `<tr><td><div class="product-cell"><div class="product-swatch">${productInitial(sale.productName)}</div><div><strong>${escapeHtml(sale.productName)}</strong><span>Recorded sale</span></div></div></td><td><span class="sales-date">${shortDate(sale.date)}</span></td><td>${sale.quantity}</td><td>${money(sale.revenue)}</td><td><span class="profit-text">${money(sale.profit)}</span></td></tr>`).join("")}</tbody></table></div>` : emptyState("Your first sale is waiting", "Record a sale when a customer buys something. We’ll update your stock and calculate your profit.", products.some((product) => product.stock > 0) ? "Record a sale" : "")}
    </section>`;
}

function render() {
  const viewNames = { overview: "Overview", inventory: "Inventory", sales: "Sales" };
  document.getElementById("breadcrumb-current").textContent = viewNames[activeView];
  document.querySelectorAll(".nav-link").forEach((link) => {
    link.classList.toggle("active", link.dataset.view === activeView);
    link.setAttribute("aria-current", link.dataset.view === activeView ? "page" : "false");
  });
  pageContent.innerHTML = activeView === "inventory" ? renderInventory() : activeView === "sales" ? renderSales() : renderOverview();
}

function openProductDialog(product) {
  productForm.reset();
  document.getElementById("product-error").textContent = "";
  document.getElementById("product-dialog-title").textContent = product ? "Edit product" : "Add a product";
  productForm.elements.id.value = product ? product.id : "";
  productForm.elements.name.value = product ? product.name : "";
  productForm.elements.category.value = product ? product.category : "";
  productForm.elements.sku.value = product ? product.sku : "";
  productForm.elements.cost.value = product ? product.cost : "";
  productForm.elements.price.value = product ? product.price : "";
  productForm.elements.stock.value = product ? product.stock : "";
  productDialog.showModal();
  document.getElementById("product-name").focus();
}

function openSaleDialog(productId) {
  const availableProducts = products.filter((product) => product.stock > 0);
  if (!availableProducts.length) {
    showToast("Add a product with stock before recording a sale.", true);
    return;
  }
  saleForm.reset();
  document.getElementById("sale-error").textContent = "";
  const select = document.getElementById("sale-product");
  select.innerHTML = availableProducts.map((product) => `<option value="${escapeHtml(product.id)}">${escapeHtml(product.name)} · ${product.stock} in stock</option>`).join("");
  if (productId && availableProducts.some((product) => product.id === productId)) select.value = productId;
  updateSalePreview();
  saleDialog.showModal();
  document.getElementById("sale-quantity").focus();
}

function updateSalePreview() {
  const product = products.find((item) => item.id === document.getElementById("sale-product").value);
  const preview = document.getElementById("sale-preview");
  if (!product) {
    preview.textContent = "Choose a product to see sale and profit details.";
    return;
  }
  const quantity = Math.max(1, Number(document.getElementById("sale-quantity").value) || 1);
  const profit = (product.price - product.cost) * quantity;
  preview.innerHTML = `In stock: <strong>${product.stock}</strong> · Sale total: <strong>${money(product.price * quantity)}</strong><br>Estimated gross profit: <strong>${money(profit)}</strong>`;
}

function deleteProduct(id) {
  const product = products.find((item) => item.id === id);
  if (!product) return;
  const saleCount = sales.filter((sale) => sale.productId === id).length;
  const message = saleCount
    ? `Remove "${product.name}" from inventory? Its ${saleCount} recorded ${saleCount === 1 ? "sale will" : "sales will"} stay in your history.`
    : `Remove "${product.name}" from your inventory?`;
  if (!window.confirm(message)) return;
  products = products.filter((item) => item.id !== id);
  const saved = saveData();
  render();
  if (saved) showToast(`${product.name} removed from inventory.`);
}

function handleProductSubmit(event) {
  event.preventDefault();
  const formData = new FormData(productForm);
  const name = String(formData.get("name") || "").trim();
  const category = String(formData.get("category") || "").trim();
  const sku = String(formData.get("sku") || "").trim();
  const costInput = String(formData.get("cost") || "").trim();
  const priceInput = String(formData.get("price") || "").trim();
  const stockInput = String(formData.get("stock") || "").trim();
  const cost = Number(costInput);
  const price = Number(priceInput);
  const stock = Number(stockInput);
  const id = String(formData.get("id") || "");
  const error = document.getElementById("product-error");
  if (!name || !costInput || !priceInput || !stockInput || !Number.isFinite(cost) || cost < 0 || !Number.isFinite(price) || price < 0 || !Number.isInteger(stock) || stock < 0) {
    error.textContent = "Enter a product name, valid non-negative prices, and a whole-number stock quantity.";
    return;
  }
  const existing = id ? products.find((product) => product.id === id) : null;
  const duplicateSku = sku && products.some((product) => product.sku.toLowerCase() === sku.toLowerCase() && product.id !== id);
  if (duplicateSku) {
    error.textContent = "That SKU is already being used by another product.";
    return;
  }
  const product = {
    id: id || (window.crypto && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`),
    name, category, sku, cost, price, stock
  };
  if (existing) products = products.map((item) => item.id === id ? product : item);
  else products.push(product);
  const saved = saveData();
  productDialog.close();
  render();
  if (saved) showToast(existing ? "Product updated." : "Product added to your inventory.");
}

function handleSaleSubmit(event) {
  event.preventDefault();
  const productId = document.getElementById("sale-product").value;
  const quantity = Number(saleForm.elements.quantity.value);
  const product = products.find((item) => item.id === productId);
  const error = document.getElementById("sale-error");
  if (!product || !Number.isInteger(quantity) || quantity <= 0) {
    error.textContent = "Choose a product and enter a whole-number quantity greater than zero.";
    return;
  }
  if (quantity > product.stock) {
    error.textContent = `Only ${product.stock} ${product.stock === 1 ? "unit is" : "units are"} available.`;
    return;
  }
  const sale = {
    id: window.crypto && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    productId: product.id,
    productName: product.name,
    quantity,
    revenue: product.price * quantity,
    profit: (product.price - product.cost) * quantity,
    date: new Date().toISOString()
  };
  product.stock -= quantity;
  sales.push(sale);
  const saved = saveData();
  saleDialog.close();
  render();
  if (saved) showToast(`Sale recorded — ${money(sale.profit)} gross profit.`);
}

document.addEventListener("click", (event) => {
  const viewButton = event.target.closest("[data-view]");
  if (viewButton && viewButton.classList.contains("nav-link")) {
    activeView = viewButton.dataset.view;
    searchTerm = "";
    categoryFilter = "all";
    render();
    return;
  }
  if (viewButton && viewButton.classList.contains("text-link")) {
    activeView = viewButton.dataset.view;
    render();
    return;
  }
  const actionButton = event.target.closest("[data-action]");
  if (!actionButton) return;
  const { action, id } = actionButton.dataset;
  if (action === "add-product") openProductDialog();
  if (action === "edit") {
    const product = products.find((item) => item.id === id);
    if (product) openProductDialog(product);
  }
  if (action === "sell") openSaleDialog(id);
  if (action === "delete") deleteProduct(id);
  if (action === "open-sale") openSaleDialog();
});

document.addEventListener("click", (event) => {
  const closeButton = event.target.closest("[data-close]");
  if (closeButton) document.getElementById(closeButton.dataset.close).close();
});

pageContent.addEventListener("input", (event) => {
  if (event.target.id === "product-search") {
    const selectionStart = event.target.selectionStart;
    searchTerm = event.target.value;
    render();
    const nextInput = document.getElementById("product-search");
    nextInput.focus();
    nextInput.setSelectionRange(selectionStart, selectionStart);
  }
});

pageContent.addEventListener("change", (event) => {
  if (event.target.id === "category-filter") {
    categoryFilter = event.target.value;
    render();
  }
});

document.getElementById("sale-product").addEventListener("change", updateSalePreview);
document.getElementById("sale-quantity").addEventListener("input", updateSalePreview);
productForm.addEventListener("submit", handleProductSubmit);
saleForm.addEventListener("submit", handleSaleSubmit);
document.getElementById("today-label").textContent = new Date().toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
loadData();
render();