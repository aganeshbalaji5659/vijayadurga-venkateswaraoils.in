
const SUPABASE_URL = "https://offfyptkfpnfqmddamzb.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_zM_9VDaTcCyFvOpmPamslg_HnVU5SqC";

window.SUPABASE_CONFIGURED = Boolean(
  SUPABASE_URL &&
  SUPABASE_ANON_KEY &&
  window.supabase &&
  window.supabase.createClient
);
window.db = window.SUPABASE_CONFIGURED
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

window.BUSINESS = {
  name: "Vijayadurga Venkateswara Oils",
  whatsapp: "919014368128",
  phone: "9014368128",
  location: "Near Bus Stand Road, Pydiparru, Tanuku - 534211",
  adminUsername: "matta hemasrinivas",
  adminLoginEmail: "a.ganeshbalaji56559@gmail.com"
};
