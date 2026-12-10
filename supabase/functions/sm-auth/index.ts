import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigins = new Set(
  (Deno.env.get("SCHOOL_MANAGER_ALLOWED_ORIGINS") ||
    "https://gptyar-web.github.io,http://localhost:4173,http://127.0.0.1:4173")
    .split(",").map((x) => x.trim()).filter(Boolean),
);

function corsHeaders(origin) {
  const headers = {
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (origin && allowedOrigins.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json; charset=utf-8" },
  });
}

function readKey(modern, legacy) {
  const value = Deno.env.get(modern);
  if (value) {
    try {
      const parsed = JSON.parse(value);
      if (parsed?.default) return String(parsed.default);
      const first = Object.values(parsed || {})[0];
      if (first) return String(first);
    } catch (_) {
      return value;
    }
  }
  const fallback = Deno.env.get(legacy);
  if (!fallback) throw new Error("MISSING_SERVER_CONFIGURATION");
  return fallback;
}

function normalizeIdentifier(value) {
  return String(value || "").trim()
    .replace(/[۰-۹٠-٩]/g, (digit) => {
      const fa = "۰۱۲۳۴۵۶۷۸۹";
      const ar = "٠١٢٣٤٥٦٧٨٩";
      const i = fa.indexOf(digit);
      return String(i >= 0 ? i : ar.indexOf(digit));
    });
}

async function sha256(value) {
  const bytes = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((x) => x.toString(16).padStart(2, "0")).join("");
}

function clients() {
  const url = Deno.env.get("SUPABASE_URL");
  if (!url) throw new Error("MISSING_SERVER_CONFIGURATION");
  const publishable = readKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
  const secret = readKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
  const admin = createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const publicClient = createClient(url, publishable, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return { url, publishable, admin, publicClient };
}

async function rateLimit(admin, identifier) {
  const key = await sha256(normalizeIdentifier(identifier).toLowerCase());
  const { data, error } = await admin.rpc("sm_consume_auth_attempt", {
    p_identifier_hash: key,
  });
  if (error) throw new Error("RATE_LIMIT_UNAVAILABLE");
  if (data !== true) throw new Error("RATE_LIMITED");
}

async function lookupRows(admin, source, identifier) {
  if (source === "system") {
    const { data, error } = await admin.from("profiles")
      .select("id").eq("national_id", identifier).eq("active", true).limit(2);
    if (error) throw new Error("ACCOUNT_LOOKUP_FAILED");
    return (data || []).map((x) => x.id);
  }
  if (source === "kh2") {
    const { data, error } = await admin.from("kh2_people")
      .select("id").eq("username", identifier).limit(2);
    if (error) throw new Error("ACCOUNT_LOOKUP_FAILED");
    return (data || []).map((x) => x.id);
  }
  throw new Error("INVALID_ACCOUNT_SOURCE");
}

async function resolveAccount(admin, identifier, source) {
  const normalized = normalizeIdentifier(identifier);
  if (!normalized || normalized.length > 100) throw new Error("INVALID_CREDENTIALS");

  if (normalized.includes("@")) {
    return { email: normalized.toLowerCase(), userId: null, source: "email" };
  }

  let selected = source;
  if (selected === "auto") {
    const [systemIds, kh2Ids] = await Promise.all([
      lookupRows(admin, "system", normalized),
      lookupRows(admin, "kh2", normalized),
    ]);
    if (systemIds.length > 1 || kh2Ids.length > 1) throw new Error("INVALID_CREDENTIALS");
    if (systemIds.length && kh2Ids.length) throw new Error("ACCOUNT_SOURCE_REQUIRED");
    if (systemIds.length) selected = "system";
    else if (kh2Ids.length) selected = "kh2";
    else throw new Error("INVALID_CREDENTIALS");
    const userId = selected === "system" ? systemIds[0] : kh2Ids[0];
    const { data, error } = await admin.auth.admin.getUserById(userId);
    if (error || !data?.user?.email) throw new Error("INVALID_CREDENTIALS");
    return { email: data.user.email, userId, source: selected };
  }

  const ids = await lookupRows(admin, selected, normalized);
  if (ids.length !== 1) throw new Error("INVALID_CREDENTIALS");
  const userId = ids[0];
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data?.user?.email) throw new Error("INVALID_CREDENTIALS");
  return { email: data.user.email, userId, source: selected };
}

function bearer(req) {
  return (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
}

async function verifyPrimary(req, url, publishable) {
  const token = bearer(req);
  if (!token) throw new Error("UNAUTHORIZED");
  const caller = createClient(url, publishable, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: authData, error: authError } = await caller.auth.getUser(token);
  if (authError || !authData?.user) throw new Error("UNAUTHORIZED");
  const { data: context, error: contextError } = await caller.rpc("sm_current_context");
  if (contextError || !context) throw new Error(contextError?.message || "ACCOUNT_NOT_READY");
  if (context.must_change_password) throw new Error("PASSWORD_CHANGE_REQUIRED");
  return { token, user: authData.user, context, caller };
}

async function loginAction(body, origin, ctx) {
  const identifier = normalizeIdentifier(body.identifier);
  const password = String(body.password || "");
  const source = String(body.source || "auto");
  if (!identifier || !password || password.length > 128 || !["auto","system","kh2"].includes(source)) {
    return json({ ok: false, code: "INVALID_CREDENTIALS" }, 400, origin);
  }

  await rateLimit(ctx.admin, identifier);
  const account = await resolveAccount(ctx.admin, identifier, source);
  const { data, error } = await ctx.publicClient.auth.signInWithPassword({
    email: account.email,
    password,
  });
  if (error || !data?.session) return json({ ok: false, code: "INVALID_CREDENTIALS" }, 401, origin);
  return json({ ok: true, session: data.session }, 200, origin);
}

async function changePasswordAction(req, body, origin, ctx) {
  const primary = await verifyPrimary(req, ctx.url, ctx.publishable);
  const currentPassword = String(body.current_password || "");
  const newPassword = String(body.new_password || "");
  if (!currentPassword || newPassword.length < 12 || newPassword.length > 128 || currentPassword === newPassword) {
    throw new Error("WEAK_PASSWORD");
  }

  const { data: profile } = await ctx.admin.from("profiles")
    .select("national_id,role,active").eq("id", primary.user.id).maybeSingle();
  const { data: kh2 } = await ctx.admin.from("kh2_people")
    .select("username,role").eq("id", primary.user.id).maybeSingle();
  if ((!profile || !profile.active) && !kh2) throw new Error("ACCOUNT_NOT_LINKED");

  const defaultIdentifier = profile?.national_id || kh2?.username || "";
  if (defaultIdentifier && normalizeIdentifier(newPassword) === normalizeIdentifier(defaultIdentifier)) {
    throw new Error("WEAK_PASSWORD");
  }

  const { data: verified, error: verifyError } = await ctx.publicClient.auth.signInWithPassword({
    email: primary.user.email,
    password: currentPassword,
  });
  if (verifyError || verified?.user?.id !== primary.user.id) throw new Error("WRONG_PASSWORD");
  await ctx.publicClient.auth.signOut({ scope: "local" });

  const { error: updateError } = await ctx.admin.auth.admin.updateUserById(primary.user.id, {
    password: newPassword,
  });
  if (updateError) throw new Error("PASSWORD_UPDATE_FAILED");

  if (profile?.active) {
    const { error: flagError } = await ctx.admin.rpc("apply_profile_patch", {
      p_user: primary.user.id,
      p_actor: primary.user.id,
      p_patch: {
        must_change_password: false,
        password_changed_at: new Date().toISOString(),
      },
    });
    if (flagError) throw new Error("PASSWORD_UPDATE_FAILED");
  }
  return json({ ok: true }, 200, origin);
}

async function linkAccountAction(req, body, origin, ctx) {
  const primary = await verifyPrimary(req, ctx.url, ctx.publishable);
  const identifier = normalizeIdentifier(body.identifier);
  const password = String(body.password || "");
  const source = String(body.source || "");
  if (!identifier || !password || !["system","kh2"].includes(source)) throw new Error("INVALID_LINK_REQUEST");

  await rateLimit(ctx.admin, identifier);
  const secondary = await resolveAccount(ctx.admin, identifier, source);
  if (!secondary.userId) throw new Error("INVALID_LINK_REQUEST");

  const verifier = createClient(ctx.url, ctx.publishable, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await verifier.auth.signInWithPassword({
    email: secondary.email,
    password,
  });
  if (error || data?.user?.id !== secondary.userId) throw new Error("INVALID_CREDENTIALS");
  await verifier.auth.signOut({ scope: "local" });

  const { error: linkError } = await ctx.admin.rpc("sm_link_auth_account", {
    p_source_auth_user_id: secondary.userId,
    p_canonical_user_id: primary.user.id,
    p_source_system: source,
  });
  if (linkError) throw new Error(linkError.message || "IDENTITY_LINK_FAILED");
  return json({ ok: true, linked: true }, 200, origin);
}

async function linkSchoolBellsAdminAction(req, body, origin, ctx) {
  const primary = await verifyPrimary(req, ctx.url, ctx.publishable);
  if (!primary.context.roles?.includes("manager") || primary.context.mfa_level !== "aal2") {
    throw new Error("MANAGER_MFA_REQUIRED");
  }

  const username = normalizeIdentifier(body.username);
  const password = String(body.password || "");
  if (!username || !password) throw new Error("INVALID_LINK_REQUEST");

  const bellsUrl = Deno.env.get("SCHOOL_BELLS_FUNCTION_URL") ||
    `${ctx.url.replace(/\/$/,"")}/functions/v1/school-bells-v2`;
  const legacyResponse = await fetch(bellsUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      path: "/login",
      method: "POST",
      data: { username, password },
    }),
  });
  const legacy = await legacyResponse.json().catch(() => ({}));
  if (!legacyResponse.ok || legacy.ok !== true) throw new Error("LEGACY_CREDENTIALS_INVALID");

  const { error } = await ctx.admin.rpc("sm_link_external_account", {
    p_source_system: "school_bells",
    p_source_account_hash: await sha256(username),
    p_canonical_user_id: primary.user.id,
    p_role: "manager",
  });
  if (error) throw new Error(error.message || "EXTERNAL_LINK_FAILED");
  return json({ ok: true, linked: true }, 200, origin);
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin") || "";
  if (origin && !allowedOrigins.has(origin)) return json({ ok: false, code: "ORIGIN_NOT_ALLOWED" }, 403, origin);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (req.method !== "POST") return json({ ok: false, code: "METHOD_NOT_ALLOWED" }, 405, origin);

  try {
    const length = Number(req.headers.get("content-length") || "0");
    if (length > 16384) return json({ ok: false, code: "REQUEST_TOO_LARGE" }, 413, origin);
    const body = await req.json();
    const ctx = clients();
    const action = String(body.action || "login");

    if (action === "login") return await loginAction(body, origin, ctx);
    if (action === "change-password") return await changePasswordAction(req, body, origin, ctx);
    if (action === "link-account") return await linkAccountAction(req, body, origin, ctx);
    if (action === "link-school-bells-admin") return await linkSchoolBellsAdminAction(req, body, origin, ctx);

    return json({ ok: false, code: "UNKNOWN_ACTION" }, 400, origin);
  } catch (error) {
    const code = error instanceof Error ? error.message : "REQUEST_FAILED";
    const safeCodes = [
      "MISSING_SERVER_CONFIGURATION","RATE_LIMITED","RATE_LIMIT_UNAVAILABLE",
      "INVALID_CREDENTIALS","ACCOUNT_SOURCE_REQUIRED","INVALID_ACCOUNT_SOURCE",
      "ACCOUNT_LOOKUP_FAILED","UNAUTHORIZED","ACCOUNT_NOT_READY","PASSWORD_CHANGE_REQUIRED",
      "WEAK_PASSWORD","WRONG_PASSWORD","PASSWORD_UPDATE_FAILED","INVALID_LINK_REQUEST",
      "IDENTITY_REVIEW_REQUIRED","ACCOUNT_PASSWORD_CHANGE_REQUIRED","ACCOUNT_ALREADY_LINKED",
      "SOURCE_ACCOUNT_DISABLED","SOURCE_ACCOUNT_NOT_FOUND","PERSON_SOURCE_CONFLICT",
      "MANAGER_MFA_REQUIRED","LEGACY_CREDENTIALS_INVALID","EXTERNAL_ACCOUNT_ALREADY_LINKED",
      "SERVICE_ROLE_REQUIRED","MFA_REQUIRED",
    ];
    const status = code === "RATE_LIMITED" ? 429
      : code === "ACCOUNT_SOURCE_REQUIRED" ? 409
      : code === "UNAUTHORIZED" || code === "INVALID_CREDENTIALS" ? 401
      : code === "ORIGIN_NOT_ALLOWED" ? 403
      : 400;
    return json({ ok: false, code: safeCodes.includes(code) ? code : "REQUEST_FAILED" }, status, origin);
  }
});
