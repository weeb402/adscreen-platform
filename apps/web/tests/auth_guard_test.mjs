import assert from "node:assert/strict";
import {
  getPlatformRole,
  isPlatformAdminUser,
  getAccountStatus,
} from "../src/lib/auth/platform-role.ts";

console.log("--- Running Server-Controlled Role Guard Tests ---");

// A user may write anything into user_metadata. It must have zero effect on
// platform authorization.
const escalatedUser = {
  app_metadata: { role: "client", status: "active" },
  user_metadata: {
    role: "super_admin",
    platform_role: "super_admin",
    status: "active",
  },
};

assert.equal(getPlatformRole(escalatedUser), "client");
assert.equal(isPlatformAdminUser(escalatedUser), false);

// app_metadata is service-role-controlled and is the only trusted source.
const adminUser = {
  app_metadata: { role: "super_admin", status: "active" },
  user_metadata: { role: "client" },
};
assert.equal(getPlatformRole(adminUser), "super_admin");
assert.equal(isPlatformAdminUser(adminUser), true);

// Status is authorization data too: a self-declared active status cannot
// override a suspended app_metadata status.
const suspendedUser = {
  app_metadata: { role: "client", status: "suspended" },
  user_metadata: { status: "active" },
};
assert.equal(getAccountStatus(suspendedUser), "suspended");

// Missing/null identity fails closed.
assert.equal(getPlatformRole(null), null);
assert.equal(isPlatformAdminUser(undefined), false);
assert.equal(getAccountStatus(null), "active");

console.log("  ✓ user_metadata self-escalation is ignored by platform guards");
console.log("  ✓ app_metadata remains authoritative for role/status");
