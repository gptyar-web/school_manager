import { config } from "../../config.js";

let client;

export function getSupabase() {
  if (client) return client;
  if (!window.supabase || typeof window.supabase.createClient !== "function") {
    throw new Error("SUPABASE_SDK_UNAVAILABLE");
  }
  if (!config.supabaseUrl || !config.supabasePublishableKey) {
    throw new Error("SUPABASE_CONFIG_MISSING");
  }
  client = window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey, {
    db: { schema: "public" },
    auth: {
      storageKey: "school-manager-auth",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    },
    global: { headers: { "X-Client-Info": "school-manager-web" } }
  });
  return client;
}
