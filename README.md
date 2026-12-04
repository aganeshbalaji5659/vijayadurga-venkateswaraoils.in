# Vijayadurga Venkateswara Oils

Static storefront for the Tanuku shop. Open `index.html` in a browser to preview
the product collection and send an order through WhatsApp.

## Supabase

The storefront connects to the configured Supabase project using its public
publishable key. The catalog is seeded with the supplied products; unconfirmed
prices appear as “Price on request.” In the admin dashboard, enter an original
MRP and optional percentage discount; the final selling price is calculated
automatically and shown with the discount on the storefront. Product key
features, quality information, and health/nutrition information can be edited
in the admin form and opened from each product card. Enter health claims only
when verified by the product label or another reliable source. Checkout offers
UPI or cash on delivery, records the chosen method through the order RPC, and
continues to WhatsApp. The UPI QR is shown only when UPI is selected.
If Supabase is unavailable, the product gallery and WhatsApp ordering fallback
remain available.

After an online order is saved, the customer sees a thank-you confirmation and
the admin dashboard refreshes for new orders every 30 seconds. Admins can opt
into browser alerts while the dashboard is open, view the customer, items,
payment and delivery information, send a prefilled WhatsApp receipt, or print
an offline receipt. The WhatsApp link opens a draft; the admin must review and
press Send. A static website cannot send WhatsApp messages automatically or
notify a customer after they leave the site. Fully automated WhatsApp delivery
requires a WhatsApp Business Platform provider and secured server-side
credentials/webhook setup.

To configure another Supabase project:

1. Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `config.js` to the new
   project's URL and public publishable/anon key. Never put a `service_role`
   or secret key in browser code.
2. Run `supabase-setup.sql` in that project's Supabase SQL Editor. It enables
   the catalog schema, seeds the supplied products, creates the validated
   `place_customer_order` RPC, and configures the `product-images` storage
   bucket for admin uploads.
3. Create an authenticated administrator with a strong password. Set
   `adminLoginEmail` in `config.js` to that account's confirmed email and add
   its user UUID and display name to `public.admin_users` before using
   `admin.html`. The admin login accepts the configured username and
   authenticates through Supabase Auth.
4. Product images uploaded in the admin dashboard are stored under the
   `admin/` path in Supabase Storage; the bucket must be configured by step 2.
   To change an existing product image, select **Edit** beside that product,
   choose a replacement image, and save. Leave the image field blank to keep
   the existing image.
5. For an existing project, run `supabase-product-details-migration.sql` in
   the Supabase SQL Editor to enable admin-managed key features, quality
   information, and health/nutrition information. Health claims should only be
   entered when supported by the product label or another reliable source.

The supplied payment QR, brand logo, oil photographs and pickle product images
are loaded from `assets/`.