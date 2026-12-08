
(() => {
  "use strict";

  // ==========================================
  // DRUBANGO STORE - STOREFRONT JAVASCRIPT
  // ==========================================

  const cfg = window.DRUBANGO_CONFIG || {};

  const $ = (id) => document.getElementById(id);

  const CART_STORAGE_KEY = "drubango_store_cart";

  // ==========================================
  // SUPABASE CONNECTION
  // ==========================================

  const supabaseReady =
    window.supabase &&
    typeof cfg.SUPABASE_URL === "string" &&
    cfg.SUPABASE_URL.startsWith("https://") &&
    !cfg.SUPABASE_URL.includes("YOUR_") &&
    typeof cfg.SUPABASE_ANON_KEY === "string" &&
    cfg.SUPABASE_ANON_KEY.length > 0 &&
    !cfg.SUPABASE_ANON_KEY.includes("YOUR_");

  const db = supabaseReady
    ? window.supabase.createClient(
        cfg.SUPABASE_URL,
        cfg.SUPABASE_ANON_KEY
      )
    : null;

  // ==========================================
  // FALLBACK PRODUCTS
  // These display only if Supabase is unavailable
  // or returns an error.
  // ==========================================

  const FALLBACK_PRODUCTS = [
    {
      id: "built-again-tee",
      name: "Built Again Tee",
      category: "T-shirts",
      price: 400,
      sizes: "S, M, L, XL",
      description: "Premium cotton streetwear tee.",
      image_url: "assets/white tee1.jpeg",
      colors: [
        {
          name: "White",
          hex: "#ffffff",
          img: "assets/white tee1.jpeg"
        },
        {
          name: "Black",
          hex: "#000000",
          img: "assets/black tee.jpeg"
        }
      ]
    },
    {
      id: "puzzle-edition",
      name: "Puzzle Edition Tee",
      category: "Limited Edition",
      price: 550,
      sizes: "S, M, L, XL",
      description: "Puzzle Edition premium graphic tee.",
      image_url: "assets/black and white.jpeg"
    },
    {
      id: "red-thread",
      name: "THE RED THREAD - DRUBANGO",
      category: "Limited Edition",
      price: 700,
      sizes: "S, M, L, XL",
      description: "UNISEX",
      image_url: "assets/white tee.jpeg"
    },
    {
      id: "collective",
      name: "THE COLLECTIVE",
      category: "WHITE EDITION",
      price: 550,
      sizes: "S, M, L, XL",
      description: "",
      image_url: "assets/WW.jpeg"
    },
    {
      id: "built-again-2",
      name: "DRUBANGO - BUILT AGAIN",
      category: "PUZZLE EDITION TEE",
      price: 550,
      sizes: "S, M, L, XL",
      description: "",
      image_url: "assets/black tee.jpeg",
      colors: [
        {
          name: "Black",
          hex: "#000000",
          img: "assets/black tee.jpeg"
        },
        {
          name: "White",
          hex: "#ffffff",
          img: "assets/white tee1.jpeg"
        }
      ]
    },
    {
      id: "drubango-tee-2",
      name: "DRUBANGO",
      category: "T-SHIRTS",
      price: 550,
      sizes: "S, M, L, XL",
      description: "",
      image_url: "assets/black and white tee2.jpeg"
    },
    {
      id: "signature-edition",
      name: "Signature Edition Tee",
      category: "Limited Edition",
      price: 550,
      sizes: "S, M, L, XL",
      description: "Signature Edition graphic tee.",
      image_url: "assets/black tee2.jpeg"
    }
  ];

  // ==========================================
  // STORE STATE
  // ==========================================

  let products = [];
  let category = "all";
  let cart = loadSavedCart();

  // ==========================================
  // GENERAL HELPERS
  // ==========================================

  function money(amount) {
    return new Intl.NumberFormat("en-ZA", {
      style: "currency",
      currency: "ZAR",
      maximumFractionDigits: 0
    }).format(Number(amount) || 0);
  }

  function esc(value) {
    return String(value ?? "").replace(
      /[&<>"']/g,
      (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      })[char]
    );
  }

  function whatsappNumber() {
    return String(cfg.WHATSAPP_NUMBER || "").replace(/\D/g, "");
  }

  function toast(message) {
    const element = $("toast");

    if (!element) {
      console.log(message);
      return;
    }

    element.textContent = message;
    element.classList.add("show");

    clearTimeout(toast.timer);

    toast.timer = setTimeout(() => {
      element.classList.remove("show");
    }, 2600);
  }

  function safeListen(id, event, callback) {
    const element = $(id);

    if (element) {
      element.addEventListener(event, callback);
    }

    return element;
  }

  function openCart() {
    $("cartPanel")?.classList.add("open");
    $("cartBackdrop")?.classList.add("show");
  }

  function closeCart() {
    $("cartPanel")?.classList.remove("open");
    $("cartBackdrop")?.classList.remove("show");
  }

  // ==========================================
  // CART STORAGE
  // ==========================================

  function loadSavedCart() {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);

      if (!saved) return [];

      const parsed = JSON.parse(saved);

      if (!Array.isArray(parsed)) return [];

      return parsed.filter((item) => {
        return (
          item &&
          item.id &&
          item.name &&
          Number(item.price) >= 0 &&
          Number(item.qty) > 0
        );
      });
    } catch (error) {
      console.warn("Could not restore saved cart:", error);
      return [];
    }
  }

  function saveCart() {
    try {
      localStorage.setItem(
        CART_STORAGE_KEY,
        JSON.stringify(cart)
      );
    } catch (error) {
      console.warn("Could not save cart:", error);
    }
  }

  // ==========================================
  // PRODUCT COLOURS
  // ==========================================

  function getColors(product) {
    let colors = product.colors;

    if (typeof colors === "string") {
      try {
        colors = JSON.parse(colors);
      } catch (error) {
        colors = null;
      }
    }

    if (Array.isArray(colors) && colors.length > 0) {
      return colors.map((color) => ({
        name: color.name || "Default",
        hex: /^#[0-9a-f]{3,8}$/i.test(color.hex || "")
          ? color.hex
          : "#000000",
        img:
          color.img ||
          color.image_url ||
          product.image_url ||
          "assets/product-tee.svg"
      }));
    }

    return [
      {
        name: "Default",
        hex: "#000000",
        img: product.image_url || "assets/product-tee.svg"
      }
    ];
  }

  // ==========================================
  // PRODUCT SIZES
  // ==========================================

  function getSizes(product) {
    let sizes = product.sizes || "S, M, L, XL";

    if (Array.isArray(sizes)) {
      return sizes.map(String).map((size) => size.trim()).filter(Boolean);
    }

    return String(sizes)
      .split(",")
      .map((size) => size.trim())
      .filter(Boolean);
  }

  // ==========================================
  // AUTOMATIC PRODUCT CATEGORIES
  // ==========================================

  function getCategories() {
    const categories = new Map();

    products.forEach((product) => {
      const name = String(product.category || "").trim();

      if (!name) return;

      const key = name.toLowerCase();

      if (!categories.has(key)) {
        categories.set(key, name.toUpperCase());
      }
    });

    return [...categories.entries()];
  }

  // ==========================================
  // RENDER CATEGORY FILTERS
  // ==========================================

  function renderFilters() {
    const container = $("filters");

    if (!container) return;

    const categories = getCategories();
    const active = String(category).toLowerCase();

    let html = `
      <button
        type="button"
        class="filter ${active === "all" ? "active" : ""}"
        data-category="all"
      >
        All pieces
      </button>
    `;

    html += categories.map(([key, name]) => `
      <button
        type="button"
        class="filter ${key === active ? "active" : ""}"
        data-category="${esc(key)}"
      >
        ${esc(name)}
      </button>
    `).join("");

    container.innerHTML = html;
  }

  // ==========================================
  // RENDER PRODUCTS
  // ==========================================

  function renderProducts() {
    const grid = $("productGrid");

    if (!grid) return;

    renderFilters();

    const search = $("searchInput")?.value
      ?.trim()
      .toLowerCase() || "";

    const activeCategory = String(category).toLowerCase();

    const visibleProducts = products.filter((product) => {
      const productCategory = String(
        product.category || ""
      ).toLowerCase();

      const matchesCategory =
        activeCategory === "all" ||
        productCategory === activeCategory;

      const searchText = [
        product.name,
        product.category,
        product.description
      ].join(" ").toLowerCase();

      return (
        matchesCategory &&
        searchText.includes(search)
      );
    });

    if (!visibleProducts.length) {
      grid.innerHTML = `
        <div class="empty">
          No products found.
        </div>
      `;
      return;
    }

    grid.innerHTML = visibleProducts.map((product) => {
      const sizes = getSizes(product);
      const colors = getColors(product);
      const firstColor = colors[0];
      const hasColors = colors.length > 1;

      const colorHTML = hasColors
        ? `
          <div class="color-picker">
            <span>
              Colour:
              <b class="selected-color-name">
                ${esc(firstColor.name)}
              </b>
            </span>

            <div class="color-swatches">
              ${colors.map((color, index) => `
                <button
                  type="button"
                  class="swatch ${index === 0 ? "active" : ""}"
                  data-color="${esc(color.name)}"
                  data-img="${esc(color.img)}"
                  style="background:${esc(color.hex)}"
                  aria-label="${esc(color.name)}"
                  title="${esc(color.name)}"
                ></button>
              `).join("")}
            </div>
          </div>
        `
        : "";

      return `
        <article
          class="product-card"
          data-selected-color="${esc(firstColor.name)}"
          data-selected-img="${esc(firstColor.img)}"
        >
          <div class="product-image">
            <img
              class="product-main-img"
              src="${esc(firstColor.img)}"
              alt="${esc(product.name)}"
              loading="lazy"
            >

            <span>${esc(product.category || "Collection")}</span>
          </div>

          <div class="product-info">
            <div>
              <h3>${esc(product.name)}</h3>
              <p>${esc(product.description || "")}</p>
            </div>

            <strong>${money(product.price)}</strong>
          </div>

          ${colorHTML}

          <div class="product-controls">
            <label>
              Size

              <select class="size-choice">
                ${sizes.map((size) => `
                  <option value="${esc(size)}">
                    ${esc(size)}
                  </option>
                `).join("")}

                <option value="One size">One size</option>
              </select>
            </label>

            <label>
              Qty

              <input
                class="qty-choice"
                type="number"
                min="1"
                max="20"
                value="1"
              >
            </label>
          </div>

          <button
            type="button"
            class="order-btn add-cart"
            data-id="${esc(product.id)}"
          >
            Add to cart <span>＋</span>
          </button>
        </article>
      `;
    }).join("");
  }

  // ==========================================
  // ADD PRODUCT TO CART
  // ==========================================

  function addToCart(product, size, quantity, color, image) {
    const existing = cart.find((item) => (
      String(item.id) === String(product.id) &&
      item.size === size &&
      item.color === color
    ));

    if (existing) {
      existing.qty = Math.min(
        20,
        existing.qty + quantity
      );
    } else {
      cart.push({
        id: product.id,
        name: product.name,
        price: Number(product.price) || 0,
        size,
        qty: quantity,
        color,
        image_url:
          image ||
          product.image_url ||
          "assets/product-tee.svg"
      });
    }

    saveCart();
    renderCart();

    toast(
      "Added to your cart" +
      (color !== "Default" ? " - " + color : "") +
      "."
    );
  }

  // ==========================================
  // RENDER CART
  // ==========================================

  function renderCart() {
    const count = $("cartCount");
    const totalElement = $("cartTotal");
    const itemsElement = $("cartItems");

    const totalQuantity = cart.reduce(
      (sum, item) => sum + item.qty,
      0
    );

    const totalPrice = cart.reduce(
      (sum, item) => sum + item.price * item.qty,
      0
    );

    if (count) {
      count.textContent = totalQuantity;
    }

    if (totalElement) {
      totalElement.textContent = money(totalPrice);
    }

    if (!itemsElement) return;

    if (!cart.length) {
      itemsElement.innerHTML = `
        <div class="cart-empty">
          Your cart is empty.
        </div>
      `;
      return;
    }

    itemsElement.innerHTML = cart.map((item, index) => `
      <div class="cart-row">
        <img
          src="${esc(item.image_url)}"
          alt="${esc(item.name)}"
          loading="lazy"
        >

        <div class="cart-row-info">
          <b>${esc(item.name)}</b>

          <small>
            ${
              item.color && item.color !== "Default"
                ? `Colour: ${esc(item.color)} · `
                : ""
            }
            Size: ${esc(item.size)} ·
            ${money(item.price)} each
          </small>

          <div class="cart-row-actions">
            <button
              type="button"
              data-dec="${index}"
              aria-label="Decrease quantity"
            >−</button>

            <span>${item.qty}</span>

            <button
              type="button"
              data-inc="${index}"
              aria-label="Increase quantity"
            >＋</button>

            <button
              type="button"
              class="remove-item"
              data-remove="${index}"
            >
              Remove
            </button>
          </div>
        </div>

        <strong>
          ${money(item.price * item.qty)}
        </strong>
      </div>
    `).join("");
  }

  // ==========================================
  // PRODUCT GRID EVENTS
  // ==========================================

  safeListen("productGrid", "click", (event) => {
    const swatch = event.target.closest(".swatch");

    // Change product colour
    if (swatch) {
      const card = swatch.closest(".product-card");

      if (!card) return;

      const image = card.querySelector(".product-main-img");
      const colorName = card.querySelector(".selected-color-name");

      if (image) {
        image.src = swatch.dataset.img;
      }

      if (colorName) {
        colorName.textContent = swatch.dataset.color;
      }

      card.dataset.selectedColor = swatch.dataset.color;
      card.dataset.selectedImg = swatch.dataset.img;

      card.querySelectorAll(".swatch").forEach((button) => {
        button.classList.remove("active");
      });

      swatch.classList.add("active");

      return;
    }

    // Add product to cart
    const button = event.target.closest(".add-cart");

    if (!button) return;

    const card = button.closest(".product-card");

    if (!card) return;

    const product = products.find(
      (item) => String(item.id) === button.dataset.id
    );

    if (!product) {
      toast("Product could not be found.");
      return;
    }

    const size =
      card.querySelector(".size-choice")?.value ||
      "One size";

    const quantityInput = card.querySelector(".qty-choice");

    const quantity = Math.max(
      1,
      Math.min(
        20,
        parseInt(quantityInput?.value, 10) || 1
      )
    );

    const color =
      card.dataset.selectedColor ||
      getColors(product)[0].name;

    const image =
      card.dataset.selectedImg ||
      getColors(product)[0].img;

    addToCart(product, size, quantity, color, image);
  });

  // ==========================================
  // CATEGORY FILTER EVENTS
  // ==========================================

  safeListen("filters", "click", (event) => {
    const button = event.target.closest("[data-category]");

    if (!button) return;

    category = button.dataset.category;

    renderProducts();
  });

  // ==========================================
  // SEARCH
  // ==========================================

  safeListen("searchInput", "input", () => {
    renderProducts();
  });

  // ==========================================
  // CART QUANTITY AND REMOVE EVENTS
  // ==========================================

  safeListen("cartItems", "click", (event) => {
    const decrease = event.target.closest("[data-dec]");
    const increase = event.target.closest("[data-inc]");
    const remove = event.target.closest("[data-remove]");

    if (decrease) {
      const index = Number(decrease.dataset.dec);

      if (cart[index]) {
        cart[index].qty = Math.max(
          1,
          cart[index].qty - 1
        );
      }
    }

    if (increase) {
      const index = Number(increase.dataset.inc);

      if (cart[index]) {
        cart[index].qty = Math.min(
          20,
          cart[index].qty + 1
        );
      }
    }

    if (remove) {
      const index = Number(remove.dataset.remove);

      if (cart[index]) {
        cart.splice(index, 1);
      }
    }

    saveCart();
    renderCart();
  });

  // ==========================================
  // CART OPEN AND CLOSE
  // ==========================================

  safeListen("cartOpen", "click", openCart);
  safeListen("cartClose", "click", closeCart);
  safeListen("cartBackdrop", "click", closeCart);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeCart();
    }
  });

  // ==========================================
  // WHATSAPP CHECKOUT
  // ==========================================

  safeListen("checkoutWhatsApp", "click", () => {
    if (!cart.length) {
      toast("Your cart is empty.");
      return;
    }

    const number = whatsappNumber();

    if (!number) {
      toast("WhatsApp number is not configured.");
      return;
    }

    const total = cart.reduce(
      (sum, item) => sum + item.price * item.qty,
      0
    );

    const orderLines = cart.map((item, index) => {
      return (
        `${index + 1}. ${item.name}` +
        (
          item.color && item.color !== "Default"
            ? ` | Colour: ${item.color}`
            : ""
        ) +
        ` | Size: ${item.size}` +
        ` | Qty: ${item.qty}` +
        ` | ${money(item.price * item.qty)}`
      );
    });

    const message = `
Hi Drubango Built Again!

I would like to place this order:

${orderLines.join("\n")}

Order total: ${money(total)}

I will pay to:

Capitec Bank
Account name: DRUBANGO
Account number: 2625165630
Reference: My name + Tee

I will send proof of payment here on WhatsApp.

Name:
    `.trim();

    const url =
      `https://wa.me/${number}?text=${encodeURIComponent(message)}`;

    window.open(url, "_blank", "noopener,noreferrer");
  });

  // ==========================================
  // MOBILE NAVIGATION
  // ==========================================

  safeListen("menuToggle", "click", () => {
    const nav = $("nav");
    const toggle = $("menuToggle");

    if (!nav || !toggle) return;

    const opened = nav.classList.toggle("open");

    toggle.setAttribute(
      "aria-expanded",
      String(opened)
    );
  });

  // Close mobile menu after choosing a link
  document.querySelectorAll("#nav a").forEach((link) => {
    link.addEventListener("click", () => {
      $("nav")?.classList.remove("open");
      $("menuToggle")?.setAttribute("aria-expanded", "false");
    });
  });

  // ==========================================
  // CONTACT WHATSAPP LINKS
  // ==========================================

  const number = whatsappNumber();

  if ($("contactLink") && number) {
    $("contactLink").href =
      `https://wa.me/${number}?text=` +
      encodeURIComponent(
        "Hi Drubango Built Again! I have an enquiry."
      );
  }

  if ($("preorderLink") && number) {
    $("preorderLink").href =
      `https://wa.me/${number}?text=` +
      encodeURIComponent(
        "Hi Drubango! I want to pre-order. " +
        "I will pay to Capitec - DRUBANGO - 2625165630 " +
        "and send proof here."
      );
  }

  // ==========================================
  // FOOTER YEAR
  // ==========================================

  if ($("year")) {
    $("year").textContent = new Date().getFullYear();
  }

  // ==========================================
  // LOAD PRODUCTS FROM SUPABASE
  // ==========================================

  async function loadProducts() {
    if (db) {
      try {
        const { data, error } = await db
          .from("products")
          .select("*");

        if (error) {
          throw error;
        }

        if (Array.isArray(data)) {
          // Do not show products marked inactive.
          // An empty Supabase result stays empty.
          products = data
            .filter((product) => product.is_active !== false)
            .sort((a, b) => {
              return (
                new Date(b.created_at || 0) -
                new Date(a.created_at || 0)
              );
            });

          renderProducts();
          return;
        }
      } catch (error) {
        console.error(
          "Supabase product loading failed:",
          error
        );

        toast("Could not load online products. Showing backup products.");
      }
    }

    // Use backup products only when Supabase is
    // not configured or the request fails.
    products = FALLBACK_PRODUCTS;

    renderProducts();
  }

  // ==========================================
  // START STORE
  // ==========================================

  renderCart();
  loadProducts();

})();
