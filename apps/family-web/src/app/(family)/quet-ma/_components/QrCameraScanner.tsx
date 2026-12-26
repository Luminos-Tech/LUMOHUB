"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import jsQR from "jsqr";
import { CameraOff, ImageUp, RefreshCw, ShieldCheck } from "lucide-react";
import { TouchButton } from "@/components/ui/TouchButton";

type CamState = "starting" | "active" | "denied" | "unavailable";

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<Array<{ rawValue?: string }>>;
}

interface QrCameraScannerProps {
  paused: boolean;
  onDetected: (rawText: string) => void;
}

export function QrCameraScanner({ paused, onDetected }: QrCameraScannerProps) {
  const onDetectedRef = useRef(onDetected);
  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pausedRef = useRef(paused);
  const lastDetectAtRef = useRef(0);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const [camState, setCamState] = useState<CamState>("starting");
  const [helperMsg, setHelperMsg] = useState<string | null>(null);
  const [retrySeq, setRetrySeq] = useState(0);

  const stopCamera = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (paused) {
      stopCamera();
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let lastScanMs = 0;
    let detector: BarcodeDetectorLike | null = null;

    if (typeof window !== "undefined" && "BarcodeDetector" in window) {
      try {
        const Ctor = (window as unknown as {
          BarcodeDetector: new (opts: { formats: string[] }) => BarcodeDetectorLike;
        }).BarcodeDetector;
        detector = new Ctor({ formats: ["qr_code"] });
      } catch {
        detector = null;
      }
    }

    const tick = async () => {
      if (cancelled || pausedRef.current) return;
      const now = performance.now();
      const video = videoRef.current;
      if (video && video.readyState >= 2 && now - lastScanMs >= 180 && now - lastDetectAtRef.current >= 1200) {
        lastScanMs = now;
        try {
          let rawText: string | undefined;
          if (detector) {
            const found = await detector.detect(video);
            rawText = found[0]?.rawValue?.trim() || undefined;
          }
          if (!rawText) {
            const vw = video.videoWidth;
            const vh = video.videoHeight;
            if (vw > 0 && vh > 0) {
              const canvas = canvasRef.current ?? document.createElement("canvas");
              canvasRef.current = canvas;
              const scale = Math.min(1, 720 / Math.max(vw, vh));
              canvas.width = Math.max(1, Math.round(vw * scale));
              canvas.height = Math.max(1, Math.round(vh * scale));
              const ctx = canvas.getContext("2d", { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                const decoded = jsQR(imgData.data, canvas.width, canvas.height, {
                  inversionAttempts: "attemptBoth",
                });
                rawText = decoded?.data?.trim() || undefined;
              }
            }
          }
          if (rawText && !cancelled && !pausedRef.current) {
            lastDetectAtRef.current = performance.now();
            onDetectedRef.current(rawText);
          }
        } catch {
          // Ignore transient frame decode failure
        }
      }
      if (!cancelled && !pausedRef.current) {
        rafId = requestAnimationFrame(() => void tick());
      }
    };

    const startCamera = async () => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setCamState("unavailable");
        setHelperMsg("Thiết bị hoặc trình duyệt chưa hỗ trợ camera trực tiếp. Hãy chọn ảnh QR hoặc nhập mã bên dưới.");
        return;
      }
      setCamState("starting");
      setHelperMsg(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCamState("active");
        rafId = requestAnimationFrame(() => void tick());
      } catch (err) {
        const name = err instanceof DOMException ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
          setCamState("denied");
          setHelperMsg("Quyền Camera đang bị chặn. Bạn có thể mở lại quyền Camera ở trình duyệt, hoặc chọn ảnh mã QR / nhập tay.");
        } else {
          setCamState("unavailable");
          setHelperMsg("Không tìm thấy camera sau trên máy này. Hãy chọn ảnh tem QR hoặc nhập mã bằng tay.");
        }
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        stopCamera();
      } else if (!cancelled && !paused) {
        setRetrySeq((s) => s + 1);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    void startCamera();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", onVisibility);
      stopCamera();
    };
  }, [paused, retrySeq, stopCamera]);

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setHelperMsg(null);

    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("IMAGE_LOAD_FAILED"));
        el.src = url;
      });
      const maxDim = 1200;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = canvasRef.current ?? document.createElement("canvas");
      canvasRef.current = canvas;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) {
        setHelperMsg("Không thể xử lý ảnh trên trình duyệt này.");
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h);
      const decoded = jsQR(data.data, w, h, { inversionAttempts: "attemptBoth" });
      if (decoded?.data?.trim()) {
        onDetected(decoded.data.trim());
      } else {
        setHelperMsg("Không tìm thấy mã QR rõ nét trong ảnh vừa chọn. Hãy chụp gần tem QR hơn.");
      }
    } catch {
      setHelperMsg("Không đọc được tệp ảnh đã chọn.");
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const isLive = camState === "active" && !paused;

  return (
    <div className="space-y-3 min-w-0">
      <div
        className={clsx(
          "relative w-full overflow-hidden rounded-card lumo-viewfinder-stage flex items-center justify-center",
          isLive ? "aspect-[4/3] sm:aspect-video" : "min-h-[220px] sm:aspect-video"
        )}
      >
        <video
          ref={videoRef}
          muted
          playsInline
          className={isLive ? "h-full w-full object-cover" : "hidden"}
        />

        {isLive ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="relative h-48 w-48 sm:h-56 sm:w-56 overflow-hidden">
              <span className="absolute top-0 left-0 h-7 w-7 border-t-[3px] border-l-[3px] rounded-tl-xl border-accent-sky" />
              <span className="absolute top-0 right-0 h-7 w-7 border-t-[3px] border-r-[3px] rounded-tr-xl border-accent-sky" />
              <span className="absolute bottom-0 left-0 h-7 w-7 border-b-[3px] border-l-[3px] rounded-bl-xl border-accent-sky" />
              <span className="absolute bottom-0 right-0 h-7 w-7 border-b-[3px] border-r-[3px] rounded-br-xl border-accent-sky" />
              <span className="lumo-scan-line absolute inset-x-3 h-0.5 rounded-full bg-accent-sky shadow-lumo-card" />
            </div>
          </div>
        ) : (
          <div className="w-full p-5 text-center max-w-sm space-y-3">
            <div className="mx-auto h-12 w-12 rounded-full bg-on-accent/10 border border-on-accent/20 text-accent-sky flex items-center justify-center">
              <CameraOff aria-hidden="true" className="h-5 w-5" />
            </div>
            <p className="text-sm font-bold text-on-accent">
              {camState === "starting"
                ? "Đang khởi động camera sau..."
                : camState === "denied"
                  ? "Trình duyệt chưa cấp quyền Camera"
                  : "Chưa sẵn sàng camera trực tiếp"}
            </p>
            <p className="text-xs text-on-accent/80 leading-relaxed">
              {helperMsg ?? "Đưa tem QR của LUMO Hub hoặc LUMO Band vào khung ngắm."}
            </p>
            {camState !== "starting" ? (
              <TouchButton variant="secondary" size="sm" onClick={() => setRetrySeq((s) => s + 1)}>
                <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Thử mở lại Camera</span>
              </TouchButton>
            ) : null}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label="Chọn ảnh chứa mã QR thiết bị LUMO"
          onChange={(e) => void handleImagePick(e)}
        />
        <TouchButton variant="secondary" size="sm" className="min-h-[40px]" onClick={() => fileInputRef.current?.click()}>
          <ImageUp aria-hidden="true" className="h-4 w-4 text-accent-ink" />
          <span>Chọn ảnh mã QR từ máy</span>
        </TouchButton>

        <span className="inline-flex items-start gap-1.5 text-xs text-ink-muted min-w-0">
          <ShieldCheck aria-hidden="true" className="h-4 w-4 text-safe-ink shrink-0 mt-0.5" />
          <span>Camera chỉ đọc QR cục bộ trên trình duyệt, không lưu hay gửi ảnh.</span>
        </span>
      </div>

      {camState === "active" && helperMsg ? (
        <p role="status" className="text-sm font-semibold text-danger">
          {helperMsg}
        </p>
      ) : null}
    </div>
  );
}
