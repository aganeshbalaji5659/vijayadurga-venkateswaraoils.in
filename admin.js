
const status = document.getElementById("status");
const db = window.db;
let editingProductId = null;
let knownOrderIds = new Set();
let ordersLoaded = false;

async function checkAdmin() {
  if (!window.SUPABASE_CONFIGURED) {
    status.textContent = "Admin access is unavailable until Supabase is configured in config.js.";
    document.getElementById("loginForm").hidden = true;
    return;
  }

  const { data: { user } } = await db.auth.getUser();
  if (!user) return;

  const { data: profile, error } = await db
    .from("admin_users")
    .select("display_name")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    status.textContent = "Could not verify admin access. Check the Supabase admin_users table.";
    console.error("Could not verify admin profile:", error);
    return;
  }

  if (profile) {
    document.getElementById("loginForm").hidden = true;
    document.getElementById("dashboard").hidden = false;
    await refreshDashboard();
  }
}

document.getElementById("loginForm").onsubmit = async e => {
  e.preventDefault();

  const username = document.getElementById("username").value.trim().toLowerCase();
  if (username !== window.BUSINESS.adminUsername) {
    status.textContent = "Invalid login details.";
    return;
  }

  const { error } = await db.auth.signInWithPassword({
    email: window.BUSINESS.adminLoginEmail,
    password: document.getElementById("password").value
  });

  if (error) {
    status.textContent = "Invalid login details.";
    return;
  }

  await checkAdmin();

  if (document.getElementById("dashboard").hidden) {
    await db.auth.signOut();
    status.textContent = "This account is not an authorized administrator.";
  }
};

async function refreshDashboard() {
  const { data: products, error: pError } = await db
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });

  if (pError) return alert(pError.message);

  document.getElementById("adminProducts").innerHTML =
    products.map(p => `
      <div class="admin-product">
        <img src="${safe(p.image_url || "assets/IMG-20250704-WA0018.jpg")}" alt="${safe(p.name)}">
        <div class="admin-product-info">
          <b>${safe(p.name)}</b>
          <div>${p.price === null ? "Price on request" : (
            p.original_price !== null && Number(p.original_price) > Number(p.price)
              ? `MRP ₹${Number(p.original_price).toFixed(2)} → ₹${Number(p.price).toFixed(2)} (${Number(p.discount_percent)}% off)`
              : `₹${Number(p.price).toFixed(2)}`
          )}</div>
        </div>
        <button onclick="editProduct('${p.id}')">Edit</button>
        <button onclick="deleteProduct('${p.id}')">Delete</button>
      </div>
    `).join("");

  await refreshOrders();
}

async function refreshOrders() {
  const { data: orders, error: oError } = await db
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false });

  if (oError) {
    document.getElementById("orderAlert").textContent = `Could not refresh orders: ${oError.message}`;
    console.error("Could not load customer orders:", oError);
    return;
  }

  const currentIds = new Set(orders.map(order => order.id));
  const newOrders = ordersLoaded
    ? orders.filter(order => !knownOrderIds.has(order.id))
    : [];

  let items = [];
  if (orders.length) {
    const { data, error: itemsError } = await db
      .from("order_items")
      .select("*")
      .in("order_id", orders.map(order => order.id));

    if (itemsError) {
      document.getElementById("orderAlert").textContent = `Could not load order items: ${itemsError.message}`;
      console.error("Could not load customer order items:", itemsError);
      return;
    }
    items = data || [];
  }

  knownOrderIds = currentIds;
  ordersLoaded = true;
  const itemsByOrder = new Map();
  items.forEach(item => {
    if (!itemsByOrder.has(item.order_id)) itemsByOrder.set(item.order_id, []);
    itemsByOrder.get(item.order_id).push(item);
  });

  document.getElementById("adminOrders").innerHTML = orders.length
    ? orders.map(order => {
      const orderItems = itemsByOrder.get(order.id) || [];
      const receiptMessage = getReceiptMessage(order, orderItems);
      return `
        <article class="admin-order">
          <h4>${safe(order.order_number)}</h4>
          <p><strong>Customer:</strong> ${safe(order.customer_name)} · ${safe(order.customer_phone)}</p>
          <p><strong>Delivery address:</strong> ${safe(order.delivery_address)}</p>
          <ul>${orderItems.map(item =>
            `<li>${safe(item.product_name)} × ${Number(item.quantity)} — ${Number(item.unit_price) === 0 ? "Price to be confirmed" : `₹${(Number(item.unit_price) * Number(item.quantity)).toFixed(2)}`}</li>`
          ).join("")}</ul>
          <p><strong>Total:</strong> ${safe(formatOrderTotal(order, orderItems))} · <strong>Payment:</strong> ${safe(paymentMethodLabel(order.payment_method))} · <strong>Status:</strong> ${safe(paymentStatusLabel(order))}</p>
          <p>Confirm delivery details with the customer within 1 day.</p>
          <button type="button" onclick="changePayment('${safe(order.id)}')">Update Payment Status</button>
          <a class="gold-button admin-whatsapp-receipt" href="${safe(getWhatsAppUrl(order.customer_phone, receiptMessage))}" target="_blank" rel="noopener noreferrer">SEND RECEIPT ON WHATSAPP</a>
          <button type="button" onclick="printAdminReceipt('${safe(order.id)}')">Print offline receipt</button>
        </article>
      `;
    }).join("")
    : '<p>No customer orders yet.</p>';

  if (newOrders.length) {
    const alertText = `${newOrders.length} new customer order${newOrders.length === 1 ? "" : "s"} received.`;
    document.getElementById("orderAlert").textContent = alertText;
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification("New customer order", {
        body: newOrders.map(order => `${order.order_number} · ${order.customer_name}`).join("\n")
      });
    }
  } else {
    document.getElementById("orderAlert").textContent = "";
  }
}

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",
    '"':"&quot;","'":"&#39;"
  })[c]);
}

function paymentMethodLabel(method) {
  return method === "cod" ? "Cash on delivery" : "Online payment via UPI";
}

function paymentStatusLabel(order) {
  if (order.payment_status === "pending") {
    return order.payment_method === "cod" ? "Due on delivery" : "Pending verification";
  }
  return order.payment_status;
}

function formatOrderTotal(order, items) {
  const hasUnconfirmedPrice = items.some(item => Number(item.unit_price) === 0);
  if (hasUnconfirmedPrice && Number(order.total) === 0) return "Price to be confirmed";
  const total = `₹${Number(order.total).toFixed(2)}`;
  return hasUnconfirmedPrice ? `${total} (plus items priced on confirmation)` : total;
}

function getWhatsAppUrl(phone, message) {
  let number = String(phone || "").replace(/\D/g, "");
  if (number.length === 10) number = `91${number}`;
  if (number.length < 10 || number.length > 15) return "#";
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

function getReceiptMessage(order, items) {
  const itemLines = items.map(item =>
    Number(item.unit_price) === 0
      ? `${item.product_name} x ${Number(item.quantity)} — Price to be confirmed`
      : `${item.product_name} x ${Number(item.quantity)} = ₹${(Number(item.unit_price) * Number(item.quantity)).toFixed(2)}`
  );
  return [
    `Thank you for your order with ${window.BUSINESS.name}!`,
    `Order: ${order.order_number}`,
    "Products:",
    ...itemLines,
    `Total: ${formatOrderTotal(order, items)}`,
    `Payment method: ${paymentMethodLabel(order.payment_method)}`,
    `Payment status: ${paymentStatusLabel(order)}`,
    `Delivery address: ${order.delivery_address}`,
    "We will confirm your delivery details within 1 day."
  ].join("\n");
}

document.getElementById("enableOrderNotifications").addEventListener("click", async () => {
  if (!("Notification" in window)) {
    document.getElementById("orderAlert").textContent = "This browser does not support desktop notifications.";
    return;
  }
  const permission = await Notification.requestPermission();
  document.getElementById("orderAlert").textContent = permission === "granted"
    ? "New order alerts are enabled while this admin dashboard is open."
    : "Browser notifications were not enabled. New orders will still appear in the dashboard.";
});

document.getElementById("productForm").onsubmit = async e => {
  e.preventDefault();

  const imageFile = document.getElementById("image").files[0];
  if (!editingProductId && !imageFile) {
    return alert("Choose a product image.");
  }
  if (imageFile && !["image/png", "image/jpeg", "image/webp"].includes(imageFile.type)) {
    return alert("Choose a PNG, JPG or WebP product image.");
  }
  if (imageFile && imageFile.size > 5 * 1024 * 1024) {
    return alert("Product images must be 5 MB or smaller.");
  }

  const originalPriceValue = document.getElementById("originalPrice").value.trim();
  const originalPrice = originalPriceValue ? Number(originalPriceValue) : null;
  const discountValue = document.getElementById("discountPercent").value.trim();
  const discountPercent = discountValue ? Number(discountValue) : 0;
  if (originalPriceValue && (!Number.isFinite(originalPrice) || originalPrice <= 0)) {
    return alert("Enter a valid original MRP or leave it blank.");
  }
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    return alert("Enter a discount percentage from 0 to 100.");
  }
  if (discountPercent > 0 && originalPrice === null) {
    return alert("Enter the original MRP before applying a discount.");
  }
  const price = originalPrice === null
    ? null
    : Math.round((originalPrice * (100 - discountPercent) / 100 + Number.EPSILON) * 100) / 100;

  let imageUrl;
  let uploadedPath;
  if (imageFile) {
    const imageName = imageFile.name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
    const imagePath = `admin/${crypto.randomUUID()}-${imageName}`;
    const { data: uploadedImage, error: uploadError } = await db.storage
      .from("product-images")
      .upload(imagePath, imageFile, { cacheControl: "3600", upsert: false });

    if (uploadError) return alert(`Could not upload product image: ${uploadError.message}`);
    uploadedPath = uploadedImage.path;
    imageUrl = db.storage.from("product-images").getPublicUrl(uploadedPath).data.publicUrl;
  }

  const productValues = {
    name: document.getElementById("productName").value,
    category: document.getElementById("category").value,
    description: document.getElementById("description").value,
    key_features: document.getElementById("keyFeatures").value.trim(),
    quality_info: document.getElementById("qualityInfo").value.trim(),
    health_benefits: document.getElementById("healthBenefits").value.trim(),
    original_price: originalPrice,
    discount_percent: discountPercent,
    price,
    size: document.getElementById("size").value,
    ...(imageUrl ? { image_url: imageUrl } : {})
  };
  const query = editingProductId
    ? db.from("products").update(productValues).eq("id", editingProductId)
    : db.from("products").insert({ ...productValues, active: true });
  const { error } = await query;

  if (error) {
    if (uploadedPath) {
      const { error: cleanupError } = await db.storage
        .from("product-images").remove([uploadedPath]);
      if (cleanupError) {
        console.error("Could not remove the unused product image:", cleanupError);
      }
    }
    return alert(error.message);
  }

  const wasEditing = Boolean(editingProductId);
  cancelEdit();
  alert(wasEditing ? "Product updated successfully!" : "Product added successfully!");
  await refreshDashboard();
};

async function editProduct(id) {
  const { data: product, error: productError } = await db.from("products")
    .select("*").eq("id", id).single();

  if (productError) return alert(productError.message);
  if (!product) return;

  editingProductId = id;
  document.getElementById("productName").value = product.name || "";
  document.getElementById("category").value = product.category || "";
  document.getElementById("description").value = product.description || "";
  document.getElementById("keyFeatures").value = product.key_features || "";
  document.getElementById("qualityInfo").value = product.quality_info || "";
  document.getElementById("healthBenefits").value = product.health_benefits || "";
  document.getElementById("originalPrice").value = product.original_price ?? product.price ?? "";
  document.getElementById("discountPercent").value = product.discount_percent ?? 0;
  updateFinalPricePreview();
  document.getElementById("size").value = product.size || "";
  document.getElementById("image").value = "";
  document.getElementById("productFormHeading").textContent = `Edit Product: ${product.name}`;
  document.getElementById("productSubmit").textContent = "SAVE PRODUCT";
  document.getElementById("imageHelp").textContent =
    "Leave the image blank to keep the current image, or choose a new image to replace it.";
  document.getElementById("cancelEdit").hidden = false;
  document.getElementById("productForm").scrollIntoView({ behavior: "smooth" });
}

function cancelEdit() {
  editingProductId = null;
  document.getElementById("productForm").reset();
  document.getElementById("productFormHeading").textContent = "Add New Product";
  document.getElementById("productSubmit").textContent = "ADD PRODUCT";
  document.getElementById("imageHelp").textContent = "An image is required when adding a product.";
  document.getElementById("cancelEdit").hidden = true;
  updateFinalPricePreview();
}

document.getElementById("cancelEdit").addEventListener("click", cancelEdit);
document.getElementById("originalPrice").addEventListener("input", updateFinalPricePreview);
document.getElementById("discountPercent").addEventListener("input", updateFinalPricePreview);

function updateFinalPricePreview() {
  const originalValue = document.getElementById("originalPrice").value.trim();
  const discountValue = document.getElementById("discountPercent").value.trim();
  const originalPrice = Number(originalValue);
  const discountPercent = discountValue ? Number(discountValue) : 0;
  const preview = document.getElementById("finalPricePreview");

  if (!originalValue) {
    preview.textContent = "Price on request";
  } else if (
    !Number.isFinite(originalPrice) || originalPrice <= 0 ||
    !Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100
  ) {
    preview.textContent = "Enter a valid MRP and discount";
  } else {
    const finalPrice = Math.round(
      (originalPrice * (100 - discountPercent) / 100 + Number.EPSILON) * 100
    ) / 100;
    preview.textContent = `₹${finalPrice.toFixed(2)}`;
  }
}

async function deleteProduct(id) {
  if (!confirm("Remove this product?")) return;

  const { error } = await db.from("products")
    .update({active:false}).eq("id", id);

  if (error) alert(error.message);
  else refreshDashboard();
}

async function changePayment(id) {
  const status = prompt("Enter: paid, pending or failed");
  if (!["paid","pending","failed"].includes(status)) return;

  const { error } = await db.from("orders")
    .update({payment_status:status}).eq("id",id);

  if (error) alert(error.message);
  else refreshDashboard();
}

async function printAdminReceipt(id) {
  const { data: order, error } = await db
    .from("orders").select("*").eq("id",id).single();

  if (error) return alert(error.message);

  const { data: items, error: itemsError } = await db
    .from("order_items").select("*").eq("order_id",id);

  if (itemsError) return alert(itemsError.message);
  const orderItems = items || [];
  const w = window.open("", "_blank");
  if (!w) return alert("Allow pop-ups to print.");

  w.document.write(`
    <html><head><title>Admin Receipt</title>
    <style>body{font-family:Arial;padding:30px}
    table{width:100%;border-collapse:collapse}
    td,th{padding:10px;border-bottom:1px solid #ddd;text-align:left}</style>
    </head><body>
    <h1>Vijayadurga Venkateswara Oils</h1>
    <h2>Admin Order Receipt</h2>
    <p>Order: ${safe(order.order_number)}</p>
    <p>Customer: ${safe(order.customer_name)}</p>
    <p>Phone: ${safe(order.customer_phone)}</p>
    <p>Address: ${safe(order.delivery_address)}</p>
    <table><tr><th>Product</th><th>Qty</th><th>Price</th></tr>
    ${orderItems.map(i=>`
      <tr><td>${safe(i.product_name)}</td>
      <td>${i.quantity}</td><td>${Number(i.unit_price) === 0 ? "Price to be confirmed" : `₹${Number(i.unit_price).toFixed(2)}`}</td></tr>
    `).join("")}
    </table>
    <h2>Total: ${safe(formatOrderTotal(order, orderItems))}</h2>
    <p>Payment method: ${safe(paymentMethodLabel(order.payment_method))}</p>
    <p>Payment status: ${safe(paymentStatusLabel(order))}</p>
    <p>Delivery: We will confirm delivery details within 1 day.</p>
    <p>Thank you for ordering from Vijayadurga Venkateswara Oils!</p>
    <button onclick="window.print()">Print</button>
    </body></html>
  `);
  w.document.close();
}

async function logout() {
  await db.auth.signOut();
  location.reload();
}

checkAdmin();
cancelEdit();
setInterval(() => {
  if (!document.getElementById("dashboard").hidden) refreshOrders();
}, 30000);
