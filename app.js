let products = [
  { id: "sunflower-oil", name: "Refined Sunflower Oil", size: "500 ml", image_url: "assets/IMG-20250704-WA0018.jpg", category: "Cooking oils" },
  { id: "gingelly-oil", name: "Gingelly Oil", size: "500 ml", image_url: "assets/DGP02017 copy.jpg", category: "Cooking oils" },
  { id: "coconut-oil", name: "Coconut Oil", size: "500 ml", image_url: "assets/Copy of DGP01977 copy.jpg", category: "Cooking oils" },
  { id: "pooja-oil", name: "Pancha Shika Pooja Special Oil", size: "500 ml", image_url: "assets/IMG_20251022_090654.jpg", category: "Pooja oils" },
  { id: "mango-pickle-250", name: "Mango Pickle", size: "250 g", image_url: "assets/NITYAM-MANGO-PICKLE-250GMS.png", category: "Pickles" },
  { id: "mango-pickle-500", name: "Mango Pickle", size: "500 g", image_url: "assets/NITYAM-MONGO-PICKLE-500GMS.png", category: "Pickles" },
  { id: "lemon-pickle-250", name: "Lemon Pickle", size: "250 g", image_url: "assets/NITYAM-LEMON-PICKLE-250GMS_c4ff13f3-9e43-4440-8921-131aab546188.png", category: "Pickles" },
  { id: "lemon-pickle-500", name: "Lemon Pickle", size: "500 g", image_url: "assets/NITYAM-LEMON-PICKLE-500GMS.png", category: "Pickles" },
  { id: "chilli-pickle-250", name: "Red Chilli Pickle", size: "250 g", image_url: "assets/NITYAM-RED-CHILLI-PICKLE-250GMS.png", category: "Pickles" },
  { id: "chilli-pickle-500", name: "Red Chilli Pickle", size: "500 g", image_url: "assets/NITYAM-RED-CHILLI-PICKLE-500GMS.png", category: "Pickles" },
  { id: "tomato-pickle-250", name: "Tomato Pickle", size: "250 g", image_url: "assets/NITYAM-TOMATO-PICKLE-250GMS.png", category: "Pickles" },
  { id: "tomato-pickle-500", name: "Tomato Pickle", size: "500 g", image_url: "assets/NITYAM-TOMATO-PICKLE-500GMS.png", category: "Pickles" }
];
let cart = [];
const db = window.db;
const BUSINESS = window.BUSINESS;

const escapeText = value => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;",
  '"': "&quot;", "'": "&#39;"
})[c]);

function showStoreNotice(message) {
  const notice = document.getElementById("storeNotice");
  if (notice) notice.textContent = message;
}

function getProductHighlights(product) {
  const category = String(product.category || "").toLowerCase();
  const use = category.includes("pooja")
    ? "For pooja and daily rituals"
    : category.includes("pickle")
      ? "Serve alongside everyday meals"
      : category.includes("oil")
        ? "For everyday cooking"
        : "";

  return [
    use,
    product.size ? `Pack size: ${product.size}` : ""
  ].filter(Boolean);
}

function getBuyNowUrl(product) {
  const name = String(product.name || "").trim();
  const size = String(product.size || "").trim();
  const productName = size && !name.toLowerCase().includes(size.toLowerCase())
    ? `${name} (${size})`
    : name;
  const message = `Hello, I'd like to order ${productName}. Please confirm today's price and availability.`;
  return `https://wa.me/${BUSINESS.whatsapp}?text=${encodeURIComponent(message)}`;
}

async function loadProducts() {
  if (!window.SUPABASE_CONFIGURED) {
    showStoreNotice("Live prices and stock are not connected yet. Add products to your cart and ask us for today's price on WhatsApp.");
    renderProducts();
    return;
  }

  const { data, error } = await db
    .from("products")
    .select("*")
    .eq("active", true)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Could not load the live product catalog:", error);
    showStoreNotice("Live products are temporarily unavailable. You can still browse our collection and order on WhatsApp.");
    renderProducts();
    return;
  }

  products = data || [];
  if (!products.length) {
    showStoreNotice("Our online catalog is being updated. Please contact us on WhatsApp to order.");
  }
  renderProducts();
}

function renderProducts() {
  const grid = document.getElementById("productGrid");
  if (!products.length) {
    grid.innerHTML = '<p class="empty-state">Please contact us on WhatsApp for today\'s product selection.</p>';
    return;
  }

  grid.onclick = event => {
    const button = event.target.closest("[data-add-item]");
    if (button) addItem(button.dataset.addItem);
  };
  grid.innerHTML = products.map(p => {
    const hasPrice = Number.isFinite(Number(p.price)) && p.price !== null && p.price !== "";
    const hasDiscount = hasPrice &&
      Number(p.original_price) > Number(p.price) &&
      Number(p.discount_percent) > 0;
    const price = hasDiscount
      ? `<div class="product-pricing">
          <span class="original-price">MRP <s>₹${Number(p.original_price).toFixed(2)}</s></span>
          <strong class="product-price">₹${Number(p.price).toFixed(2)}</strong>
          <span class="discount-badge">${Number(p.discount_percent)}% OFF</span>
        </div>`
      : hasPrice
        ? `<div class="product-price">₹${Number(p.price).toFixed(2)}</div>`
        : '<div class="product-price price-on-request">Price on request</div>';
    return `
      <article class="product-card">
        <div class="product-image">
          <img src="${escapeText(p.image_url || "assets/IMG-20250704-WA0018.jpg")}"
               alt="${escapeText(p.name)}" loading="lazy">
        </div>
        <div class="product-details">
          <p class="product-category">${escapeText(p.category || p.size || "Nityam")}</p>
          <h3>${escapeText(p.name)}</h3>
          ${p.description ? `<p class="product-description">${escapeText(p.description)}</p>` : ""}
          <ul class="product-features" aria-label="Product highlights">
            ${getProductHighlights(p).map(feature => `<li>${escapeText(feature)}</li>`).join("")}
          </ul>
          ${price}
          <div class="product-actions">
            <button type="button" data-add-item="${escapeText(p.id)}">ADD TO CART +</button>
            <a class="gold-button buy-now-button"
               href="${escapeText(getBuyNowUrl(p))}"
               target="_blank" rel="noopener noreferrer"
               aria-label="Buy ${escapeText(p.name)} now on WhatsApp">BUY NOW</a>
          </div>
        </div>
      </article>
    `;
  }).join("");
}

function addItem(id) {
  const product = products.find(p => String(p.id) === String(id));
  if (!product) return;

  const existing = cart.find(item => String(item.id) === String(id));
  if (existing) existing.quantity++;
  else cart.push({ ...product, quantity: 1 });
  renderCart();
}

function renderCart() {
  const count = cart.reduce((sum, item) => sum + item.quantity, 0);
  const hasUnknownPrice = cart.some(item =>
    item.price === null || item.price === undefined || item.price === ""
  );
  const total = cart.reduce((sum, item) =>
    sum + (Number(item.price) || 0) * item.quantity, 0
  );

  document.getElementById("cartCount").textContent = count;
  document.getElementById("cartTotal").textContent =
    hasUnknownPrice ? "Price to be confirmed on WhatsApp" : `₹${total.toFixed(2)}`;
  const cartItems = document.getElementById("cartItems");
  cartItems.onclick = event => {
    const button = event.target.closest("[data-remove-item]");
    if (button) removeItem(button.dataset.removeItem);
  };
  cartItems.innerHTML = cart.length
    ? cart.map(item => `
      <div class="cart-item">
        <span>${escapeText(item.name)}${item.size ? ` (${escapeText(item.size)})` : ""} × ${item.quantity}</span>
        <button type="button" data-remove-item="${escapeText(item.id)}">Remove</button>
      </div>
    `).join("")
    : '<p class="empty-state">Your cart is empty.</p>';
}

function removeItem(id) {
  cart = cart.filter(item => String(item.id) !== String(id));
  renderCart();
}

function showCart() {
  const confirmation = document.getElementById("orderConfirmation");
  if (!confirmation.hidden) {
    confirmation.hidden = true;
    document.getElementById("cartHeading").textContent = "Your Cart";
    document.getElementById("checkoutForm").hidden = false;
    document.getElementById("cartItems").hidden = false;
    document.getElementById("cartTotal").parentElement.hidden = false;
  }
  document.getElementById("cartModal").style.display = "block";
  document.getElementById("cartModal").setAttribute("aria-hidden", "false");
}

function hideCart() {
  document.getElementById("cartModal").style.display = "none";
  document.getElementById("cartModal").setAttribute("aria-hidden", "true");
}

async function checkout(event) {
  event.preventDefault();
  if (!cart.length) {
    alert("Your cart is empty.");
    return;
  }

  const form = document.getElementById("checkoutForm");
  if (!form.reportValidity()) return;

  const paymentMethod = form.elements.paymentMethod.value;
  const customer = document.getElementById("customerName").value.trim();
  const phone = document.getElementById("customerPhone").value.trim();
  const address = document.getElementById("deliveryAddress").value.trim();
  const paymentLabel = paymentMethod === "upi" ? "Online payment via UPI" : "Cash on delivery";
  const items = cart.map(item => ({
    product_id: item.id,
    name: item.name,
    quantity: item.quantity,
    unit_price: Number(item.price) || 0
  }));
  let orderNumber = "";
  let orderTotal = items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);

  if (window.SUPABASE_CONFIGURED) {
    const { data, error } = await db.rpc("place_customer_order", {
      customer_name: customer,
      customer_phone: phone,
      customer_address: address,
      order_items: items,
      p_payment_method: paymentMethod
    });

    if (error) {
      console.error("Could not save the order to Supabase:", error);
      if (!confirm("We couldn't save this order online. Send the order details to WhatsApp instead?")) return;
    } else {
      const order = Array.isArray(data) ? data[0] : data;
      if (!order || !order.order_number) {
        alert("The order response was incomplete. Please contact us on WhatsApp before retrying.");
        return;
      }
      orderNumber = order.order_number;
      const savedTotal = Number(order.total);
      if (Number.isFinite(savedTotal)) orderTotal = savedTotal;
      else alert("The order was saved, but its total could not be read. Please confirm the amount with us on WhatsApp.");
    }
  }

  const message =
    `ORDER - ${BUSINESS.name}\n` +
    (orderNumber ? `Order: ${orderNumber}\n` : "") +
    `Customer: ${customer}\nPhone: ${phone}\nAddress: ${address}\n` +
    `Payment: ${paymentLabel}\n` +
    cart.map(item =>
      `${item.name}${item.size ? ` (${item.size})` : ""} x ${item.quantity}` +
      (item.price !== null && item.price !== undefined && item.price !== ""
        ? ` = ₹${(Number(item.price) * item.quantity).toFixed(2)}`
        : "")
    ).join("\n") +
    (cart.every(item => item.price !== null && item.price !== undefined && item.price !== "")
      ? `\nTOTAL: ₹${orderTotal.toFixed(2)}`
      : "\nPlease confirm today's price and availability.") +
    "\nPlease share delivery details.";

  const whatsappUrl = `https://wa.me/${BUSINESS.whatsapp}?text=${encodeURIComponent(message)}`;
  document.getElementById("orderWhatsAppLink").href = whatsappUrl;
  document.getElementById("orderConfirmationMessage").textContent = orderNumber
    ? `Order ${orderNumber} has been saved. Send the details on WhatsApp to confirm delivery.`
    : "Your order details are ready. Send them on WhatsApp to complete your order.";
  document.getElementById("orderConfirmation").hidden = false;
  document.getElementById("cartHeading").textContent = "Order confirmation";
  form.hidden = true;
  document.getElementById("cartItems").hidden = true;
  document.getElementById("cartTotal").parentElement.hidden = true;
  cart = [];
  renderCart();
  form.reset();
  document.getElementById("upiPayment").hidden = true;
}

document.getElementById("checkoutForm").addEventListener("submit", checkout);
document.querySelectorAll('input[name="paymentMethod"]').forEach(input => {
  input.addEventListener("change", event => {
    document.getElementById("upiPayment").hidden = event.target.value !== "upi";
  });
});

document.getElementById("year").textContent = new Date().getFullYear();
renderCart();
loadProducts();
