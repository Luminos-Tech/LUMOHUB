"use client";

import React, { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { LoginRequestSchema, RegisterRequestSchema } from "@lumohub/family-shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { TouchButton } from "@/components/ui/TouchButton";

export default function DangNhapPage() {
  const router = useRouter();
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
        setErrorMsg(
          err instanceof ApiError ? err.message : "Đăng nhập chưa thành công, vui lòng thử lại."
        );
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
      setErrorMsg(
        err instanceof ApiError ? err.message : "Chưa thể tạo tài khoản, vui lòng thử lại."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-dvh bg-bg flex items-center justify-center px-4 py-8">
      <section className="lumo-card w-full max-w-md p-5 sm:p-7 space-y-5">
        <div className="space-y-2 text-center">
          <div className="mx-auto h-12 w-12 rounded-subcard border border-border bg-surface p-1.5 flex items-center justify-center">
            <Image
              src="/brand/logo-luminostech.png"
              alt="Logo Luminos Tech"
              width={36}
              height={36}
              className="h-9 w-9 object-contain"
              priority
            />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-ink text-balance">LUMO Gia Đình</h1>
          <p className="text-xs sm:text-sm text-ink-secondary">
            Theo dõi điểm danh bình an và gửi lời nhắn ấm áp về nhà ba mẹ.
          </p>
        </div>

        <div className="overflow-hidden rounded-subcard border border-border bg-surface-elevated">
          <Image
            src="/images/products/hub-on-shelf.webp"
            alt="LUMO Hub v2 đặt trên kệ gỗ gia đình, thiết kế không camera và không màn hình"
            width={600}
            height={220}
            className="h-28 w-full object-cover"
            priority
          />
          <p className="px-3 py-2 text-xs font-medium text-ink-secondary text-center">
            LUMO Hub v2 · Đồng hành giọng nói không camera, không màn hình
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
                ? "min-h-[40px] rounded-btn bg-surface text-ink font-semibold text-sm shadow-lumo-card"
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
                ? "min-h-[40px] rounded-btn bg-surface text-ink font-semibold text-sm shadow-lumo-card"
                : "min-h-[40px] rounded-btn text-ink-secondary font-semibold text-sm hover:text-ink"
            }
          >
            Tạo tài khoản
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5" noValidate>
          {mode === "register" ? (
            <div className="space-y-1">
              <label htmlFor="auth-fullname" className="block text-xs sm:text-sm font-semibold text-ink">
                Họ tên của bạn
              </label>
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
            <label htmlFor="auth-email" className="block text-xs sm:text-sm font-semibold text-ink">
              Địa chỉ email
            </label>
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
            <label htmlFor="auth-password" className="block text-xs sm:text-sm font-semibold text-ink">
              Mật khẩu
            </label>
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
            <p role="alert" className="rounded-subcard bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger">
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
    </main>
  );
}
