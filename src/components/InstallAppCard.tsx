"use client";

import React, { useEffect, useState } from "react";
import { Download, ExternalLink, Share, Smartphone, AlertTriangle } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallAppCard({ compact = false }: { compact?: boolean }) {
  const [platform, setPlatform] = useState<"ios" | "android" | "desktop">("desktop");
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const apkUrl = process.env.NEXT_PUBLIC_ANDROID_APK_URL || "";

  useEffect(() => {
    if (typeof window === "undefined") return;
    const ua = navigator.userAgent || "";
    const ios = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const android = /Android/i.test(ua);
    setPlatform(ios ? "ios" : android ? "android" : "desktop");

    // Detect Zalo, Messenger, Facebook, Line, TikTok in-app WebViews (block GPS / PWA install on iOS)
    const inApp = /Zalo|FBAN|FBAV|Instagram|Line\/|MicroMessenger|TikTok/i.test(ua);
    setIsInAppBrowser(inApp);

    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsStandalone(Boolean(standalone));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
  }, []);

  if (isStandalone) return null;

  async function triggerAndroidPwaInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  }

  function copyLinkForSafari() {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href).then(() => {
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 2500);
      });
    }
  }

  return (
    <div className={compact ? "space-y-2" : "mt-4 space-y-2.5"}>
      {/* Crucial warning when opened inside Zalo / Messenger on iPhone */}
      {isInAppBrowser && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 shadow-sm">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="space-y-1">
              <div className="font-bold">
                Đang mở trong trình duyệt Zalo / Messenger
              </div>
              <p className="leading-relaxed text-amber-900">
                Trình duyệt trong Zalo thường <strong>chặn định vị GPS</strong> và không cho cài App. Hãy bấm dấu{" "}
                <strong>•••</strong> góc trên phải → chọn{" "}
                <strong>{platform === "ios" ? "Mở bằng Safari" : "Mở bằng Chrome"}</strong> (hoặc copy link mở trực tiếp).
              </p>
              <button
                type="button"
                onClick={copyLinkForSafari}
                className="mt-1 inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white"
              >
                <ExternalLink className="h-3 w-3" />
                {copiedUrl ? "Đã sao chép link ✓" : "Sao chép link để mở Safari/Chrome"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Install without USB Card */}
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 p-3 text-xs text-slate-700">
        <div className="flex items-center gap-2 font-bold text-brand-900">
          <Smartphone className="h-4 w-4 text-brand-700" />
          <span>
            {platform === "ios"
              ? "Cài App trên iPhone (Không cần App Store)"
              : platform === "android"
                ? "Cài App trên Android (Không cần cáp USB)"
                : "Cài App trên iPhone & Android (Không cần cáp USB)"}
          </span>
        </div>

        {platform === "ios" ? (
          <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[11.5px] leading-relaxed text-slate-700">
            <li>
              Mở trang này bằng trình duyệt <strong>Safari</strong>.
            </li>
            <li>
              Bấm nút <Share className="inline h-3.5 w-3.5 text-sky-600" /> <strong>Chia sẻ</strong> ở thanh dưới cùng → chọn{" "}
              <strong>Thêm vào Màn hình chính (Add to Home Screen)</strong> → <strong>Thêm</strong>.
            </li>
            <li>
              Khi chấm công lần đầu, chọn <strong>Cho phép khi dùng ứng dụng</strong> để bật GPS.
            </li>
          </ol>
        ) : platform === "android" ? (
          <div className="mt-2 space-y-2 text-[11.5px]">
            <p className="text-slate-600">
              Cài trực tiếp ra màn hình chính (1 chạm, không cần dây USB):
            </p>
            <div className="flex flex-wrap gap-2">
              {deferredPrompt ? (
                <button
                  type="button"
                  onClick={triggerAndroidPwaInstall}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-800 px-3 py-1.5 text-xs font-bold text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  Cài App ngay (1 chạm)
                </button>
              ) : (
                <span className="text-[11px] text-slate-600">
                  Mở bằng <strong>Chrome</strong> → bấm <strong>⋮</strong> góc trên phải →{" "}
                  <strong>Thêm vào màn hình chính / Cài đặt ứng dụng</strong>.
                </span>
              )}
              {apkUrl && (
                <a
                  href={apkUrl}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-brand-700 bg-white px-3 py-1.5 text-xs font-bold text-brand-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Tải file Android (.apk)
                </a>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-600">
            • <strong>iPhone (iOS):</strong> Mở bằng <strong>Safari</strong> → Chia sẻ → <em>Thêm vào Màn hình chính</em>.<br />
            • <strong>Android:</strong> Mở bằng <strong>Chrome</strong> → <strong>⋮</strong> → <em>Cài đặt ứng dụng</em> (hoặc tải file APK trực tiếp từ link).
          </p>
        )}
      </div>
    </div>
  );
}
