"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Monitor,
  Shield,
  ShieldAlert,
  Lock,
  Unlock,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  Power,
  Tv,
} from "lucide-react";
import {
  loadPlayerCredentials,
  savePlayerCredentials,
  clearPlayerCredentials,
} from "@/lib/device/player-store";
import { createClient } from "@/lib/supabase/client";

// Explicit Device State Machine States
type DeviceState =
  | "INITIALIZING"
  | "UNPAIRED"
  | "PAIRING"
  | "PAIRED_IDLE"
  | "PLAYING"
  | "LOCKED"
  | "REVOKED_EXPIRED";

interface PlayerItem {
  id: string;
  title: string;
  type: "image" | "video" | "website" | "url" | "instagram";
  url: string;
  instagram_url?: string;
  poster?: string;
  durationSeconds: number;
}

const WEB_PLAYER_ITEM_TYPES = new Set(["website", "url", "instagram"]);

export default function StandeePlayerPage() {
  const [deviceState, setDeviceState] = useState<DeviceState>("INITIALIZING");
  const [deviceId, setDeviceId] = useState<string>("");
  const [deviceToken, setDeviceToken] = useState<string>("");
  const [deviceName, setDeviceName] = useState<string>("Standee Screen");
  const [orgName, setOrgName] = useState<string>("AdScreen Display");

  // Pairing inputs & error states
  const [pinInput, setPinInput] = useState<string>("");
  const [pairingError, setPairingError] = useState<string | null>(null);
  const [isPairingLoading, setIsPairingLoading] = useState<boolean>(false);

  // Playback items & loop
  const [items, setItems] = useState<PlayerItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isPausedByAdmin, setIsPausedByAdmin] = useState<boolean>(false);
  const [platformInfo, setPlatformInfo] = useState<{
    os: string;
    resolution: string;
  }>({ os: "Windows (x64)", resolution: "1920x1080" });

  // Emergency Kiosk Unlock State
  const [showUnlockModal, setShowUnlockModal] = useState<boolean>(false);
  const [enteredUnlockPin, setEnteredUnlockPin] = useState<string>("");
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const clickCountRef = useRef<number>(0);
  const clickTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Media refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const imageTimerRef = useRef<NodeJS.Timeout | null>(null);

  // 1. Detect platform & resolution on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const ua = navigator.userAgent;
      let os = "Windows (x64)";
      if (ua.includes("Android")) os = "Android Standee";
      else if (ua.includes("Mac")) os = "macOS";
      else if (ua.includes("Linux")) os = "Linux Display";
      else if (ua.includes("iPhone") || ua.includes("iPad")) os = "iOS";

      const res = `${window.screen.width}x${window.screen.height}`;
      setPlatformInfo({ os, resolution: res });

      // Generate or retrieve persistent local device client ID
      let localId = localStorage.getItem("adscreen_standee_local_id");
      if (!localId) {
        localId = `STD-W11-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
        localStorage.setItem("adscreen_standee_local_id", localId);
      }
      setDeviceId(localId);
    }
  }, []);

  // 2. Load stored encrypted credentials on app start
  useEffect(() => {
    async function initAuth() {
      try {
        const stored = await loadPlayerCredentials();
        if (stored && stored.deviceId && stored.deviceToken) {
          setDeviceId(stored.deviceId);
          setDeviceToken(stored.deviceToken);
          setDeviceName(stored.deviceName || "Standee Screen");
          setOrgName(stored.orgName || "AdScreen Network");

          // Verify token against server via heartbeat
          try {
            const res = await fetch("/api/v1/player/heartbeat", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${stored.deviceToken}`,
                "X-Device-Id": stored.deviceId,
              },
              body: JSON.stringify({}),
            });

            if (res.ok) {
              const hbData = await res.json().catch(() => ({}));
              if (hbData.paused) setIsPausedByAdmin(true);
              if (hbData.kioskDesired === false) setDeviceState("PAIRED_IDLE");
              await fetchManifest(stored.deviceId, stored.deviceToken);
              return;
            } else {
              const errData = await res.json().catch(() => ({}));
              if (errData.error === "DEVICE_REVOKED") {
                await clearPlayerCredentials();
                setDeviceState("REVOKED_EXPIRED");
                setTimeout(() => setDeviceState("UNPAIRED"), 3500);
                return;
              }
            }
          } catch (netErr) {
            // Offline Grace Period check: allow playback if validated within last 48 hours
            const GRACE_PERIOD_MS = 48 * 3600 * 1000;
            if (Date.now() - (stored.lastValidatedAt || 0) < GRACE_PERIOD_MS) {
              setDeviceState("PAIRED_IDLE");
              return;
            } else {
              setPairingError("Offline grace period expired. Connect to internet to re-verify license.");
              setDeviceState("UNPAIRED");
              return;
            }
          }
        }
        // No stored token -> UNPAIRED
        setDeviceState("UNPAIRED");
      } catch (e) {
        console.warn("Storage init exception:", e);
        setDeviceState("UNPAIRED");
      }
    }

    initAuth();
  }, []);

  // 3. Fetch playlist manifest from server
  const fetchManifest = useCallback(
    async (devId: string, token: string) => {
      try {
        const res = await fetch("/api/v1/player/items", {
          cache: "no-store",
          headers: {
            Authorization: `Bearer ${token}`,
            "X-Device-Id": devId,
          },
        });

        if (!res.ok) {
          if (res.status === 401) {
            await clearPlayerCredentials();
            setDeviceState("REVOKED_EXPIRED");
            setTimeout(() => setDeviceState("UNPAIRED"), 3000);
            return;
          }
          return;
        }

        const data = await res.json();
        if (data.isPaused) {
          setIsPausedByAdmin(true);
        } else {
          setIsPausedByAdmin(false);
        }

        if (data.orgName) setOrgName(data.orgName);
        if (data.deviceName) setDeviceName(data.deviceName);

        if (data.items && Array.isArray(data.items) && data.items.length > 0) {
          setItems(data.items);
          if (data.kioskDesired === false) {
            setDeviceState("PAIRED_IDLE");
          } else {
            // Transition to PLAYING or LOCKED
            setDeviceState((prev) => (prev === "LOCKED" ? "LOCKED" : "PLAYING"));
          }
        } else {
          setItems([]);
          setDeviceState("PAIRED_IDLE");
        }
      } catch (err) {
        console.error("Failed to load player manifest:", err);
      }
    },
    []
  );

  // Synchronized state refs for 0-latency polling & command execution
  const deviceStateRef = useRef<DeviceState>(deviceState);
  deviceStateRef.current = deviceState;

  const deviceIdRef = useRef<string>(deviceId);
  deviceIdRef.current = deviceId;

  const deviceTokenRef = useRef<string>(deviceToken);
  deviceTokenRef.current = deviceToken;

  const isPausedRef = useRef<boolean>(isPausedByAdmin);
  isPausedRef.current = isPausedByAdmin;

  const currentItemRef = useRef<PlayerItem | undefined>(items[currentIndex]);
  currentItemRef.current = items[currentIndex];

  // 4. Remote Command Handler (Ultra-low latency command execution)
  const handleDeviceCommand = useCallback(
    async (cmd: { id?: string; type: string; payload?: any }) => {
      try {
        let ackStatus = "succeeded";
        let errMsg: string | undefined;

        switch (cmd.type) {
          case "sync_now":
          case "set_playlist":
            if (deviceIdRef.current && deviceTokenRef.current) {
              await fetchManifest(deviceIdRef.current, deviceTokenRef.current);
            }
            break;
          case "pause":
            setIsPausedByAdmin(true);
            if (videoRef.current) {
              videoRef.current.pause();
            }
            if (imageTimerRef.current) {
              clearTimeout(imageTimerRef.current);
            }
            break;
          case "resume":
          case "play":
            setIsPausedByAdmin(false);
            if (videoRef.current) {
              videoRef.current.play().catch(() => {});
            }
            if (deviceStateRef.current === "PAIRED_IDLE") {
              setDeviceState("LOCKED");
              if (deviceIdRef.current && deviceTokenRef.current) {
                await fetchManifest(deviceIdRef.current, deviceTokenRef.current);
              }
            }
            break;
          case "stop":
          case "exit_kiosk":
            // Stop ads and return to standby screen immediately
            setIsPausedByAdmin(false);
            if (videoRef.current) {
              videoRef.current.pause();
            }
            if (imageTimerRef.current) {
              clearTimeout(imageTimerRef.current);
            }
            setDeviceState("PAIRED_IDLE");
            break;
          case "enter_kiosk":
          case "start":
            setIsPausedByAdmin(false);
            setDeviceState("LOCKED");
            if (deviceIdRef.current && deviceTokenRef.current) {
              await fetchManifest(deviceIdRef.current, deviceTokenRef.current);
            }
            break;
          case "update_pin_policy":
            break;
          case "reboot":
          case "restart_player":
            window.location.reload();
            break;
          default:
            ackStatus = "acknowledged";
            break;
        }

        // Acknowledge command if it has an id
        if (cmd.id && deviceTokenRef.current && deviceIdRef.current) {
          await fetch("/api/v1/player/commands/ack", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${deviceTokenRef.current}`,
              "X-Device-Id": deviceIdRef.current,
            },
            body: JSON.stringify({
              commandId: cmd.id,
              status: ackStatus,
              errorMessage: errMsg,
            }),
          }).catch(console.warn);
        }
      } catch (e: any) {
        console.error("Command execution error:", e);
      }
    },
    [fetchManifest]
  );

  const isPlayerPaired = Boolean(
    deviceId &&
      deviceToken &&
      (deviceState === "PAIRED_IDLE" || deviceState === "PLAYING" || deviceState === "LOCKED")
  );

  // 5. Ultra-Low-Latency Heartbeat Polling (every 1.5 seconds, stable refs)
  useEffect(() => {
    if (!isPlayerPaired) {
      return;
    }

    const interval = setInterval(async () => {
      const devId = deviceIdRef.current;
      const devTok = deviceTokenRef.current;
      if (!devId || !devTok) return;

      try {
        const res = await fetch("/api/v1/player/heartbeat", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${devTok}`,
            "X-Device-Id": devId,
          },
          body: JSON.stringify({
            kioskActive: deviceStateRef.current === "LOCKED" || deviceStateRef.current === "PLAYING",
            currentItem: currentItemRef.current?.title || null,
          }),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          if (errData.error === "DEVICE_REVOKED") {
            await clearPlayerCredentials();
            setDeviceState("REVOKED_EXPIRED");
            setTimeout(() => setDeviceState("UNPAIRED"), 3500);
            return;
          }
        } else {
          const data = await res.json();

          // Instant ground-truth synchronization
          if (typeof data.paused === "boolean") {
            if (data.paused !== isPausedRef.current) {
              setIsPausedByAdmin(data.paused);
              if (data.paused && videoRef.current) {
                videoRef.current.pause();
              } else if (!data.paused && videoRef.current) {
                videoRef.current.play().catch(() => {});
              }
            }
          }

          if (data.kioskDesired === false && (deviceStateRef.current === "LOCKED" || deviceStateRef.current === "PLAYING")) {
            setDeviceState("PAIRED_IDLE");
            if (videoRef.current) videoRef.current.pause();
            if (imageTimerRef.current) clearTimeout(imageTimerRef.current);
          } else if (data.kioskDesired === true && deviceStateRef.current === "PAIRED_IDLE") {
            setDeviceState("LOCKED");
            fetchManifest(devId, devTok);
          }

          if (data.commands && data.commands.length > 0) {
            for (const cmd of data.commands) {
              await handleDeviceCommand(cmd);
            }
          }
        }
      } catch (err) {
        // Silently continue offline loop
      }
    }, 1500);

    return () => clearInterval(interval);
  }, [deviceId, deviceToken, isPlayerPaired, handleDeviceCommand, fetchManifest]);

  // 6. Sub-50ms Instant Realtime Push via Supabase Broadcast Websockets
  useEffect(() => {
    if (!isPlayerPaired || !deviceId) return;

    try {
      const supabase = createClient();
      const channel = supabase
        .channel(`standee_${deviceId}`)
        .on("broadcast", { event: "device_command" }, async (eventPayload) => {
          if (eventPayload?.payload) {
            await handleDeviceCommand(eventPayload.payload);
          }
        })
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    } catch (e) {
      console.warn("Realtime broadcast subscription error:", e);
    }
  }, [deviceId, isPlayerPaired, handleDeviceCommand]);

  // 6. Handle Pairing Submission
  const handlePairSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = pinInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!/^[A-Z0-9]{6}$/.test(cleanPin)) {
      setPairingError("Please enter the 6-character pairing code.");
      return;
    }

    setPairingError(null);
    setIsPairingLoading(true);
    setDeviceState("PAIRING");

    try {
      const res = await fetch("/api/v1/player/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pin: cleanPin,
          deviceName: `${platformInfo.os.includes("Win") ? "Windows Standee" : "Android Standee"} (${deviceId.substring(0, 8)})`,
          platform: platformInfo.os.toLowerCase().includes("win") ? "windows" : "android",
          osVersion: platformInfo.os,
          resolution: platformInfo.resolution,
          appVersion: "1.0.0",
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        setPairingError(data.message || "Invalid or expired pairing code.");
        setDeviceState("UNPAIRED");
        setIsPairingLoading(false);
        return;
      }

      // Pairing Success: Save encrypted credentials
      setDeviceId(data.deviceId);
      setDeviceToken(data.deviceToken);
      setDeviceName(data.deviceName || "Standee Screen");
      setOrgName(data.orgName || "AdScreen Network");

      await savePlayerCredentials({
        deviceId: data.deviceId,
        deviceToken: data.deviceToken,
        deviceName: data.deviceName || "Standee Screen",
        orgId: data.orgId,
        orgName: data.orgName || "AdScreen Network",
        lastValidatedAt: Date.now(),
      });

      setIsPairingLoading(false);
      // Fetch initial playlist
      await fetchManifest(data.deviceId, data.deviceToken);
    } catch (err: any) {
      setPairingError(err.message || "Network error. Please check your internet connection.");
      setDeviceState("UNPAIRED");
      setIsPairingLoading(false);
    }
  };

  // 7. Advance Playlist Loop
  const advanceToNext = useCallback(() => {
    setItems((currentItems) => {
      if (currentItems.length <= 1) return currentItems;
      setCurrentIndex((prev) => (prev + 1) % currentItems.length);
      return currentItems;
    });
  }, []);

  const currentItem = items[currentIndex];

  // Image loop timer
  useEffect(() => {
    if (deviceState !== "PLAYING" && deviceState !== "LOCKED") return;
    if (!currentItem || isPausedByAdmin) return;

    if (currentItem.type === "image") {
      const durationMs = (currentItem.durationSeconds || 10) * 1000;
      if (imageTimerRef.current) clearTimeout(imageTimerRef.current);
      imageTimerRef.current = setTimeout(() => {
        advanceToNext();
      }, durationMs);

      return () => {
        if (imageTimerRef.current) clearTimeout(imageTimerRef.current);
      };
    }
  }, [currentItem, deviceState, isPausedByAdmin, advanceToNext]);

  // Video end handler
  const handleVideoEnded = () => {
    advanceToNext();
  };

  // 8. Kiosk Input Locking logic (in LOCKED state)
  useEffect(() => {
    if (deviceState !== "LOCKED") return;

    // Prevent context menu (right click)
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      return false;
    };

    // Block keyboard exits (Alt+F4, Ctrl+W, Esc, F11, Space, etc.)
    const handleKeyDown = (e: KeyboardEvent) => {
      // Swallows kiosk escapes
      if (
        e.key === "Escape" ||
        e.key === "F11" ||
        (e.altKey && e.key === "F4") ||
        (e.ctrlKey && e.key.toLowerCase() === "w") ||
        e.key === "Tab"
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    window.addEventListener("contextmenu", handleContextMenu);
    window.addEventListener("keydown", handleKeyDown, true);

    return () => {
      window.removeEventListener("contextmenu", handleContextMenu);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [deviceState]);

  // Screen Wake Lock API (keeps standee display awake 24/7)
  useEffect(() => {
    let wakeLockSentinel: any = null;

    async function acquireWakeLock() {
      try {
        if ("wakeLock" in navigator && (deviceState === "PLAYING" || deviceState === "LOCKED")) {
          wakeLockSentinel = await (navigator as any).wakeLock.request("screen");
        }
      } catch {
        // Ignored if unsupported or visibility changes
      }
    }

    acquireWakeLock();

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        acquireWakeLock();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (wakeLockSentinel) {
        wakeLockSentinel.release().catch(() => {});
      }
    };
  }, [deviceState]);

  // 9. Emergency Unlock Modal Trigger (5 rapid taps/clicks anywhere on screen)
  const handleScreenClick = () => {
    if (deviceState !== "LOCKED") return;

    clickCountRef.current += 1;
    if (clickTimerRef.current) clearTimeout(clickTimerRef.current);

    if (clickCountRef.current >= 5) {
      clickCountRef.current = 0;
      setShowUnlockModal(true);
      setEnteredUnlockPin("");
      setUnlockError(null);
    } else {
      clickTimerRef.current = setTimeout(() => {
        clickCountRef.current = 0;
      }, 1500);
    }
  };

  // Validate Emergency Unlock PIN via Secure Server API (never client JS)
  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enteredUnlockPin.trim()) return;

    try {
      const res = await fetch("/api/v1/player/emergency-unlock", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${deviceToken}`,
          "X-Device-Id": deviceId,
        },
        body: JSON.stringify({ pin: enteredUnlockPin.trim() }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setShowUnlockModal(false);
        setDeviceState("PLAYING");
      } else {
        setUnlockError(data.message || "Invalid emergency unlock PIN.");
        setEnteredUnlockPin("");
      }
    } catch {
      setUnlockError("Server communication failed. Use Admin portal to unlock.");
    }
  };

  // =========================================================================
  // VIEW: INITIALIZING
  // =========================================================================
  if (deviceState === "INITIALIZING") {
    return (
      <div className="fixed inset-0 bg-black flex flex-col items-center justify-center text-white font-sans select-none">
        <div className="w-16 h-16 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center mb-4">
          <Loader2 className="w-8 h-8 text-[#D60002] animate-spin" />
        </div>
        <div className="text-sm font-bold tracking-wider uppercase text-neutral-400">
          AdScreen Standee Kiosk Core
        </div>
        <div className="text-xs text-neutral-600 mt-1">Checking secure credentials vault...</div>
      </div>
    );
  }

  // =========================================================================
  // VIEW: REVOKED / EXPIRED
  // =========================================================================
  if (deviceState === "REVOKED_EXPIRED") {
    return (
      <div className="fixed inset-0 bg-neutral-950 flex flex-col items-center justify-center text-white font-sans p-6 select-none">
        <div className="w-20 h-20 rounded-3xl bg-red-950/60 border border-red-600 flex items-center justify-center mb-6 text-[#D60002] shadow-2xl animate-pulse">
          <ShieldAlert className="w-10 h-10" />
        </div>
        <span className="px-3.5 py-1 rounded-full bg-red-900/40 text-red-400 border border-red-700/50 text-xs font-bold uppercase tracking-wider mb-3">
          Authorization Revoked
        </span>
        <h1 className="text-2xl sm:text-3xl font-black text-white text-center mb-2">
          Standee Screen Disconnected
        </h1>
        <p className="text-xs sm:text-sm text-neutral-400 text-center max-w-md leading-relaxed mb-6">
          This display has been revoked or removed by the network owner. All local cached credentials have been wiped.
        </p>
        <div className="text-xs text-neutral-600">Returning to pairing screen...</div>
      </div>
    );
  }

  // =========================================================================
  // VIEW: UNPAIRED & PAIRING SCREEN (ZERO DEMO MEDIA)
  // =========================================================================
  if (deviceState === "UNPAIRED" || deviceState === "PAIRING") {
    return (
      <div className="fixed inset-0 bg-neutral-950 flex flex-col justify-between p-6 sm:p-12 text-white font-sans select-none overflow-y-auto">
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-neutral-800/80 pb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#D60002] flex items-center justify-center font-black text-white text-lg shadow-md">
              A
            </div>
            <div>
              <div className="font-black text-base tracking-tight text-white uppercase">
                AdScreen Platform
              </div>
              <div className="text-[11px] text-neutral-400 font-medium">
                Digital Standee &amp; Screen Player
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            <span className="text-xs font-semibold text-amber-300">
              Ready to Pair
            </span>
          </div>
        </div>

        {/* Central Pairing Box */}
        <div className="max-w-md w-full mx-auto my-auto py-8">
          <div className="bg-neutral-900/90 border border-neutral-800 rounded-3xl p-8 sm:p-10 shadow-2xl backdrop-blur-sm text-center">
            <div className="w-16 h-16 rounded-2xl bg-neutral-800/80 border border-neutral-700 mx-auto flex items-center justify-center text-[#D60002] mb-6 shadow-inner">
              <Monitor className="w-8 h-8" />
            </div>

            <h2 className="text-2xl font-black text-white tracking-tight mb-2">
              Connect This Screen
            </h2>

            <p className="text-xs text-neutral-400 leading-relaxed mb-6">
              Enter the 6-character pairing code from your Client Portal under{" "}
              <strong className="text-neutral-200">Screens &gt; Pair Standee</strong> to link this display.
            </p>

            {pairingError && (
              <div className="mb-5 p-3 rounded-xl bg-red-950/60 border border-red-700/60 text-xs text-red-300 flex items-center gap-2 text-left">
                <AlertCircle className="w-4 h-4 shrink-0 text-[#D60002]" />
                <span>{pairingError}</span>
              </div>
            )}

            <form onSubmit={handlePairSubmit} className="space-y-4">
              <div>
                <input
                  type="text"
                  maxLength={6}
                  placeholder="A1B2C3"
                  value={pinInput}
                  onChange={(e) =>
                    setPinInput(
                      e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6)
                    )
                  }
                  disabled={isPairingLoading}
                  className="w-full text-center text-xl sm:text-2xl tracking-[0.2em] font-mono font-black py-4 px-4 bg-neutral-950 border-2 border-neutral-700 rounded-2xl text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#D60002] transition"
                  autoFocus
                />
              </div>

              <button
                type="submit"
                disabled={isPairingLoading || !pinInput.trim()}
                className="w-full py-4 px-6 bg-[#D60002] hover:bg-red-700 disabled:opacity-50 text-white text-xs font-black uppercase tracking-wider rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {isPairingLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Connecting...</span>
                  </>
                ) : (
                  <span>Pair &amp; Connect Screen</span>
                )}
              </button>
            </form>

            <div className="mt-6 pt-6 border-t border-neutral-800 text-[11px] text-neutral-400 leading-relaxed">
              Device ID: <span className="font-mono text-neutral-200 font-bold">{deviceId}</span>
            </div>
          </div>
        </div>

        {/* Footer Technical Metadata */}
        <div className="border-t border-neutral-800/80 pt-4 flex flex-col sm:flex-row items-center justify-between text-[11px] text-neutral-500 gap-2">
          <div className="flex items-center gap-4">
            <span>OS: <strong className="text-neutral-400 font-medium">{platformInfo.os}</strong></span>
            <span>Display: <strong className="text-neutral-400 font-medium">{platformInfo.resolution}</strong></span>
          </div>
          <div>
            <span>AdScreen Standee Player v1.0</span>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW: PAIRED_IDLE (Connected, but no ads dispatched yet)
  // =========================================================================
  if (deviceState === "PAIRED_IDLE" || (items.length === 0 && (deviceState === "PLAYING" || deviceState === "LOCKED"))) {
    return (
      <div className="fixed inset-0 bg-neutral-950 flex flex-col justify-between p-6 sm:p-12 text-white font-sans select-none">
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-neutral-800 pb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#D60002] flex items-center justify-center font-black text-white text-lg shadow-md">
              A
            </div>
            <div>
              <div className="font-black text-base tracking-tight text-white uppercase">
                {orgName}
              </div>
              <div className="text-[11px] text-neutral-400 font-medium">
                {deviceName}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-950/60 border border-emerald-700/50">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-semibold text-emerald-300">
              Connected &amp; Ready
            </span>
          </div>
        </div>

        {/* Center Standby Card */}
        <div className="max-w-lg w-full mx-auto my-auto text-center py-8">
          <div className="w-20 h-20 rounded-3xl bg-neutral-900 border border-neutral-800 mx-auto flex items-center justify-center text-[#D60002] mb-6 shadow-2xl">
            <Tv className="w-10 h-10" />
          </div>

          <span className="px-3 py-1 rounded-full bg-neutral-900 border border-neutral-800 text-xs font-bold text-neutral-400 uppercase tracking-wider mb-4 inline-block">
            Standby Mode Active
          </span>

          <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight mb-3">
            Screen Connected
          </h2>

          <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed mb-8 max-w-md mx-auto">
            This display is linked to <strong className="text-white">{orgName}</strong>.{" "}
            {items.length > 0
              ? "Playback is currently stopped / unlocked. Click Start Ads or Lock Screen from the portal to begin looping."
              : "Once you add creatives in the dashboard, they will loop here automatically."}
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              onClick={() => fetchManifest(deviceId, deviceToken)}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-bold text-neutral-200 transition flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Check for Updates Now</span>
            </button>

            <button
              onClick={() => setDeviceState("LOCKED")}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#D60002] hover:bg-red-700 text-xs font-bold text-white transition flex items-center justify-center gap-2"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Lock Display Mode</span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-neutral-800 pt-4 flex items-center justify-between text-[11px] text-neutral-500">
          <div>
            Standby ID: <span className="font-mono text-neutral-300">{deviceId}</span>
          </div>
          <div>
            Sync: <span className="text-green-400 font-bold">Realtime Instant Push Active</span>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW: PLAYING & LOCKED (Fullscreen Edge-to-Edge Ads Loop, Zero Visible Controls)
  // =========================================================================
  return (
    <div
      onClick={handleScreenClick}
      className={`fixed inset-0 bg-black overflow-hidden select-none ${
        deviceState === "LOCKED" ? "cursor-none" : ""
      }`}
    >
      {/* Fullscreen Media Renderer */}
      {currentItem && (
        <div className="w-full h-full flex items-center justify-center bg-black">
          {currentItem.type === "video" ? (
            <video
              ref={videoRef}
              key={currentItem.id}
              src={currentItem.url}
              autoPlay
              playsInline
              muted
              onEnded={handleVideoEnded}
              className="w-full h-full object-contain"
            />
          ) : WEB_PLAYER_ITEM_TYPES.has(currentItem.type) ? (
            <iframe
              key={currentItem.id}
              src={currentItem.url}
              title={currentItem.title || "Web Ad Creative"}
              className="w-full h-full border-0"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              allow="autoplay; fullscreen"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={currentItem.id}
              src={currentItem.url}
              alt={currentItem.title || "Ad Creative"}
              className="w-full h-full object-contain"
            />
          )}
        </div>
      )}

      {/* Paused by Admin Banner (if device is remotely paused) */}
      {isPausedByAdmin && (
        <div className="absolute inset-0 bg-black/85 backdrop-blur-md flex flex-col items-center justify-center text-white p-6 z-20">
          <div className="w-16 h-16 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center text-[#D60002] mb-4">
            <Power className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black uppercase tracking-tight mb-1">
            Display Paused by Administrator
          </h2>
          <p className="text-xs text-neutral-400">
            Playback is paused remotely. Resumes automatically when unpaused.
          </p>
        </div>
      )}

      {/* Hidden Emergency Unlock Corner Trigger (Tap 5 times or click here) */}
      <div
        onClick={(e) => {
          e.stopPropagation();
          setShowUnlockModal(true);
        }}
        className="absolute top-0 right-0 w-16 h-16 z-30 opacity-0 hover:opacity-10 transition-opacity flex items-center justify-center cursor-pointer"
        title="Emergency Kiosk Unlock"
      >
        <Lock className="w-4 h-4 text-white" />
      </div>

      {/* Emergency Kiosk Unlock PIN Modal */}
      {showUnlockModal && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-0 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 z-50 cursor-auto"
        >
          <div className="max-w-sm w-full bg-neutral-900 border border-neutral-800 rounded-3xl p-6 sm:p-8 text-center shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-neutral-800 border border-neutral-700 flex items-center justify-center text-[#D60002] mx-auto mb-4">
              <KeyRound className="w-7 h-7" />
            </div>

            <h3 className="text-lg font-black text-white tracking-tight mb-1">
              Screen Kiosk Locked
            </h3>
            <p className="text-xs text-neutral-400 mb-5 leading-relaxed">
              Enter your Emergency Exit PIN to unlock physical controls or change display settings.
            </p>

            {unlockError && (
              <div className="mb-4 p-2.5 rounded-xl bg-red-950/60 border border-red-700/60 text-xs text-red-300">
                {unlockError}
              </div>
            )}

            <form onSubmit={handleUnlockSubmit} className="space-y-4">
              <input
                type="password"
                maxLength={6}
                placeholder="ENTER UNLOCK PIN"
                value={enteredUnlockPin}
                onChange={(e) => setEnteredUnlockPin(e.target.value)}
                autoFocus
                className="w-full text-center text-xl tracking-[0.3em] font-mono font-bold py-3 px-4 bg-neutral-950 border-2 border-neutral-700 rounded-xl text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#D60002]"
              />

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowUnlockModal(false)}
                  className="w-1/2 py-2.5 px-3 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-bold rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-1/2 py-2.5 px-3 bg-[#D60002] hover:bg-red-700 text-white text-xs font-bold rounded-xl transition"
                >
                  Unlock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
