"use client";

import React, { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { HeartHandshake, Mic, Moon, ShieldCheck, Sun } from "lucide-react";
import { LoginRequestSchema, RegisterRequestSchema } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { useTheme } from "@/components/theme/ThemeProvider";
import { TouchButton } from "@/components/ui/TouchButton";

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
      router.replace("/binh-an");
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Chưa thể tạo tài khoản, vui lòng thử lại.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-dvh bg-bg text-ink flex flex-col">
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

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-center">
          <section className="lg:col-span-6 lumo-card lumo-hero-ambient overflow-hidden p-5 sm:p-6 space-y-4">
            <div className="space-y-1.5">
              <span className="inline-flex items-center rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-bold text-accent-ink">
                Nguyên mẫu đồng hành không camera
              </span>
              <h1 className="text-xl sm:text-2xl font-bold text-ink leading-snug text-balance">
                Mở ứng dụng là biết nhà ba mẹ bình an
              </h1>
              <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
                Thiết kế tôn trọng sự riêng tư, giúp ba mẹ tương tác tự nhiên qua giọng nói tiếng Việt và một nút bấm trên LUMO Hub.
              </p>
            </div>

            <div className="overflow-hidden rounded-subcard border border-border bg-surface-elevated">
              <Image
                src="/images/products/hub-on-shelf.webp"
                alt="Thiết bị LUMO Hub đặt trên kệ gỗ gia đình, không camera và không màn hình"
                width={640}
                height={320}
                className="h-40 sm:h-48 w-full object-cover"
                priority
              />
            </div>

            <ul className="grid gap-2.5 sm:grid-cols-3 text-xs">
              <li className="lumo-subcard p-2.5 flex items-start gap-2">
                <ShieldCheck aria-hidden="true" className="h-4 w-4 text-safe-ink shrink-0 mt-0.5" />
                <span className="font-semibold text-ink">Không dùng camera giám sát</span>
              </li>
              <li className="lumo-subcard p-2.5 flex items-start gap-2">
                <HeartHandshake aria-hidden="true" className="h-4 w-4 text-accent-ink shrink-0 mt-0.5" />
                <span className="font-semibold text-ink">Điểm danh 1 chạm mỗi ngày</span>
              </li>
              <li className="lumo-subcard p-2.5 flex items-start gap-2">
                <Mic aria-hidden="true" className="h-4 w-4 text-warn-ink shrink-0 mt-0.5" />
                <span className="font-semibold text-ink">Gửi giọng con cháu về Hub</span>
              </li>
            </ul>
          </section>

          <section className="lg:col-span-6 lumo-card w-full p-5 sm:p-7 space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg sm:text-xl font-bold text-ink">LUMO Gia Đình</h2>
              <p className="text-xs sm:text-sm text-ink-secondary">
                Đăng nhập hoặc tạo tài khoản gia đình để kết nối với ngôi nhà của bạn.
              </p>
            </div>

            <div role="tablist" aria-label="Chọn hình thức truy cập" className="grid grid-cols-2 gap-1.5 rounded-subcard bg-bg-muted p-1">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "login"}
                onClick={() => {
                  setMode("login");
                  setErrorMsg(null);
                }}
                className={
                  mode === "login"
                    ? "min-h-[40px] rounded-btn bg-surface text-accent-ink font-semibold text-sm shadow-lumo-card"
                    : "min-h-[40px] rounded-btn text-ink-secondary font-semibold text-sm hover:text-ink"
                }
              >
                Đăng nhập
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "register"}
                onClick={() => {
                  setMode("register");
                  setErrorMsg(null);
                }}
                className={
                  mode === "register"
                    ? "min-h-[40px] rounded-btn bg-surface text-accent-ink font-semibold text-sm shadow-lumo-card"
                    : "min-h-[40px] rounded-btn text-ink-secondary font-semibold text-sm hover:text-ink"
                }
              >
                Tạo tài khoản
              </button>
            </div>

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
                    className="w-full min-h-[42px] rounded-subcard border border-border bg-surface px-3 py-2 text-base sm:text-sm text-ink focus:border-border-strong"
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
                  className="w-full min-h-[42px] rounded-subcard border border-border bg-surface px-3 py-2 text-base sm:text-sm text-ink focus:border-border-strong"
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
                  className="w-full min-h-[42px] rounded-subcard border border-border bg-surface px-3 py-2 text-base sm:text-sm text-ink focus:border-border-strong"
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
        </div>
      </div>
    </main>
  );
}
