import test from "node:test";
import assert from "node:assert/strict";
import { hasCapability, roleLabel } from "../src/domain/permissions.js";

test("manager capability is granted by the server-provided wildcard", () => {
  const context = { access_state: "active", roles: [{ role_key: "manager", scope_type: "school", capabilities: ["*"] }] };
  assert.equal(hasCapability(context, "users:manage"), true);
});

test("class-scoped role cannot act in another class", () => {
  const context = { access_state: "active", roles: [{
    role_key: "class_representative", scope_type: "class", scope_id: "class-a",
    capabilities: ["groups:manage"]
  }] };
  assert.equal(hasCapability(context, "groups:manage", { type: "class", id: "class-a" }), true);
  assert.equal(hasCapability(context, "groups:manage", { type: "class", id: "class-b" }), false);
  assert.equal(hasCapability(context, "groups:manage"), false);
});

test("unassigned and inactive contexts never receive capabilities", () => {
  assert.equal(hasCapability({ access_state: "unassigned", roles: [{ capabilities: ["*"] }] }, "users:manage"), false);
  assert.equal(hasCapability({ access_state: "disabled", roles: [{ capabilities: ["*"] }] }, "users:manage"), false);
});

test("role label is Persian and deduplicated", () => {
  const context = { roles: [{ role_key: "teacher" }, { role_key: "class_representative" }, { role_key: "teacher" }] };
  assert.equal(roleLabel(context), "دبیر، نماینده کلاس");
});
