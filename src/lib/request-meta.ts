import type { NextRequest } from "next/server";
import { getVietnamDateParts } from "@/lib/time-utils";

export const FUTURE_ALLOWED_STATUS_CODES = new Set(["P", "KL"]);

export function isFutureWorkDate(workDate: string, now: Date = new Date()): boolean {
  const { workDate: todayVN } = getVietnamDateParts(now);
  return workDate > todayVN;
}

export function isStatusAllowedForFutureDate(statusCode: string): boolean {
  return FUTURE_ALLOWED_STATUS_CODES.has(statusCode);
}

function normalizeIp(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed === "::1" || trimmed === "0:0:0:0:0:0:0:1") {
    return "127.0.0.1";
  }
  if (trimmed.startsWith("::ffff:")) {
    return trimmed.slice(7);
  }
  return trimmed;
}

export function extractClientIp(req: NextRequest): string {
  const cfIp = req.headers.get("cf-connecting-ip");
  if (cfIp) {
    const ip = normalizeIp(cfIp);
    if (ip) return ip;
  }

  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0] ?? "";
    const ip = normalizeIp(first);
    if (ip) return ip;
  }

  const realIp = req.headers.get("x-real-ip") ?? req.headers.get("x-client-ip");
  if (realIp) {
    const ip = normalizeIp(realIp);
    if (ip) return ip;
  }

  return "127.0.0.1";
}

export function extractDeviceSummary(req: NextRequest): string {
  const ua = (req.headers.get("user-agent") ?? "").trim();
  if (!ua) return "Không rõ thiết bị";

  if (/Dart\//i.test(ua)) {
    return "App Flutter (Mobile)";
  }

  let browser = "Trình duyệt khác";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = "Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = "Safari";
  else if (/PowerShell/i.test(ua)) browser = "PowerShell/API";
  else if (/curl\//i.test(ua)) browser = "curl/API";

  let os = "";
  if (/iPhone/i.test(ua)) os = "iPhone";
  else if (/iPad/i.test(ua)) os = "iPad";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  return os ? `${browser} · ${os}` : browser;
}
