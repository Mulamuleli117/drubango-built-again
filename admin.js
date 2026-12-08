
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  // ==========================================
  // CONFIGURATION
  // ==========================================

  const cfg = window.DRUBANGO_CONFIG || {};

  const CLOUDINARY_CLOUD_NAME = "khp09ob3";
  const CLOUDINARY_UPLOAD_PRESET = "drubango_upload";
  const CLOUDINARY_FOLDER = "drubango";
  const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

  const CLOUDINARY_URL =
    `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;

  const supabaseReady =
    window.supabase &&
    typeof cfg.SUPABASE_URL === "string" &&
    cfg.SUPABASE_URL.startsWith("https://") &&
    typeof cfg.SUPABASE_ANON_KEY === "string" &&
    cfg.SUPABASE_ANON_KEY.length > 0;

  const db = supabaseReady
    ? window.supabase.createClient(
        cfg.SUPABASE_URL,
        cfg.SUPABASE_ANON_KEY
      )
    : null;

  // ==========================================
  // APPLICATION STATE
  // ==========================================

  let currentUser = null;
  let products = [];
  let orders = [];

  let selectedImage = null;
  let existingImageUrl = "";
  let previewObjectUrl = null;

  let saving = false;

  // ==========================================
  // HELPERS
  // ==========================================

  function money(value) {
    return new Intl.NumberFormat("en-ZA", {
      style: "currency",
      currency: "ZAR",
      maximumFractionDigits: 2
    }).format(Number(value) || 0);
  }

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function showMessage(id, message, type = "success") {
    const el = $(id);
    if (!el) return;

    el.textContent = message;
    el.className = `message ${type}`;
    el.style.display = "block";
  }

  function hideMessage(id) {
    const el = $(id);
    if (!el) return;

    el.textContent = "";
    el.style.display = "none";
  }

  function toast(message) {
    const el = $("toast");
    if (!el) return;

    el.textContent = message;
    el.classList.add("show");

    clearTimeout(toast.timer);

    toast.timer = setTimeout(() => {
      el.classList.remove("show");
    }, 3000);
  }

  function emptyRow(columns, message) {
    return `
      <tr>
        <td colspan="${columns}" class="empty-state">
          ${esc(message)}
        </td>
      </tr>
    `;
  }

  function getCustomerName(order) {
    return String(order.customer_name || "Unknown Customer").trim();
  }

  function getProductName(order) {
    return String(order.product || "Unknown Product").trim();
  }

  function getOrderTotal(order) {
    return Number(order.total) || 0;
  }

  function getOrderDate(order) {
    return order.created_at ? new Date(order.created_at) : null;
  }

  function getStatus(order) {
    return String(order.status || "Pending").trim();
  }

  function statusClass(status) {
    const value = status.toLowerCase();

    if (value.includes("paid") || value.includes("complete")) {
      return "paid";
    }

    if (value.includes("active")) {
      return "active";
    }

    if (value.includes("pending")) {
      return "pending";
    }

    return "";
  }

  // ==========================================
  // AUTHENTICATION
  // ==========================================

  async function login(event) {
    event.preventDefault();

    if (!db) {
      showMessage(
        "loginMessage",
        "Supabase is not configured. Check config.js.",
        "error"
      );
      return;
    }

    const email = $("email").value.trim();
    const password = $("password").value;

    const button = $("loginForm").querySelector(
      'button[type="submit"]'
    );

    button.disabled = true;
    button.textContent = "Signing in...";

    hideMessage("loginMessage");

    try {
      const { data, error } = await db.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;

      currentUser = data.user;

      await initializeDashboard();

    } catch (error) {
      showMessage(
        "loginMessage",
        error.message || "Login failed.",
        "error"
      );

    } finally {
      button.disabled = false;
      button.textContent = "Sign in";
    }
  }

  async function logout() {
    if (!db) return;

    try {
      const { error } = await db.auth.signOut();

      if (error) throw error;

      currentUser = null;

      resetProductForm();
      showLogin();

      toast("Signed out successfully.");

    } catch (error) {
      alert(error.message);
    }
  }

  function showLogin() {
    $("loginPanel")?.classList.remove("hidden");
    $("dashboard")?.classList.add("hidden");
  }

  async function checkSession() {
    if (!db) {
      showLogin();

      showMessage(
        "loginMessage",
        "Supabase is not configured. Check config.js.",
        "error"
      );

      return;
    }

    try {
      const { data, error } = await db.auth.getSession();

      if (error) throw error;

      if (data.session?.user) {
        currentUser = data.session.user;
        await initializeDashboard();
      } else {
        showLogin();
      }

    } catch (error) {
      console.error(error);
      showLogin();

      showMessage(
        "loginMessage",
        "Unable to verify your session.",
        "error"
      );
    }
  }

  async function initializeDashboard() {
    if (!currentUser) return;

    $("loginPanel")?.classList.add("hidden");
    $("dashboard")?.classList.remove("hidden");

    if ($("signedInAs")) {
      $("signedInAs").textContent =
        `Signed in as ${currentUser.email}`;
    }

    if ($("adminEmail")) {
      $("adminEmail").textContent = currentUser.email;
    }

    await refreshDashboard();

    goView("dashboardView");
  }

  // ==========================================
  // NAVIGATION
  // ==========================================

  function closeMobileMenu() {
    $("adminSidebar")?.classList.remove("open");
    $("mobileOverlay")?.classList.remove("open");
  }

  function goView(viewId) {
    const views = [
      "dashboardView",
      "productsView",
      "categoriesView",
      "ordersView",
      "customersView",
      "paymentsView",
      "reportsView",
      "marketingView",
      "settingsView",
      "usersView"
    ];

    if (!views.includes(viewId)) return;

    views.forEach(id => {
      $(id)?.classList.toggle("hidden", id !== viewId);
    });

    document.querySelectorAll(".side-link").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.nav === viewId
      );
    });

    closeMobileMenu();

    if (viewId === "categoriesView") {
      renderCategories();
    }

    if (viewId === "ordersView") {
      renderOrders();
    }

    if (viewId === "customersView") {
      renderCustomers();
    }

    if (viewId === "reportsView") {
      renderReports();
    }
  }

  window.goView = goView;

  document.querySelectorAll("[data-nav]").forEach(button => {
    button.addEventListener("click", () => {
      goView(button.dataset.nav);
    });
  });

  document.querySelectorAll("[data-go-view]").forEach(button => {
    button.addEventListener("click", () => {
      goView(button.dataset.goView);
    });
  });

  $("menuToggle")?.addEventListener("click", () => {
    $("adminSidebar")?.classList.toggle("open");
    $("mobileOverlay")?.classList.toggle("open");
  });

  $("mobileOverlay")?.addEventListener("click", closeMobileMenu);

  // ==========================================
  // DATABASE REFRESH
  // ==========================================

  async function refreshDashboard() {
    if (!db) return;

    try {
      await Promise.all([
        loadProducts(),
        loadOrders()
      ]);

      renderDashboard();

    } catch (error) {
      console.error("Dashboard refresh failed:", error);
      toast("Could not refresh dashboard.");
    }
  }

  // ==========================================
  // PRODUCTS
  // ==========================================

  async function loadProducts() {
    const { data, error } = await db
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    products = data || [];

    renderInventory();
    renderCategories();
    updateProductCount();
    renderTopProducts();
  }

  function updateProductCount() {
    if ($("productCount")) {
      $("productCount").textContent = products.length;
    }
  }

  function renderInventory() {
    const container = $("inventoryList");
    if (!container) return;

    if (!products.length) {
      container.innerHTML =
        '<p class="empty-state">No products added yet.</p>';
      return;
    }

    container.innerHTML = products.map(product => `
      <div class="inventory-item">

        <img
          src="${esc(product.image_url || "assets/tee-black.svg")}"
          alt="${esc(product.name)}"
          loading="lazy"
        >

        <div class="inventory-info">

          <h3>${esc(product.name)}</h3>

          <p>${money(product.price)}</p>

          <small>${esc(product.category || "Uncategorised")}</small>

          <br>

          <small class="status-pill ${
            product.is_active === false ? "inactive" : "active"
          }">
            ${product.is_active === false ? "Inactive" : "Active"}
          </small>

        </div>

        <div class="inventory-actions">

          <button type="button" data-edit="${esc(product.id)}">
            Edit
          </button>

          <button type="button" data-toggle="${esc(product.id)}">
            ${product.is_active === false ? "Activate" : "Deactivate"}
          </button>

          <button type="button" data-delete="${esc(product.id)}">
            Delete
          </button>

        </div>

      </div>
    `).join("");
  }

  // ==========================================
  // IMAGE HANDLING
  // ==========================================

  function validImage(file) {
    if (!file) return false;

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {
      showMessage(
        "productMessage",
        "Please choose a JPG, PNG or WebP image.",
        "error"
      );
      return false;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      showMessage(
        "productMessage",
        "Image must be smaller than 5 MB.",
        "error"
      );
      return false;
    }

    return true;
  }

  function releasePreview() {
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = null;
    }
  }

  function previewSelectedImage(file) {
    if (!validImage(file)) {
      selectedImage = null;

      if ($("productImage")) {
        $("productImage").value = "";
      }

      return;
    }

    selectedImage = file;

    releasePreview();

    previewObjectUrl = URL.createObjectURL(file);

    $("imagePreview").src = previewObjectUrl;
    $("imagePreview").style.display = "block";

    $("cloudStatus").textContent =
      "Image selected. Press Save Product to upload.";

    $("saveReminder").style.display = "block";
  }

  async function uploadToCloudinary(file) {
    if (!file || !validImage(file)) {
      throw new Error("Please choose a valid image under 5 MB.");
    }

    $("cloudStatus").textContent = "Uploading image...";

    const formData = new FormData();

    formData.append("file", file);
    formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
    formData.append("folder", CLOUDINARY_FOLDER);

    const response = await fetch(CLOUDINARY_URL, {
      method: "POST",
      body: formData
    });

    const result = await response.json();

    if (!response.ok || !result.secure_url) {
      throw new Error(
        result?.error?.message || "Image upload failed."
      );
    }

    $("cloudStatus").textContent = "Image uploaded successfully.";

    return result.secure_url;
  }

  // ==========================================
  // PRODUCT FORM
  // ==========================================

  function resetProductForm() {
    $("productForm")?.reset();

    selectedImage = null;
    existingImageUrl = "";

    releasePreview();

    $("productId").value = "";
    $("cloudinaryUrl").value = "";

    $("imagePreview").removeAttribute("src");
    $("imagePreview").style.display = "none";

    $("cloudStatus").textContent = "No image selected.";

    $("saveReminder").style.display = "none";

    $("formTitle").textContent = "ADD A PRODUCT";
    $("saveBtn").textContent = "Save Product";
    $("saveBtn").disabled = false;

    $("cancelBtn").classList.add("hidden");

    hideMessage("productMessage");
  }

  function setSaving(value) {
    saving = value;

    $("saveBtn").disabled = value;

    $("saveBtn").textContent = value
      ? "Saving..."
      : ($("productId").value ? "Save Changes" : "Save Product");
  }

  async function saveProduct(event) {
    event.preventDefault();

    if (!db || !currentUser) {
      showMessage(
        "productMessage",
        "Please log in before saving products.",
        "error"
      );
      return;
    }

    if (saving) return;

    const name = $("productName").value.trim();
    const price = Number($("productPrice").value);
    const category = $("productCategory").value.trim();
    const sizes = $("productSizes").value.trim();
    const description = $("productDescription").value.trim();
    const productId = $("productId").value.trim();

    if (
      !name ||
      !category ||
      !sizes ||
      !Number.isFinite(price) ||
      price <= 0
    ) {
      showMessage(
        "productMessage",
        "Complete all required product fields.",
        "error"
      );
      return;
    }

    if (selectedImage && !validImage(selectedImage)) return;

    setSaving(true);
    hideMessage("productMessage");

    try {
      let imageUrl = existingImageUrl;

      if (selectedImage) {
        imageUrl = await uploadToCloudinary(selectedImage);
      }

      if (!imageUrl) {
        throw new Error("Please select a product image.");
      }

      const productData = {
        name,
        price,
        category,
        sizes,
        description,
        image_url: imageUrl
      };

      let result;

      if (productId) {
        result = await db
          .from("products")
          .update(productData)
          .eq("id", productId);

      } else {
        result = await db
          .from("products")
          .insert({
            ...productData,
            is_active: true
          });
      }

      if (result.error) throw result.error;

      const message = productId
        ? "Product updated successfully!"
        : "Product added successfully!";

      resetProductForm();

      await loadProducts();
      renderDashboard();

      showMessage("productMessage", message, "success");
      toast(message);

    } catch (error) {
      console.error("Save product error:", error);

      showMessage(
        "productMessage",
        error.message || "Could not save product.",
        "error"
      );

    } finally {
      setSaving(false);
    }
  }

  function editProduct(id) {
    const product = products.find(
      item => String(item.id) === String(id)
    );

    if (!product) return;

    resetProductForm();

    $("productId").value = product.id;
    $("productName").value = product.name || "";
    $("productPrice").value = product.price ?? "";
    $("productCategory").value = product.category || "";
    $("productSizes").value = product.sizes || "";
    $("productDescription").value = product.description || "";

    existingImageUrl = product.image_url || "";

    if (existingImageUrl) {
      $("imagePreview").src = existingImageUrl;
      $("imagePreview").style.display = "block";
    }

    $("cloudinaryUrl").value = existingImageUrl;

    $("formTitle").textContent = "EDIT PRODUCT";
    $("saveBtn").textContent = "Save Changes";

    $("cloudStatus").textContent =
      "Existing image loaded. Choose another image to replace it.";

    $("cancelBtn").classList.remove("hidden");

    $("productForm").scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  async function toggleProduct(id) {
    const product = products.find(
      item => String(item.id) === String(id)
    );

    if (!product) return;

    const newStatus = product.is_active === false;

    if (!confirm(
      `${newStatus ? "Activate" : "Deactivate"} ${product.name}?`
    )) return;

    const { error } = await db
      .from("products")
      .update({ is_active: newStatus })
      .eq("id", id);

    if (error) {
      alert(error.message);
      return;
    }

    await loadProducts();
    renderDashboard();

    toast("Product status updated.");
  }

  async function deleteProduct(id) {
    const product = products.find(
      item => String(item.id) === String(id)
    );

    if (!product) return;

    if (!confirm(`Delete ${product.name}? This cannot be undone.`)) {
      return;
    }

    const { error } = await db
      .from("products")
      .delete()
      .eq("id", id);

    if (error) {
      alert(error.message);
      return;
    }

    await loadProducts();
    renderDashboard();

    toast("Product deleted.");
  }

  $("inventoryList")?.addEventListener("click", event => {
    const target = event.target;

    if (!(target instanceof Element)) return;

    const edit = target.closest("[data-edit]");
    const toggle = target.closest("[data-toggle]");
    const remove = target.closest("[data-delete]");

    if (edit) editProduct(edit.dataset.edit);
    if (toggle) toggleProduct(toggle.dataset.toggle);
    if (remove) deleteProduct(remove.dataset.delete);
  });

  $("productForm")?.addEventListener("submit", saveProduct);

  $("productImage")?.addEventListener("change", event => {
    const file = event.target.files?.[0];

    if (file) previewSelectedImage(file);
  });

  $("cancelBtn")?.addEventListener("click", resetProductForm);

  // ==========================================
  // ORDERS
  // ==========================================

  async function loadOrders() {
    const { data, error } = await db
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    orders = data || [];

    renderOrders();
    updateOrderCount();
    renderRecentOrders();
    renderCustomers();
    renderSalesChart();
    renderTopProducts();
    renderReports();
  }

  function updateOrderCount() {
    $("orderCount").textContent = orders.length;
    $("orderBadge").textContent = orders.length;
  }

  function renderOrders() {
    const container = $("ordersList");
    if (!container) return;

    if (!orders.length) {
      container.innerHTML = emptyRow(7, "No orders have been recorded yet.");
      return;
    }

    container.innerHTML = orders.map(order => {
      const date = getOrderDate(order);

      return `
        <tr>
          <td>#${esc(order.id)}</td>
          <td>${esc(getCustomerName(order))}</td>
          <td>${esc(getProductName(order))}</td>
          <td>${esc(order.size || "-")}</td>
          <td>${money(getOrderTotal(order))}</td>
          <td>
            <span class="status-pill ${statusClass(getStatus(order))}">
              ${esc(getStatus(order))}
            </span>
          </td>
          <td>${date && !isNaN(date) ? esc(date.toLocaleDateString("en-ZA")) : "-"}</td>
        </tr>
      `;
    }).join("");
  }

  function renderRecentOrders() {
    const container = $("recentOrders");
    if (!container) return;

    const recent = orders.slice(0, 5);

    if (!recent.length) {
      container.innerHTML = emptyRow(4, "No recent orders.");
      return;
    }

    container.innerHTML = recent.map(order => `
      <tr>
        <td>${esc(getCustomerName(order))}</td>
        <td>${esc(getProductName(order))}</td>
        <td>${money(getOrderTotal(order))}</td>
        <td>
          <span class="status-pill ${statusClass(getStatus(order))}">
            ${esc(getStatus(order))}
          </span>
        </td>
      </tr>
    `).join("");
  }

  // ==========================================
  // CUSTOMERS
  // ==========================================

  function getCustomerGroups() {
    const groups = new Map();

    orders.forEach(order => {
      const name = getCustomerName(order);
      const key = name.toLowerCase();

      if (!groups.has(key)) {
        groups.set(key, {
          name,
          orders: 0,
          total: 0,
          lastOrder: null
        });
      }

      const customer = groups.get(key);

      customer.orders++;
      customer.total += getOrderTotal(order);

      const date = getOrderDate(order);

      if (
        date &&
        !isNaN(date) &&
        (!customer.lastOrder || date > customer.lastOrder)
      ) {
        customer.lastOrder = date;
      }
    });

    return [...groups.values()];
  }

  function renderCustomers() {
    const container = $("customersList");
    if (!container) return;

    const customers = getCustomerGroups();

    $("customerCount").textContent = customers.length;

    if (!customers.length) {
      container.innerHTML = emptyRow(4, "No customers recorded yet.");
      return;
    }

    container.innerHTML = customers.map(customer => `
      <tr>
        <td>${esc(customer.name)}</td>
        <td>${customer.orders}</td>
        <td>${money(customer.total)}</td>
        <td>
          ${customer.lastOrder
            ? esc(customer.lastOrder.toLocaleDateString("en-ZA"))
            : "-"}
        </td>
      </tr>
    `).join("");
  }

  // ==========================================
  // CATEGORIES
  // ==========================================

  function renderCategories() {
    const container = $("catList");
    if (!container) return;

    const categories = [
      ...new Set(
        products
          .map(product => String(product.category || "").trim())
          .filter(Boolean)
      )
    ].sort();

    if (!categories.length) {
      container.innerHTML =
        '<p class="empty-state">No categories yet. Add a product.</p>';
      return;
    }

    container.innerHTML = categories.map(category => {
      const count = products.filter(
        product =>
          String(product.category || "").trim().toLowerCase() ===
          category.toLowerCase()
      ).length;

      return `
        <div class="category-chip">
          ${esc(category)}
          <small>(${count})</small>
        </div>
      `;
    }).join("");
  }

  // ==========================================
  // TOP SELLING PRODUCTS
  // ==========================================

  function renderTopProducts() {
    const container = $("topProducts");
    if (!container) return;

    const sales = new Map();

    orders.forEach(order => {
      const name = getProductName(order);

      sales.set(name, (sales.get(name) || 0) + 1);
    });

    const top = [...sales.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);

    if (!top.length) {
      container.innerHTML =
        '<p class="empty-state">No product sales recorded yet.</p>';
      return;
    }

    container.innerHTML = top.map(([name, count]) => {
      const product = products.find(
        item => item.name.toLowerCase() === name.toLowerCase()
      );

      const image = product?.image_url || "assets/tee-black.svg";

      return `
        <div class="top-prod">
          <img src="${esc(image)}" alt="${esc(name)}" loading="lazy">
          <b>${esc(name)}</b>
          <small>${count} recorded order(s)</small>
        </div>
      `;
    }).join("");
  }

  // ==========================================
  // SALES CHART
  // ==========================================

  function renderSalesChart() {
    const container = $("salesChart");
    if (!container) return;

    const now = new Date();

    const months = [];

    for (let i = 5; i >= 0; i--) {
      const date = new Date(
        now.getFullYear(),
        now.getMonth() - i,
        1
      );

      months.push({
        date,
        label: date.toLocaleDateString("en-ZA", {
          month: "short"
        }),
        total: 0
      });
    }

    orders.forEach(order => {
      const date = getOrderDate(order);

      if (!date || isNaN(date)) return;

      const month = months.find(item =>
        item.date.getMonth() === date.getMonth() &&
        item.date.getFullYear() === date.getFullYear()
      );

      if (month) {
        month.total += getOrderTotal(order);
      }
    });

    const max = Math.max(
      ...months.map(item => item.total),
      1
    );

    container.innerHTML = months.map(month => {
      const height = month.total
        ? Math.max(5, (month.total / max) * 135)
        : 3;

      return `
        <div class="chart-bar">
          <strong>${money(month.total)}</strong>
          <div class="bar" style="height:${height}px"></div>
          <small>${esc(month.label)}</small>
        </div>
      `;
    }).join("");
  }

  // ==========================================
  // REPORTS
  // ==========================================

  function renderReports() {
    const container = $("reportsList");
    if (!container) return;

    const revenue = orders.reduce(
      (sum, order) => sum + getOrderTotal(order),
      0
    );

    const average = orders.length
      ? revenue / orders.length
      : 0;

    const activeProducts = products.filter(
      product => product.is_active !== false
    ).length;

    const pendingOrders = orders.filter(order =>
      getStatus(order).toLowerCase().includes("pending")
    ).length;

    const paidOrders = orders.filter(order =>
      getStatus(order).toLowerCase().includes("paid")
    ).length;

    container.innerHTML = `
      <div class="report-row">
        <span>Total recorded orders</span>
        <strong>${orders.length}</strong>
      </div>

      <div class="report-row">
        <span>Total recorded order value</span>
        <strong>${money(revenue)}</strong>
      </div>

      <div class="report-row">
        <span>Average order value</span>
        <strong>${money(average)}</strong>
      </div>

      <div class="report-row">
        <span>Active products</span>
        <strong>${activeProducts}</strong>
      </div>

      <div class="report-row">
        <span>Pending orders</span>
        <strong>${pendingOrders}</strong>
      </div>

      <div class="report-row">
        <span>Orders marked paid</span>
        <strong>${paidOrders}</strong>
      </div>
    `;
  }

  // ==========================================
  // DASHBOARD RENDERING
  // ==========================================

  function renderDashboard() {
    updateProductCount();
    updateOrderCount();
    renderRecentOrders();
    renderCustomers();
    renderTopProducts();
    renderSalesChart();
    renderReports();
  }

  // ==========================================
  // MARKETING
  // ==========================================

  $("shareWhatsApp")?.addEventListener("click", () => {
    const message = encodeURIComponent(
      "Check out the latest Drubango Built Again collection!"
    );

    window.open(
      `https://wa.me/?text=${message}`,
      "_blank",
      "noopener,noreferrer"
    );
  });

  $("shareInstagram")?.addEventListener("click", () => {
    window.open(
      "https://www.instagram.com/",
      "_blank",
      "noopener,noreferrer"
    );
  });

  $("shareTikTok")?.addEventListener("click", () => {
    window.open(
      "https://www.tiktok.com/",
      "_blank",
      "noopener,noreferrer"
    );
  });

  // ==========================================
  // FORM REMINDERS
  // ==========================================

  [
    "productName",
    "productPrice",
    "productCategory",
    "productSizes",
    "productDescription"
  ].forEach(id => {
    $(id)?.addEventListener("input", () => {
      $("saveReminder").style.display = "block";
    });
  });

  // ==========================================
  // EVENT LISTENERS
  // ==========================================

  $("loginForm")?.addEventListener("submit", login);

  $("logoutBtn")?.addEventListener("click", logout);

  // ==========================================
  // AUTH INITIALIZATION
  // ==========================================

  if (db) {
    checkSession();

    db.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        currentUser = null;
        showLogin();
      }
    });

  } else {
    showLogin();

    showMessage(
      "loginMessage",
      "Supabase is not configured. Check config.js.",
      "error"
    );
  }

})();
