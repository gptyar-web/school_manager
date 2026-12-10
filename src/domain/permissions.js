const ROLE_LABELS = Object.freeze({
  manager: "مدیر کل",
  kh2_admin: "مدیر اجرایی",
  deputy: "معاون",
  teacher: "دبیر",
  student: "دانش‌آموز",
  gate_representative: "نماینده درب مدرسه",
  class_representative: "نماینده کلاس"
});

export function roleLabel(context) {
  const roles = (context?.roles || []).map(item => ROLE_LABELS[item.role_key]).filter(Boolean);
  return roles.length ? [...new Set(roles)].join("، ") : "بدون نقش فعال";
}

export function hasCapability(context, capability, scope = {}) {
  if (!context || context.access_state !== "active") return false;
  const targetSource = scope.sourceSystem || context.profile?.source_system || "system";
  return (context.roles || []).some(role => {
    const roleSource = role.source_system || context.profile?.source_system || "system";
    if (roleSource !== targetSource && roleSource !== "school_manager") return false;
    const capabilities = Array.isArray(role.capabilities) ? role.capabilities : [];
    if (capabilities.includes("*")) return true;
    if (!capabilities.includes(capability)) return false;
    if (role.scope_type === "school") return true;
    return role.scope_type === scope.type && Boolean(scope.id) && role.scope_id === scope.id;
  });
}
