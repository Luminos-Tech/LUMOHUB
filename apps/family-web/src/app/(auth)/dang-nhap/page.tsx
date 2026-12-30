"use client";

import React, { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Moon, Sun } from "lucide-react";
import { LoginRequestSchema, RegisterRequestSchema } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { hapticFeedback } from "@/lib/haptics";
import { useTheme } from "@/components/theme/ThemeProvider";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { TouchButton } from "@/components/ui/TouchButton";

const AUTH_MODES = [
  { value: "login", label: "Đăng nhập" },
  { value: "register", label: "Tạo tài khoản" },
] as const;

export default function DangNhapPage() {
  const router = useRouter();
  const { resolved, toggleTheme } = useTheme();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (mode === "login") {
      const parsed = LoginRequestSchema.safeParse({
        email,
        password,
        platform: "web",
        device_name: "Trình duyệt gia đình",
      });
      if (!parsed.success) {
        setErrorMsg(parsed.error.issues[0]?.message ?? "Vui lòng kiểm tra lại thông tin.");
        return;
      }
      setSubmitting(true);
      try {
        await apiClient.login(parsed.data);
        hapticFeedback.success();
        router.replace("/binh-an");
      } catch (err) {
        setErrorMsg(err instanceof ApiError ? err.message : "Đăng nhập chưa thành công, vui lòng thử lại.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const parsed = RegisterRequestSchema.safeParse({
      full_name: fullName,
      email,
      password,
      platform: "web",
      device_name: "Trình duyệt gia đình",
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Vui lòng kiểm tra lại thông tin.");
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.register(parsed.data);
      hapticFeedback.success();
      router.replace("/binh-an");
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa thể tạo tài khoản, vui lòng thử lại.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="relative z-10 min-h-dvh bg-transparent text-ink flex flex-col">
      <div className="lumo-brand-bar w-full" aria-hidden="true" />
      <div className="flex-1 mx-auto w-full max-w-5xl px-4 py-6 sm:py-10 flex flex-col justify-center gap-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-subcard border border-border bg-surface p-1.5 shadow-lumo-card">
              <Image src="/brand/logo-luminostech.png" alt="Logo Luminos Tech" width={28} height={28} className="h-7 w-7 object-contain" priority />
            </span>
            <div>
              <p className="text-sm font-bold text-ink leading-tight">Luminos Tech</p>
              <p className="text-[11px] text-ink-muted leading-tight">Hệ sinh thái đồng hành LUMO</p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolved === "dark" ? "Chuyển sang giao diện sáng Luminos" : "Chuyển sang giao diện tối Sapphire"}
            className="lumo-pressable min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full border border-border bg-surface text-ink-secondary hover:bg-bg-muted"
          >
            {resolved === "dark" ? (
              <Sun aria-hidden="true" className="h-4 w-4 text-warn-ink" />
            ) : (
              <Moon aria-hidden="true" className="h-4 w-4 text-accent-ink" />
            )}
          </button>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
          className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-center"
        >
          <section className="lg:col-span-6">
            <div className="overflow-hidden rounded-card border border-border bg-surface shadow-lumo-card">
              <Image
                src="/images/products/set-flatlay.webp"
                alt="Bộ thiết bị LUMO Hub và LUMO Band đặt cạnh nhau"
                width={1800}
                height={1200}
                sizes="(min-width: 1024px) 50vw, 100vw"
                className="block w-full h-auto"
                priority
              />
            </div>
          </section>

          <section className="lg:col-span-6 lumo-group w-full p-5 sm:p-7 space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg sm:text-xl font-bold text-ink">LUMO Gia Đình</h2>
              <p className="text-xs sm:text-sm text-ink-secondary">
                Đăng nhập để kết nối với ngôi nhà của bạn.
              </p>
            </div>

            <SegmentedControl
              layoutId="auth-mode-tab"
              ariaLabel="Chọn hình thức truy cập"
              fullWidth
              options={AUTH_MODES}
              value={mode}
              onChange={(next) => {
                setMode(next);
                setErrorMsg(null);
              }}
            />

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5" noValidate>
              {mode === "register" ? (
                <div className="space-y-1">
                  <label htmlFor="auth-fullname" className="block text-xs sm:text-sm font-semibold text-ink">Họ tên của bạn</label>
                  <input
                    id="auth-fullname"
                    type="text"
                    autoComplete="name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ví dụ: Anh Hai"
                    className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 py-2 text-base sm:text-sm text-ink focus:border-border-strong"
                  />
                </div>
              ) : null}

              <div className="space-y-1">
                <label htmlFor="auth-email" className="block text-xs sm:text-sm font-semibold text-ink">Địa chỉ email</label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="conchau@giadinh.vn"
                  className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 py-2 text-base sm:text-sm text-ink focus:border-border-strong"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="auth-password" className="block text-xs sm:text-sm font-semibold text-ink">Mật khẩu</label>
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu của bạn"
                  className="w-full min-h-[44px] rounded-subcard border border-border bg-surface px-3 py-2 text-base sm:text-sm text-ink focus:border-border-strong"
                />
              </div>

              {errorMsg ? (
                <p role="alert" className="rounded-subcard bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger-ink">
                  {errorMsg}
                </p>
              ) : null}

              <TouchButton type="submit" size="md" fullWidth loading={submitting}>
                {mode === "login" ? "Vào trang gia đình" : "Tạo tài khoản gia đình"}
              </TouchButton>
            </form>

            <p className="text-xs text-center text-ink-muted">
              Phiên đăng nhập được giữ an toàn trên máy chủ, không lưu mã khóa vào trình duyệt.
            </p>
          </section>
        </motion.div>
      </div>
    </main>
  );
}
