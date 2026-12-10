import { getSupabase } from "../lib/supabase.js";

export async function loadDashboard() {
  const { data, error } = await getSupabase().rpc("get_school_dashboard");
  if (error) throw error;
  return data || {};
}

export async function loadNotifications(limit = 8) {
  const { data, error } = await getSupabase()
    .from("notifications")
    .select("id,type,title,body,created_at,read_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data || [];
}

export async function markNotificationRead(id = null) {
  const { error } = await getSupabase().rpc("read_notifications", { p_id: id });
  if (error) throw error;
}
