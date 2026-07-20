const state = {
  products: [],
  category: "All",
  concern: "All",
  price: "All",
  search: "",
  bestOnly: false,
  newOnly: false,
  sort: "featured",
  cart: loadCart()
};

const els = {
  grid: document.querySelector("#productGrid"),
  count: document.querySelector("#productCount"),
  empty: document.querySelector("#emptyState"),
  concern: document.querySelector("#concernFilter"),
  price: document.querySelector("#priceFilter"),
  search: document.querySelector("#searchInput"),
  best: document.querySelector("#bestFilter"),
  newer: document.querySelector("#newFilter"),
  sort: document.querySelector("#sortSelect"),
  cartCount: document.querySelector("#cartCount"),
  cartOpen: document.querySelector("#cartOpen"),
  cartClose: document.querySelector("#cartClose"),
  cartDrawer: document.querySelector("#cartDrawer"),
  overlay: document.querySelector("#overlay"),
  cartItems: document.querySelector("#cartItems"),
  cartSubtotal: document.querySelector("#cartSubtotal"),
  cartDiscount: document.querySelector("#cartDiscount"),
  cartShipping: document.querySelector("#cartShipping"),
  cartTotal: document.querySelector("#cartTotal"),
  checkout: document.querySelector("#checkoutForm"),
  message: document.querySelector("#formMessage"),
  dialog: document.querySelector("#productDialog"),
  dialogContent: document.querySelector("#dialogContent"),
  dialogClose: document.querySelector("#dialogClose")
};

const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0
});

function loadCart() {
  try {
    const parsed = JSON.parse(localStorage.getItem("loom-cart") || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function money(value) {
  return rupees.format(value).replace("₹", "Rs ");
}

function saveCart() {
  localStorage.setItem("loom-cart", JSON.stringify(state.cart));
}

function getCartItems() {
  return Object.entries(state.cart)
    .map(([slug, quantity]) => {
      const product = state.products.find(item => item.slug === slug);
      return product ? { ...product, quantity } : null;
    })
    .filter(Boolean);
}

function cartTotals() {
  const subtotal = getCartItems().reduce((sum, item) => sum + item.price * item.quantity, 0);
  const discount = subtotal >= 1999 ? 150 : 0;
  const shipping = subtotal === 0 || subtotal >= 899 ? 0 : 79;
  return { subtotal, discount, shipping, total: Math.max(subtotal - discount + shipping, 0) };
}

function addToCart(slug, quantity = 1) {
  const product = state.products.find(item => item.slug === slug);
  if (!product) return;
  state.cart[slug] = Math.min((state.cart[slug] || 0) + quantity, 10);
  saveCart();
  renderCart();
  openCart();
}

function setQuantity(slug, quantity) {
  if (quantity <= 0) {
    delete state.cart[slug];
  } else {
    state.cart[slug] = Math.min(quantity, 10);
  }
  saveCart();
  renderCart();
}

function filteredProducts() {
  let products = [...state.products];
  const query = state.search.trim().toLowerCase();

  if (state.category !== "All") {
    products = products.filter(item => item.category === state.category);
  }
  if (state.concern !== "All") {
    products = products.filter(item => item.concern === state.concern);
  }
  if (state.price !== "All") {
    const [min, max] = state.price.split("-").map(Number);
    products = products.filter(item => item.price >= min && item.price <= max);
  }
  if (state.bestOnly) {
    products = products.filter(item => item.badge === "Bestseller" || item.rating >= 4.7);
  }
  if (state.newOnly) {
    products = products.filter(item => item.badge === "New");
  }
  if (query) {
    products = products.filter(item => {
      const haystack = [
        item.name,
        item.category,
        item.concern,
        item.skin,
        item.description,
        ...item.ingredients,
        ...item.tags
      ].join(" ").toLowerCase();
      return haystack.includes(query);
    });
  }

  if (state.sort === "price-low") {
    products.sort((a, b) => a.price - b.price);
  } else if (state.sort === "price-high") {
    products.sort((a, b) => b.price - a.price);
  } else if (state.sort === "rating") {
    products.sort((a, b) => b.rating - a.rating);
  }

  return products;
}

function renderProducts() {
  const products = filteredProducts();
  els.count.textContent = `${products.length} product${products.length === 1 ? "" : "s"} ready`;
  els.empty.hidden = products.length !== 0;
  els.grid.innerHTML = products.map(product => `
    <article class="product-card">
      <div class="product-media">
        <span class="badge">${escapeHtml(product.badge)}</span>
        <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" loading="lazy">
      </div>
      <div class="product-info">
        <div class="product-meta">
          <span>${escapeHtml(product.category)}</span>
          <span>${escapeHtml(product.size)}</span>
        </div>
        <h3>${escapeHtml(product.name)}</h3>
        <p class="product-desc">${escapeHtml(product.description)}</p>
        <div class="rating-row">
          <span>${escapeHtml(product.rating)} stars</span>
          <span>${product.reviews.toLocaleString("en-IN")} reviews</span>
        </div>
        <div class="price-row">
          <strong>${money(product.price)}</strong>
          <s>${money(product.mrp)}</s>
        </div>
        <div class="card-actions">
          <button class="quick-add" type="button" data-add="${escapeHtml(product.slug)}">Add to bag</button>
          <button class="details" type="button" data-details="${escapeHtml(product.slug)}" aria-label="View ${escapeHtml(product.name)} details">i</button>
        </div>
      </div>
    </article>
  `).join("");
}

function renderCart() {
  const items = getCartItems();
  const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const totals = cartTotals();

  els.cartCount.textContent = totalQuantity;
  els.cartSubtotal.textContent = money(totals.subtotal);
  els.cartDiscount.textContent = money(totals.discount);
  els.cartShipping.textContent = totals.shipping === 0 ? "Free" : money(totals.shipping);
  els.cartTotal.textContent = money(totals.total);
  els.checkout.querySelector(".checkout-button").disabled = items.length === 0;

  if (!items.length) {
    els.cartItems.innerHTML = '<p class="cart-empty">Your Loom bag is waiting for a first glow pick.</p>';
    return;
  }

  els.cartItems.innerHTML = items.map(item => `
    <article class="cart-item">
      <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}">
      <div>
        <h3>${escapeHtml(item.name)}</h3>
        <p>${money(item.price)} each</p>
        <div class="qty-row">
          <button type="button" data-dec="${escapeHtml(item.slug)}" aria-label="Decrease ${escapeHtml(item.name)}">-</button>
          <strong>${item.quantity}</strong>
          <button type="button" data-inc="${escapeHtml(item.slug)}" aria-label="Increase ${escapeHtml(item.name)}">+</button>
          <button class="remove-btn" type="button" data-remove="${escapeHtml(item.slug)}">Remove</button>
        </div>
      </div>
    </article>
  `).join("");
}

function openCart() {
  els.cartDrawer.classList.add("open");
  els.cartDrawer.setAttribute("aria-hidden", "false");
  els.overlay.hidden = false;
  document.body.classList.add("drawer-open");
}

function closeCart() {
  els.cartDrawer.classList.remove("open");
  els.cartDrawer.setAttribute("aria-hidden", "true");
  els.overlay.hidden = true;
  document.body.classList.remove("drawer-open");
}

function showProduct(slug) {
  const product = state.products.find(item => item.slug === slug);
  if (!product) return;

  els.dialogContent.innerHTML = `
    <article class="dialog-product">
      <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}">
      <div class="dialog-copy">
        <p class="eyebrow">${escapeHtml(product.category)} for ${escapeHtml(product.concern)}</p>
        <h2>${escapeHtml(product.name)}</h2>
        <p>${escapeHtml(product.description)}</p>
        <div class="price-row">
          <strong>${money(product.price)}</strong>
          <s>${money(product.mrp)}</s>
        </div>
        <ul class="ingredient-list">
          ${product.ingredients.map(item => `<li>${escapeHtml(item)}</li>`).join("")}
        </ul>
        <p><strong>Best for:</strong> ${escapeHtml(product.skin)}</p>
        <p><strong>How to use:</strong> ${escapeHtml(product.routine)}</p>
        <button class="primary-button" type="button" data-add="${escapeHtml(product.slug)}">Add to bag</button>
      </div>
    </article>
  `;
  els.dialog.showModal();
}

function setupFilters() {
  const concerns = [...new Set(state.products.map(product => product.concern))].sort();
  els.concern.insertAdjacentHTML(
    "beforeend",
    concerns.map(concern => `<option value="${escapeHtml(concern)}">${escapeHtml(concern)}</option>`).join("")
  );

  document.querySelectorAll(".category-pill").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".category-pill").forEach(pill => pill.classList.remove("active"));
      button.classList.add("active");
      state.category = button.dataset.category;
      renderProducts();
    });
  });

  els.search.addEventListener("input", event => {
    state.search = event.target.value;
    renderProducts();
  });
  els.concern.addEventListener("change", event => {
    state.concern = event.target.value;
    renderProducts();
  });
  els.price.addEventListener("change", event => {
    state.price = event.target.value;
    renderProducts();
  });
  els.best.addEventListener("change", event => {
    state.bestOnly = event.target.checked;
    renderProducts();
  });
  els.newer.addEventListener("change", event => {
    state.newOnly = event.target.checked;
    renderProducts();
  });
  els.sort.addEventListener("change", event => {
    state.sort = event.target.value;
    renderProducts();
  });
}

function setupEvents() {
  document.body.addEventListener("click", event => {
    const add = event.target.closest("[data-add]");
    const details = event.target.closest("[data-details]");
    const inc = event.target.closest("[data-inc]");
    const dec = event.target.closest("[data-dec]");
    const remove = event.target.closest("[data-remove]");

    if (add) addToCart(add.dataset.add);
    if (details) showProduct(details.dataset.details);
    if (inc) setQuantity(inc.dataset.inc, (state.cart[inc.dataset.inc] || 0) + 1);
    if (dec) setQuantity(dec.dataset.dec, (state.cart[dec.dataset.dec] || 0) - 1);
    if (remove) setQuantity(remove.dataset.remove, 0);
  });

  els.cartOpen.addEventListener("click", openCart);
  els.cartClose.addEventListener("click", closeCart);
  els.overlay.addEventListener("click", closeCart);
  els.dialogClose.addEventListener("click", () => els.dialog.close());

  document.querySelector("#searchToggle").addEventListener("click", () => {
    document.querySelector("#shop").scrollIntoView({ behavior: "smooth", block: "start" });
    els.search.focus({ preventScroll: true });
  });

  document.querySelector("#routineAdd").addEventListener("click", () => {
    ["dew-reset-gel-cleanser", "cloud-quench-hyaluronic-serum", "barrier-bloom-ceramide-cream", "sunveil-mineral-spf-50"]
      .forEach(slug => {
        state.cart[slug] = (state.cart[slug] || 0) + 1;
      });
    saveCart();
    renderCart();
    openCart();
  });

  document.querySelector("#newsletterForm").addEventListener("submit", event => {
    event.preventDefault();
    event.currentTarget.reset();
  });

  els.checkout.addEventListener("submit", async event => {
    event.preventDefault();
    els.message.classList.remove("error");
    if (!getCartItems().length) {
      els.message.classList.add("error");
      els.message.textContent = "Add at least one product before checkout.";
      return;
    }
    els.message.textContent = "Placing demo order...";
    els.checkout.querySelector(".checkout-button").disabled = true;

    const formData = new FormData(els.checkout);
    const payload = Object.fromEntries(formData.entries());
    payload.items = getCartItems().map(item => ({ slug: item.slug, quantity: item.quantity }));

    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok) {
        const firstError = Object.values(result.errors || {})[0] || "Check the form and try again.";
        els.message.classList.add("error");
        els.message.textContent = firstError;
        renderCart();
        return;
      }
      state.cart = {};
      saveCart();
      renderCart();
      els.checkout.reset();
      els.message.textContent = `${result.order_id} confirmed. ${result.message}`;
    } catch (error) {
      els.message.classList.add("error");
      els.message.textContent = "Could not place the demo order right now.";
      renderCart();
    }
  });

  window.addEventListener("keydown", event => {
    if (event.key === "Escape") closeCart();
  });
}

async function init() {
  try {
    const response = await fetch("/api/products");
    if (!response.ok) throw new Error("Could not load products");
    state.products = await response.json();
    setupFilters();
    setupEvents();
    renderProducts();
    renderCart();
  } catch {
    els.count.textContent = "Products could not be loaded";
    els.empty.hidden = false;
    els.empty.textContent = "Refresh the page or restart the Loom Python server.";
  }
}

init();
