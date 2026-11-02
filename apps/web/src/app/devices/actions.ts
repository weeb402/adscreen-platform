"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  hashSha256,
  hashPinPbkdf2,
  deriveDeviceRecoveryKey,
  computeRecoveryCode,
} from "@/lib/device/auth";

const PAIRING_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // No 0, 1, I, O to avoid visual confusion

function generatePairingCode(length = 6): string {
  let code = "";
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i++) {
    code += PAIRING_CHARS[bytes[i] % PAIRING_CHARS.length];
  }
  return code;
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
    .from("organization_members")
    .select("org_id, role")
    .eq("user_id", user.id)
    .single();

  if (!member || (member.role !== "owner" && member.role !== "admin" && member.role !== "editor")) {
    return { error: "Insufficient permissions to register devices" };
  }

  // 1. Create Device row
  const { data: device, error: devError } = await supabase
    .from("devices")
    .insert({
      org_id: member.org_id,
      name: formData.name.trim(),
      notes: formData.notes?.trim() || null,
      group_id: formData.group_id || null,
      status: "pending",
      kiosk_desired: true,
    })
    .select()
    .single();

  if (devError || !device) {
    return { error: devError?.message || "Failed to create device" };
  }

  // 2. Generate 6-char pairing code
  const pairingCode = generatePairingCode();
  const codeHash = hashSha256(pairingCode);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15 minutes

  const { error: codeError } = await supabase.from("pairing_codes").insert({
    org_id: member.org_id,
    device_id: device.id,
    code_hash: codeHash,
    expires_at: expiresAt,
  });

  if (codeError) {
    return { error: `Device created, but pairing code failed: ${codeError.message}` };
  }

  // 3. Setup initial PIN policy (default "1234" if not specified)
  const pin = formData.pin?.trim() || "1234";
  const salt = crypto.randomBytes(16);
  const pinHash = hashPinPbkdf2(pin, salt);

  await supabase.from("device_pin_policies").insert({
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
    .from("organization_members")
    .select("org_id")
    .eq("user_id", user.id)
    .single();

  if (!member) return [];

  const { data: devices } = await supabase
    .from("devices")
    .select(`
      id,
      name,
      notes,
      group_id,
      status,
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

  return devices || [];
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
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required" };

  const { data, error } = await supabase
    .from("device_commands")
    .insert({
      device_id: deviceId,
      type: type as any,
      payload,
      status: "pending",
      created_by: user.id,
      expires_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    })
    .select()
    .single();

  if (error) {
    return { error: error.message };
  }

  revalidatePath(`/devices/${deviceId}`);
  return { success: true, command: data };
}

export async function generateNewPairingCode(deviceId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required" };

  const { data: device } = await supabase
    .from("devices")
    .select("org_id")
    .eq("id", deviceId)
    .single();

  if (!device) return { error: "Device not found" };

  const pairingCode = generatePairingCode();
  const codeHash = hashSha256(pairingCode);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const { error } = await supabase.from("pairing_codes").insert({
    org_id: device.org_id,
    device_id: deviceId,
    code_hash: codeHash,
    expires_at: expiresAt,
  });

  if (error) return { error: error.message };

  revalidatePath(`/devices/${deviceId}`);
  return { success: true, pairing_code: pairingCode, expires_at: expiresAt };
}

export async function revokeDevice(deviceId: string) {
  const supabase = await createClient();

  const now = new Date().toISOString();
  await Promise.all([
    supabase.from("devices").update({ status: "revoked" }).eq("id", deviceId),
    supabase.from("device_credentials").update({ revoked_at: now }).eq("device_id", deviceId),
  ]);

  revalidatePath("/devices");
  revalidatePath(`/devices/${deviceId}`);
  return { success: true };
}

export async function deleteDevice(deviceId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("devices").delete().eq("id", deviceId);

  if (error) return { error: error.message };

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
    .from("organization_members")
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
    .from("organization_members")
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
  const supabase = await createClient();
  const { error } = await supabase.from("device_groups").delete().eq("id", groupId);

  if (error) return { error: error.message };

  revalidatePath("/groups");
  return { success: true };
}
