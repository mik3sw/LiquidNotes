import { toast } from "sonner"
import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification"

let granted: boolean | null = null

/** Resolve (and cache) OS notification permission, requesting it if needed. */
export async function ensureNotificationPermission(): Promise<boolean> {
  if (granted) return true
  let ok = false
  try {
    ok = await isPermissionGranted()
    if (!ok) ok = (await requestPermission()) === "granted"
  } catch {
    ok = false
  }
  granted = ok
  return ok
}

/**
 * Surface a message as an always-visible in-app toast, plus a native OS
 * notification when permission allows (best-effort). The toast is what
 * guarantees the user sees it: native notifications silently no-op in common
 * setups (denied permission, Focus/Do-Not-Disturb, unsigned `tauri dev` build).
 */
export async function notify(title: string, body: string): Promise<void> {
  toast(title, { description: body, duration: 15000 })
  try {
    if (await ensureNotificationPermission()) sendNotification({ title, body })
  } catch {
    /* The toast already delivered the message. */
  }
}
