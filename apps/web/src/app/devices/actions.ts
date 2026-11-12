"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { broadcastDeviceCommand } from "@/lib/device/broadcast";
import { requireOrgScope, requireRole } from "@/lib/auth/guards";
import { logAuditEvent } from "@/lib/db/saas-store";
import {
  hashSha256,
  hashPinPbkdf2,
  deriveDeviceRecoveryKey,
  computeRecoveryCode,
} from "@/lib/device/auth";

const PAIRING_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generatePairingCode(): string {
  // 8-character uppercase code, formatted XXXX-XXXX for touch/keypad entry.
  const part = () =>
    Array.from(
      { length: 4 },
      () => PAIRING_ALPHABET[crypto.randomInt(0, PAIRING_ALPHABET.length)]
    ).join("");
  return `${part()}-${part()}`;
}

function pairingCodeHashes(code: string): string[] {
  const compact = code.replace(/[^A-Z0-9]/g, "").toUpperCase();
  return [hashSha256(code.toUpperCase()), hashSha256(compact)];
}

// Must match the public.command_type enum (plus the canonical play/stop values
// added by the manifest/command alignment migration).
const VALID_COMMAND_TYPES = new Set([
  "sync_now",
  "play",
  "pause",
  "resume",
  "stop",
  "restart_player",
  "clear_cache",
  "enter_kiosk",
  "exit_kiosk",
  "update_pin_policy",
  "set_orientation",
  "rotate_secret",
  "reboot",
]);

function normalizeCommandType(rawType: string): string | null {
  const type = (rawType || "").trim();
  if (type === "start") return "play";
  return VALID_COMMAND_TYPES.has(type) ? type : null;
}

export async function createDevice(formData: {
  name: string;
  notes?: string;
  group_id?: string | null;
  pin?: string;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Authentication required" };
  }

  const { data: member } = await supabase
    .from("org_members")
    .select("org_id, role")
    .eq("user_id", user.id)
    .single();

  if (!member || (member.role !== "owner" && member.role !== "admin" && member.role !== "editor")) {
    return { error: "Insufficient permissions to register devices" };
  }

  // 1. Create Device row
  const isLandscape = formData.notes?.toLowerCase().includes("landscape");
  const { data: device, error: devError } = await supabase
    .from("devices")
    .insert({
      org_id: member.org_id,
      name: formData.name.trim(),
      group_id: formData.group_id || null,
      orientation: isLandscape ? "landscape" : "portrait",
      hardware_info: {
        notes: formData.notes?.trim() || null,
      },
      status: "pending",
      kiosk_desired: true,
    })
    .select()
    .single();

  if (devError || !device) {
    return { error: devError?.message || "Failed to create device" };
  }

  // 2. Generate 8-character pairing code
  const pairingCode = generatePairingCode();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15 minutes

  const adminSupabase = createAdminClient();

  // Store hashes for both canonical forms (dashed + compact).
  const { error: codeError } = await adminSupabase.from("pairing_codes").insert(
    pairingCodeHashes(pairingCode).map((codeHash) => ({
      org_id: member.org_id,
      device_id: device.id,
      code_hash: codeHash,
      expires_at: expiresAt,
    }))
  );

  if (codeError) {
    return { error: `Device created, but pairing code failed: ${codeError.message}` };
  }

  // 3. Setup initial PIN policy (default "1234" if not specified)
  const pin = formData.pin?.trim() || "1234";
  const salt = crypto.randomBytes(16);
  const pinHash = hashPinPbkdf2(pin, salt);

  await adminSupabase.from("device_pin_policies").insert({
    device_id: device.id,
    kdf: "PBKDF2WithHmacSHA256",
    kdf_params: { iterations: 210000, keyLength: 256 },
    salt,
    pin_hash: pinHash,
    version: 1,
    max_attempts: 5,
    updated_by: user.id,
  });

  revalidatePath("/devices");
  return {
    success: true,
    device_id: device.id,
    device_name: device.name,
    pairing_code: pairingCode,
    expires_at: expiresAt,
  };
}

export async function getDevices() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data: member } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("user_id", user.id)
    .single();

  if (!member) return [];

  const { data: devices } = await supabase
    .from("devices")
    .select(`
      id,
      name,
      group_id,
      status,
      orientation,
      hardware_info,
      app_version,
      kiosk_capability,
      kiosk_active,
      kiosk_desired,
      last_seen_at,
      last_sync_at,
      storage_free_bytes,
      device_groups (
        id,
        name
      )
    `)
    .eq("org_id", member.org_id)
    .order("created_at", { ascending: false });

  if (!devices) return [];

  return devices.map((d) => ({
    ...d,
    notes: ((d.hardware_info as Record<string, unknown> | null)?.notes as string) || null,
  }));
}

export async function getDeviceDetail(deviceId: string) {
  const supabase = await createClient();

  const [devRes, commandsRes, eventsRes] = await Promise.all([
    supabase
      .from("devices")
      .select(`
        *,
        device_groups (
          id,
          name
        ),
        device_pin_policies (
          version,
          max_attempts,
          updated_at
        )
      `)
      .eq("id", deviceId)
      .single(),
    supabase
      .from("device_commands")
      .select("*")
      .eq("device_id", deviceId)
      .order("created_at", { ascending: false })
      .limit(15),
    supabase
      .from("device_events")
      .select("*")
      .eq("device_id", deviceId)
      .order("occurred_at", { ascending: false })
      .limit(20),
  ]);

  return {
    device: devRes.data,
    commands: commandsRes.data || [],
    events: eventsRes.data || [],
  };
}

export async function sendDeviceCommand(deviceId: string, type: string, payload: Record<string, unknown> = {}) {
  const caller = await requireRole();
  if (!caller.ok) return { error: caller.error };

  const commandType = normalizeCommandType(type);
  if (!commandType) {
    return { error: `Unsupported command type: ${type}` };
  }

  const adminSupabase = createAdminClient();

  const { data: device, error: deviceError } = await adminSupabase
    .from("devices")
    .select("id, org_id")
    .eq("id", deviceId)
    .maybeSingle();

  if (deviceError) return { error: deviceError.message };

  if (!device) {
    return { error: "Device not found." };
  }

  const scope = await requireOrgScope(device.org_id, ["editor", "admin", "owner"]);
  if (!scope.ok) return { error: scope.error };

  // Update desired status on device record immediately & broadcast simultaneously
  const deviceUpdatePayload: Record<string, unknown> = {};
  if (commandType === "play" || commandType === "enter_kiosk") {
    deviceUpdatePayload.kiosk_desired = true;
    deviceUpdatePayload.kiosk_active = true;
    deviceUpdatePayload.paused = false;
  } else if (commandType === "stop") {
    // Canonical stop behavior: leave kiosk and pause playback.
    deviceUpdatePayload.kiosk_desired = false;
    deviceUpdatePayload.kiosk_active = false;
    deviceUpdatePayload.paused = true;
  } else if (commandType === "exit_kiosk") {
    // Leaving kiosk does not itself stop the ad loop.
    deviceUpdatePayload.kiosk_desired = false;
    deviceUpdatePayload.kiosk_active = false;
  } else if (commandType === "pause") {
    deviceUpdatePayload.paused = true;
  } else if (commandType === "resume") {
    deviceUpdatePayload.paused = false;
  }

  const updatePromise =
    Object.keys(deviceUpdatePayload).length > 0
      ? adminSupabase
          .from("devices")
          .update(deviceUpdatePayload)
          .eq("id", deviceId)
          .eq("org_id", device.org_id)
      : Promise.resolve({ error: null });

  const insertPromise = adminSupabase
    .from("device_commands")
    .insert({
      org_id: device.org_id,
      device_id: deviceId,
      type: commandType as "sync_now",
      payload,
      status: "pending",
      created_by: caller.user.id,
      expires_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    })
    .select()
    .single();

  const [updateResult, cmdResult] = await Promise.all([
    updatePromise,
    insertPromise,
    broadcastDeviceCommand(deviceId, commandType, payload),
  ]);

  if (updateResult.error) {
    return { error: updateResult.error.message };
  }
  if (cmdResult.error) {
    return { error: cmdResult.error.message };
  }

  await logAuditEvent({
    orgId: device.org_id,
    actorEmail: caller.user.email || "operator",
    action: `device_command_${commandType}`,
    entityType: "device",
    entityId: deviceId,
    metadata: { commandType, commandId: cmdResult.data?.id },
  });

  revalidatePath(`/devices/${deviceId}`);
  return { success: true, command: cmdResult.data };
}

export async function generateNewPairingCode(deviceId: string) {
  // Platform-role check only; the org role is enforced by requireOrgScope below.
  const caller = await requireRole();
  if (!caller.ok) return { error: caller.error };

  const adminSupabase = createAdminClient();
  const { data: device, error: deviceError } = await adminSupabase
    .from("devices")
    .select("org_id")
    .eq("id", deviceId)
    .maybeSingle();

  if (deviceError) return { error: deviceError.message };
  if (!device) return { error: "Device not found" };

  const scope = await requireOrgScope(device.org_id, ["editor", "admin", "owner"]);
  if (!scope.ok) return { error: scope.error };

  // Invalidate any outstanding codes for this device first.
  await adminSupabase
    .from("pairing_codes")
    .update({ used_at: new Date().toISOString() })
    .eq("device_id", deviceId)
    .is("used_at", null);

  const pairingCode = generatePairingCode();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const { error } = await adminSupabase.from("pairing_codes").insert(
    pairingCodeHashes(pairingCode).map((codeHash) => ({
      org_id: device.org_id,
      device_id: deviceId,
      code_hash: codeHash,
      expires_at: expiresAt,
    }))
  );

  if (error) return { error: error.message };

  revalidatePath(`/devices/${deviceId}`);
  return { success: true, pairing_code: pairingCode, expires_at: expiresAt };
}

export async function revokeDevice(deviceId: string) {
  // Platform-role check only; the org role is enforced by requireOrgScope below.
  const caller = await requireRole();
  if (!caller.ok) return { error: caller.error };

  const adminSupabase = createAdminClient();
  const { data: device, error: deviceError } = await adminSupabase
    .from("devices")
    .select("id, org_id")
    .eq("id", deviceId)
    .maybeSingle();

  if (deviceError) return { error: deviceError.message };
  if (!device) return { error: "Device not found." };

  const scope = await requireOrgScope(device.org_id, ["editor", "admin", "owner"]);
  if (!scope.ok) return { error: scope.error };

  const now = new Date().toISOString();
  const [{ error: deviceRevokeError }, { error: credentialError }] = await Promise.all([
    adminSupabase
      .from("devices")
      .update({ status: "revoked", kiosk_desired: false, kiosk_active: false })
      .eq("id", deviceId)
      .eq("org_id", device.org_id),
    adminSupabase
      .from("device_credentials")
      .update({ revoked_at: now })
      .eq("device_id", deviceId),
  ]);

  if (deviceRevokeError || credentialError) {
    return { error: deviceRevokeError?.message || credentialError?.message || "Failed to revoke device." };
  }

  await adminSupabase
    .from("pairing_codes")
    .update({ used_at: now })
    .eq("device_id", deviceId)
    .is("used_at", null);

  await logAuditEvent({
    orgId: device.org_id,
    actorEmail: scope.user.email || "operator",
    action: "device_revoked",
    entityType: "device",
    entityId: deviceId,
  });

  revalidatePath("/devices");
  revalidatePath(`/devices/${deviceId}`);
  return { success: true };
}

export async function deleteDevice(deviceId: string) {
  // Platform-role check only; the org role is enforced by requireOrgScope below.
  const caller = await requireRole();
  if (!caller.ok) return { error: caller.error };

  const adminSupabase = createAdminClient();
  const { data: device, error: deviceError } = await adminSupabase
    .from("devices")
    .select("id, org_id")
    .eq("id", deviceId)
    .maybeSingle();

  if (deviceError) return { error: deviceError.message };
  if (!device) return { error: "Device not found." };

  const scope = await requireOrgScope(device.org_id, ["editor", "admin", "owner"]);
  if (!scope.ok) return { error: scope.error };

  const { error } = await adminSupabase
    .from("devices")
    .delete()
    .eq("id", deviceId)
    .eq("org_id", device.org_id);

  if (error) return { error: error.message };

  await logAuditEvent({
    orgId: device.org_id,
    actorEmail: scope.user.email || "operator",
    action: "device_deleted",
    entityType: "device",
    entityId: deviceId,
  });

  revalidatePath("/devices");
  return { success: true };
}

export async function getEmergencyRecoveryCode(deviceId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required" };

  // Fetch credentials counter
  const { data: creds, error } = await supabase
    .from("device_credentials")
    .select("recovery_counter_last_used")
    .eq("device_id", deviceId)
    .maybeSingle();

  if (error || !creds) {
    return { error: "Device credentials not found or device not enrolled yet" };
  }

  const masterSecret = process.env.RECOVERY_MASTER_SECRET || "0000000000000000000000000000000000000000000000000000000000000000";
  const recoveryKey = deriveDeviceRecoveryKey(masterSecret, deviceId);
  const currentCounter = creds.recovery_counter_last_used;

  // Generate valid codes for current counter and window (+1, +2)
  const codeNow = computeRecoveryCode(recoveryKey, currentCounter);
  const codeNext = computeRecoveryCode(recoveryKey, currentCounter + 1);

  return {
    success: true,
    current_counter: currentCounter,
    code_current: codeNow,
    code_next: codeNext,
  };
}

export async function getDeviceGroups() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data: member } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("user_id", user.id)
    .single();

  if (!member) return [];

  const { data: groups } = await supabase
    .from("device_groups")
    .select("id, name, description, created_at")
    .eq("org_id", member.org_id)
    .order("name", { ascending: true });

  return groups || [];
}

export async function createDeviceGroup(name: string, description?: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required" };

  const { data: member } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("user_id", user.id)
    .single();

  if (!member) return { error: "Organization required" };

  const { data, error } = await supabase
    .from("device_groups")
    .insert({
      org_id: member.org_id,
      name: name.trim(),
      description: description?.trim() || null,
    })
    .select()
    .single();

  if (error) return { error: error.message };

  revalidatePath("/groups");
  return { success: true, group: data };
}

export async function deleteDeviceGroup(groupId: string) {
  // Platform-role check only; the org role is enforced by requireOrgScope below.
  const caller = await requireRole();
  if (!caller.ok) return { error: caller.error };

  const adminSupabase = createAdminClient();
  const { data: group, error: groupError } = await adminSupabase
    .from("device_groups")
    .select("id, org_id")
    .eq("id", groupId)
    .maybeSingle();

  if (groupError) return { error: groupError.message };
  if (!group) return { error: "Group not found." };

  const scope = await requireOrgScope(group.org_id, ["editor", "admin", "owner"]);
  if (!scope.ok) return { error: scope.error };

  const { error } = await adminSupabase
    .from("device_groups")
    .delete()
    .eq("id", groupId)
    .eq("org_id", group.org_id);

  if (error) return { error: error.message };

  revalidatePath("/groups");
  return { success: true };
}

export async function toggleScreenPlayback(paused: boolean) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required" };

  const { data: member } = await supabase
    .from("org_members")
    .select("org_id")
    .eq("user_id", user.id)
    .single();

  if (!member) return { error: "Organization required" };

  const { data: updatedDevices, error } = await supabase
    .from("devices")
    .update({ paused })
    .eq("org_id", member.org_id)
    .select("id");

  if (error) return { error: error.message };

  if (updatedDevices && updatedDevices.length > 0) {
    for (const d of updatedDevices) {
      await broadcastDeviceCommand(d.id, paused ? "pause" : "resume");
    }
  }

  revalidatePath("/dashboard");
  return { success: true, paused };
}
