
const status = document.getElementById("status");
const db = window.db;
let editingProductId = null;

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

  const { data: orders, error: oError } = await db
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false });

  if (oError) return alert(oError.message);

  document.getElementById("adminOrders").innerHTML =
    orders.map(o => `
      <div style="padding:12px;border-bottom:1px solid #ddd">
        <b>${safe(o.order_number)}</b>
        <p>${safe(o.customer_name)} | ${safe(o.customer_phone)}</p>
        <p>₹${Number(o.total).toFixed(2)} | ${safe(o.payment_method || "upi")} | ${safe(o.payment_status)}</p>
        <button onclick="changePayment('${o.id}')">Update Payment Status</button>
        <button onclick="printAdminReceipt('${o.id}')">Receipt</button>
      </div>
    `).join("");
}

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",
    '"':"&quot;","'":"&#39;"
  })[c]);
}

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

  const { data: items } = await db
    .from("order_items").select("*").eq("order_id",id);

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
    ${(items || []).map(i=>`
      <tr><td>${safe(i.product_name)}</td>
      <td>${i.quantity}</td><td>₹${Number(i.unit_price).toFixed(2)}</td></tr>
    `).join("")}
    </table>
    <h2>Total: ₹${Number(order.total).toFixed(2)}</h2>
    <p>Payment method: ${safe(order.payment_method || "upi")}</p>
    <p>Payment status: ${safe(order.payment_status)}</p>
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
