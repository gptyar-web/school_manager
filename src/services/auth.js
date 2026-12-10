import { getSupabase } from "../lib/supabase.js";
import { normalizeDigits } from "../utils/format.js";

const LEGACY_DOMAINS = ["school.local", "kh2.portal.invalid"];

function isInvalidCredentials(error) {
  return error?.status === 400 ||
    error?.code === "invalid_credentials" ||
    /invalid login credentials/i.test(error?.message || "");
}

function isMissingContextFunction(error) {
  return error?.code === "PGRST202" || error?.code === "42883" ||
    /sm_get_my_context.*(not found|could not find)|could not find the function/i.test(error?.message || "");
}

function fallbackCapabilities(role) {
  const map = {
    manager: ["*"],
    kh2_admin: ["dashboard:read", "students:read", "delays:manage", "reports:read", "appeals:review:limited", "ledger:manage", "users:manage"],
    deputy: ["dashboard:read", "students:read", "delays:manage", "reports:read", "requests:manage"],
    gate_representative: ["dashboard:read", "delays:create:others", "delays:read:own", "appeals:review:limited"],
    teacher: ["dashboard:read", "classes:read", "students:read:assigned", "grades:write", "attendance:write", "assignments:manage", "exams:manage", "ledger:manage"],
    student: ["dashboard:read", "profile:read:self", "grades:read:self", "attendance:read:self", "assignments:submit", "exams:take", "appeals:create"]
  };
  return map[role] || [];
}

export async function getMyContext(user) {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc("sm_get_my_context");
  if (!error) return data;
  if (!isMissingContextFunction(error)) throw error;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id,full_name,role,active,must_change_password")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) throw profileError;
  if (!profile) {
    try {
      const { data: legacy, error: legacyError } = await supabase.rpc("kh2_overview");
      const me = !legacyError ? legacy?.me : null;
      const roleMap = { deputy: "deputy", teacher: "teacher", student: "student", gate: "gate_representative" };
      const roleKey = roleMap[me?.role];
      const capabilities = roleKey === "teacher" ? ["dashboard:read", "ledger:manage"] : fallbackCapabilities(roleKey);
      const gateDisabled = me?.role === "gate" && Boolean(me?.gate_revoked_at);
      if (me?.role === "admin") {
        return {
          user_id: user.id,
          display_name: me.full_name,
          profile: { ...me, source_system: "kh2", active: true },
          roles: [],
          pending_roles: [{
            role_key: "manager", source_system: "kh2",
            reason: "نقش مدیر اجرایی KH2 باید پیش از اعطای دسترسی مدیر کل، صریحاً تأیید شود."
          }],
          access_state: "pending_review",
          legacy_mode: true,
          migration_required: true
        };
      }
      if (me && roleKey && !gateDisabled) {
        return {
          user_id: user.id,
          display_name: me.full_name,
          profile: { ...me, source_system: "kh2", active: true },
          roles: [{
            role_key: roleKey, scope_type: "school", scope_id: null,
            source_system: "kh2", capabilities
          }],
          pending_roles: [],
          access_state: "active",
          legacy_mode: true,
          migration_required: true
        };
      }
    } catch {
      // A non-KH2 account is expected to be rejected by the source-system RPC.
    }
    return {
      user_id: user.id,
      profile: null,
      roles: [],
      pending_roles: [],
      access_state: "unassigned",
      migration_required: true
    };
  }
  if (!profile.active) {
    return {
      user_id: user.id,
      profile: { ...profile, source_system: "system" },
      roles: [],
      pending_roles: [],
      access_state: "disabled",
      legacy_mode: true
    };
  }
  const roles = [{
    role_key: profile.role,
    scope_type: "school",
    scope_id: null,
    source_system: "system",
    capabilities: fallbackCapabilities(profile.role)
  }];
  const pendingRoles = [];
  try {
    const { data: legacy, error: legacyError } = await supabase.rpc("kh2_overview");
    const me = !legacyError ? legacy?.me : null;
    const roleMap = { deputy: "deputy", teacher: "teacher", student: "student", gate: "gate_representative" };
    const kh2Role = roleMap[me?.role];
    const gateDisabled = me?.role === "gate" && Boolean(me?.gate_revoked_at);
    if (me?.role === "admin" && profile.role !== "manager") pendingRoles.push({ role_key: "manager", source_system: "kh2", reason: "نیازمند تأیید صریح مدیر کل" });
    if (me && kh2Role && !gateDisabled) {
      const limitedCapabilities = {
        kh2_admin: ["delays:manage", "delays:read:own", "appeals:review:limited", "ledger:manage"],
        deputy: ["delays:manage"],
        teacher: ["ledger:manage"],
        student: ["delays:read:own", "appeals:create"],
        gate_representative: ["delays:create:others", "delays:read:own", "appeals:review:limited"]
      };
      roles.push({
        role_key: kh2Role, scope_type: "school", scope_id: null,
        source_system: "kh2", capabilities: limitedCapabilities[kh2Role] || []
      });
    }
  } catch {
    // No linked KH2 identity is normal for System-only accounts.
  }
  return {
    user_id: user.id,
    display_name: profile.full_name,
    profile: { ...profile, source_system: "system" },
    roles,
    pending_roles: pendingRoles,
    access_state: "active",
    legacy_mode: true,
    migration_required: true
  };
}

export async function signIn(identifier, password) {
  const supabase = getSupabase();
  const normalized = normalizeDigits(identifier).trim().toLowerCase();
  if (!normalized || !password) throw new Error("نام کاربری و رمز عبور را وارد کنید.");

  const emails = normalized.includes("@")
    ? [normalized]
    : LEGACY_DOMAINS.map(domain => normalized + "@" + domain);

  let lastError;
  for (const email of emails) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      lastError = error;
      if (isInvalidCredentials(error)) continue;
      throw error;
    }
    try {
      const { data: verified, error: userError } = await supabase.auth.getUser();
      if (userError || !verified?.user) throw userError || new Error("AUTH_USER_UNAVAILABLE");
      const context = await getMyContext(verified.user);
      return { user: verified.user, context };
    } catch (error) {
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      throw error;
    }
  }
  if (lastError && !isInvalidCredentials(lastError)) throw lastError;
  throw new Error("نام کاربری یا رمز عبور صحیح نیست.");
}

export async function getCurrentSession() {
  const { data, error } = await getSupabase().auth.getSession();
  if (error) throw error;
  return data.session;
}

export async function getCurrentUser() {
  const { data, error } = await getSupabase().auth.getUser();
  if (error) throw error;
  return data.user;
}

export async function getMfaAssurance() {
  const { data, error } = await getSupabase().auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) throw error;
  return data;
}

export async function getVerifiedTotpFactors() {
  const { data, error } = await getSupabase().auth.mfa.listFactors();
  if (error) throw error;
  return (data?.totp || []).filter(factor => factor.status === "verified");
}

export async function verifyManagerTotp(code) {
  const supabase = getSupabase();
  const factors = await getVerifiedTotpFactors();
  if (!factors.length) throw new Error("MFA_FACTOR_MISSING");
  const factor = factors[0];
  const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: factor.id });
  if (challengeError) throw challengeError;
  const { error: verifyError } = await supabase.auth.mfa.verify({
    factorId: factor.id,
    challengeId: challenge.id,
    code: normalizeDigits(code).trim()
  });
  if (verifyError) throw verifyError;
  return getMfaAssurance();
}

export async function changeInitialPassword(currentPassword, newPassword) {
  const { data, error } = await getSupabase().functions.invoke("account-security", {
    body: { current_password: currentPassword, new_password: newPassword }
  });
  if (error) throw error;
  if (!data?.ok) throw new Error(data?.error || "PASSWORD_UPDATE_FAILED");
  return data;
}

export async function signOut() {
  const { error } = await getSupabase().auth.signOut({ scope: "local" });
  if (error) throw error;
}


export async function enrollManagerTotp() {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: "School Manager",
    friendlyName: "School Manager " + Date.now()
  });
  if (error) throw error;
  const factorId = data?.id;
  if (!factorId || !data?.totp?.qr_code || !data?.totp?.secret) throw new Error("MFA_ENROLLMENT_INVALID");
  const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId });
  if (challengeError) throw challengeError;
  return {
    factorId,
    challengeId: challenge?.id,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
    uri: data.totp.uri
  };
}

export async function verifyEnrolledTotp(factorId, challengeId, code) {
  const { error } = await getSupabase().auth.mfa.verify({
    factorId,
    challengeId,
    code: normalizeDigits(code).trim()
  });
  if (error) throw error;
  return getMfaAssurance();
}
