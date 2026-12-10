import test from "node:test";
import assert from "node:assert/strict";
import { getVisibleModules, moduleTitle } from "../src/ui/modules.js";
import { hasCapability } from "../src/domain/permissions.js";

const context = (source, capabilities, roleKey = "student") => ({
  access_state: "active",
  profile: { source_system: source, role: "student" },
  roles: [{ role_key: roleKey, scope_type: "school", capabilities, source_system: source }]
});

test("System students see their learning modules but not KH2 delay administration", () => {
  const ids = getVisibleModules(context("system", [
    "dashboard:read", "grades:read:self", "attendance:read:self", "assignments:submit", "exams:take", "appeals:create"
  ])).map(x => x.id);
  assert.ok(ids.includes("dashboard"));
  assert.ok(ids.includes("grades"));
  assert.ok(ids.includes("attendance"));
  assert.ok(ids.includes("assignments"));
  assert.ok(!ids.includes("delays"));
  assert.ok(!ids.includes("ledger"));
});

test("KH2 students see only KH2-compatible views", () => {
  const ids = getVisibleModules(context("kh2", [
    "dashboard:read", "grades:read:self", "attendance:read:self", "appeals:create", "delays:read:own"
  ])).map(x => x.id);
  assert.ok(ids.includes("dashboard-kh2"));
  assert.ok(ids.includes("grades-kh2"));
  assert.ok(ids.includes("attendance-kh2"));
  assert.ok(ids.includes("delays"));
  assert.ok(ids.includes("appeals"));
  assert.ok(!ids.includes("forms"));
  assert.ok(!ids.includes("settings"));
});

test("module titles have a stable Persian label", () => {
  assert.equal(moduleTitle("attendance"), "حضور و غیاب");
});

test("KH2-only modules require a KH2-scoped role for System accounts", () => {
  const systemStudent = context("system", ["dashboard:read", "profile:read:self", "appeals:create"]);
  systemStudent.roles.push({ role_key: "student", scope_type: "school", source_system: "kh2", capabilities: ["appeals:create", "delays:read:own"] });
  const ids = getVisibleModules(systemStudent).map(x => x.id);
  assert.ok(ids.includes("delays"));
  assert.ok(ids.includes("appeals"));
});

test("System and KH2 capabilities are scoped to their source system", () => {
  const system = context("system", ["dashboard:read", "students:read:assigned"]);
  system.roles.push({ role_key: "manager", source_system: "kh2", capabilities: ["*"] });
  const visible = getVisibleModules(system).map(x => x.id);
  assert.ok(visible.includes("dashboard"));
  assert.ok(visible.includes("dashboard-kh2"));
  assert.ok(visible.includes("ledger"));
  assert.ok(!visible.includes("settings"));
  assert.ok(!visible.includes("access-review"));
});

test("hasCapability never leaks KH2 manager rights into System scope", () => {
  const account = context("system", ["dashboard:read"]);
  account.roles.push({ role_key: "manager", source_system: "kh2", scope_type: "school", capabilities: ["*"] });
  assert.equal(hasCapability(account, "users:manage"), false);
  assert.equal(hasCapability(account, "users:manage", { sourceSystem: "kh2" }), true);
});
