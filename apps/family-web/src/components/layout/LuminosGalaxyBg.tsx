"use client";

import React, { useEffect, useRef } from "react";
import { LUMO_COLORS, LUMO_DARK_COLORS } from "@lumohub/family-shared";
import { useTheme } from "@/components/theme/ThemeProvider";

interface Dust {
  x: number; y: number; r: number; alpha: number;
  phase: number; speed: number; drift: number; color: string;
}
interface Star {
  hx: number; hy: number; x: number; y: number; vx: number; vy: number;
  r: number; rot: number; rotSpeed: number; phase: number; speed: number;
  alpha: number; core: string; halo: string;
}
interface Comet {
  x: number; y: number; vx: number; vy: number; len: number;
  life: number; maxLife: number; delay: number; midHex: string; coreHex: string;
}

function withAlpha(hex: string, alpha: number): string {
  const byte = Math.round(Math.max(0, Math.min(1, alpha)) * 255).toString(16).padStart(2, "0");
  return `${hex}${byte}`;
}

function drawStar4(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, rot: number, ratio = 0.24) {
  const c = Math.cos(rot), s = Math.sin(rot), d = r * ratio;
  const px = (x: number, y: number) => cx + x * c - y * s;
  const py = (x: number, y: number) => cy + x * s + y * c;
  ctx.beginPath();
  ctx.moveTo(px(0, -r), py(0, -r));
  ctx.quadraticCurveTo(px(d, -d), py(d, -d), px(r, 0), py(r, 0));
  ctx.quadraticCurveTo(px(d, d), py(d, d), px(0, r), py(0, r));
  ctx.quadraticCurveTo(px(-d, d), py(-d, d), px(-r, 0), py(-r, 0));
  ctx.quadraticCurveTo(px(-d, -d), py(-d, -d), px(0, -r), py(0, -r));
  ctx.closePath();
}

function paintWatercolorNebula(w: number, h: number): HTMLCanvasElement {
  const off = document.createElement("canvas");
  off.width = Math.max(1, Math.round(w));
  off.height = Math.max(1, Math.round(h));
  const octx = off.getContext("2d");
  if (!octx) return off;
  const lt = LUMO_COLORS;
  const puffs: readonly [number, number, number, string, number][] = [
    [0.12, 0.14, 0.34, lt.plum, 0.26], [0.22, 0.26, 0.30, lt.plumSoft, 0.36],
    [0.84, 0.16, 0.36, lt.power, 0.24], [0.74, 0.28, 0.32, lt.accentSky, 0.34],
    [0.48, 0.44, 0.42, lt.surface, 0.72], [0.42, 0.50, 0.30, lt.surface, 0.62],
    [0.58, 0.38, 0.28, lt.plumSoft, 0.42], [0.34, 0.38, 0.26, lt.accentSoft, 0.45],
    [0.86, 0.78, 0.34, lt.power, 0.24], [0.74, 0.70, 0.30, lt.accentBright, 0.22],
    [0.16, 0.82, 0.36, lt.plum, 0.24], [0.28, 0.72, 0.28, lt.accentSky, 0.30],
    [0.54, 0.74, 0.32, lt.surface, 0.46], [0.64, 0.56, 0.28, lt.accentSky, 0.32],
    [0.06, 0.50, 0.26, lt.accentBright, 0.20], [0.94, 0.48, 0.28, lt.accentSky, 0.26],
    [0.32, 0.12, 0.24, lt.accentSky, 0.30], [0.66, 0.10, 0.24, lt.surface, 0.40],
    [0.24, 0.56, 0.24, lt.plumSoft, 0.36], [0.78, 0.44, 0.24, lt.surface, 0.38],
    [0.44, 0.88, 0.28, lt.accentSoft, 0.34], [0.56, 0.18, 0.26, lt.accentSky, 0.26],
    [0.18, 0.38, 0.22, lt.surface, 0.34], [0.88, 0.62, 0.22, lt.plumSoft, 0.30],
    [0.38, 0.64, 0.24, lt.surface, 0.44], [0.68, 0.86, 0.24, lt.accentSky, 0.28],
  ];
  const base = Math.max(w, h);
  for (const [cx, cy, rFrac, col, alpha] of puffs) {
    const x = cx * w, y = cy * h, rad = rFrac * base;
    const g = octx.createRadialGradient(x, y, rad * 0.06, x, y, rad);
    g.addColorStop(0, withAlpha(col, alpha));
    g.addColorStop(0.5, withAlpha(col, alpha * 0.45));
    g.addColorStop(1, withAlpha(col, 0));
    octx.fillStyle = g;
    octx.beginPath();
    octx.arc(x, y, rad, 0, Math.PI * 2);
    octx.fill();
  }
  return off;
}

export function LuminosGalaxyBg() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { resolved } = useTheme();
  const isDark = resolved === "dark";

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !ctx) return;

    const mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqFine = window.matchMedia("(pointer: fine)");
    const dk = LUMO_DARK_COLORS, lt = LUMO_COLORS;
    const starPalette = isDark ? [dk.heroText, dk.accentSky, dk.heroPower, dk.plum] : [lt.surface, lt.surface, lt.accentSoft, lt.plumSoft];
    const dustPalette = isDark ? [dk.heroText, dk.accentSky, dk.accentBright, dk.plum] : [lt.surface, lt.surface, lt.accentSky, lt.plumSoft];
    const pick = <T,>(arr: readonly T[], i: number): T => arr[i % arr.length] as T;

    let rafId: number | null = null;
    let width = 0, height = 0, dpr = 1, lastTime = performance.now(), elapsed = 0, nextCometMs = 700;
    let dust: Dust[] = [], stars: Star[] = [];
    let cloudLayer: HTMLCanvasElement | null = null;
    const comets: Comet[] = [];
    const ptr = { active: false, tx: -9999, ty: -9999, x: -9999, y: -9999 };

    const seedScene = (w: number, h: number) => {
      const mobile = w < 768;
      const scale = Math.min(1.4, Math.max(0.65, (w * h) / 760000));
      const bandCoord = (biasRate: number, spread: number) => {
        if (Math.random() < biasRate) {
          const t = Math.random();
          return [
            Math.max(8, Math.min(w - 8, t * w + (Math.random() - 0.5) * w * spread)),
            Math.max(8, Math.min(h - 8, (1 - t) * h + (Math.random() - 0.5) * h * spread)),
          ];
        }
        return [(0.04 + 0.92 * Math.random()) * w, (0.05 + 0.90 * Math.random()) * h];
      };
      dust = Array.from({ length: Math.round((isDark ? (mobile ? 38 : 68) : mobile ? 34 : 58) * scale) }, (_, i) => {
        const [x, y] = bandCoord(isDark ? 0.58 : 0.45, 0.34);
        return {
          x, y, r: isDark ? 0.65 + Math.random() * 1.35 : 0.9 + Math.random() * 1.5,
          alpha: isDark ? 0.26 + Math.random() * 0.44 : 0.44 + Math.random() * 0.42,
          phase: Math.random() * Math.PI * 2, speed: 0.0004 + Math.random() * 0.0007,
          drift: 6 + Math.random() * 11, color: pick(dustPalette, i),
        };
      });
      stars = Array.from({ length: Math.round((isDark ? (mobile ? 26 : 46) : mobile ? 20 : 34) * scale) }, (_, i) => {
        const [hx, hy] = bandCoord(isDark ? 0.52 : 0.42, 0.36);
        return {
          hx, hy, x: hx, y: hy, vx: 0, vy: 0,
          r: (mobile ? 1.6 : 2.1) + Math.random() * (isDark ? 2.2 : 2.3),
          rot: Math.random() * Math.PI * 0.25, rotSpeed: (Math.random() - 0.5) * 0.00024,
          phase: Math.random() * Math.PI * 2, speed: 0.0014 + Math.random() * 0.0022,
          alpha: isDark ? 0.55 + Math.random() * 0.40 : 0.62 + Math.random() * 0.35,
          core: pick(starPalette, i), halo: isDark ? dk.accentSky : i % 2 === 0 ? lt.accentSky : lt.plum,
        };
      });
    };

    const spawnComet = (delay = 0) => {
      if (width <= 0 || height <= 0) return;
      const fromLeft = Math.random() > 0.38;
      const deg = fromLeft ? 20 + Math.random() * 18 : 142 + Math.random() * 18;
      const rad = (deg * Math.PI) / 180;
      const spd = (width >= 768 ? 0.42 : 0.28) + Math.random() * 0.22;
      const hues = isDark
        ? [{ mid: dk.accentSky, core: dk.heroText }, { mid: dk.heroPower, core: dk.heroText }, { mid: dk.plum, core: dk.accentSky }]
        : [{ mid: lt.power, core: lt.surface }, { mid: lt.plum, core: lt.surface }, { mid: lt.accentSky, core: lt.surface }];
      const chosen = pick(hues, Math.floor(Math.random() * hues.length));
      comets.push({
        x: fromLeft ? Math.random() * width * 0.62 : width * (0.42 + 0.55 * Math.random()),
        y: Math.max(18, Math.min(height * 0.62, (0.04 + 0.46 * Math.random()) * height)),
        vx: Math.cos(rad) * spd, vy: Math.sin(rad) * spd,
        len: (width >= 768 ? 118 : 74) + Math.random() * 64,
        life: 0, maxLife: (width >= 768 ? 1250 : 1000) + Math.random() * 480,
        delay, midHex: chosen.mid, coreHex: chosen.core,
      });
    };

    const resize = () => {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      dpr = !mqFine.matches || width < 768 ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cloudLayer = isDark ? null : paintWatercolorNebula(width, height);
      seedScene(width, height);
    };

    const renderStatic = () => {
      ctx.clearRect(0, 0, width, height);
      if (cloudLayer) ctx.drawImage(cloudLayer, 0, 0, width, height);
      for (const p of dust) {
        ctx.globalAlpha = p.alpha * 0.85; ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      for (const s of stars) {
        ctx.globalAlpha = s.alpha * 0.42; ctx.fillStyle = s.halo;
        drawStar4(ctx, s.hx, s.hy, s.r * 1.48, s.rot); ctx.fill();
        ctx.globalAlpha = s.alpha; ctx.fillStyle = s.core;
        drawStar4(ctx, s.hx, s.hy, s.r, s.rot); ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const tick = (now: number) => {
      if (mqReduced.matches || document.visibilityState !== "visible") { rafId = null; return; }
      const dt = Math.min(48, Math.max(8, now - lastTime));
      lastTime = now; elapsed += dt;
      ctx.clearRect(0, 0, width, height);
      if (cloudLayer) ctx.drawImage(cloudLayer, 0, 0, width, height);
      if (ptr.active && mqFine.matches) {
        ptr.x += (ptr.tx - ptr.x) * 0.12; ptr.y += (ptr.ty - ptr.y) * 0.12;
        const g = ctx.createRadialGradient(ptr.x, ptr.y, 0, ptr.x, ptr.y, 136);
        g.addColorStop(0, withAlpha(isDark ? dk.accentSky : lt.surface, isDark ? 0.14 : 0.28));
        g.addColorStop(1, withAlpha(isDark ? dk.bg : lt.bg, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ptr.x, ptr.y, 136, 0, Math.PI * 2); ctx.fill();
      }
      for (const p of dust) {
        const px = p.x + Math.sin(elapsed * p.speed + p.phase) * p.drift;
        const py = p.y + Math.cos(elapsed * p.speed * 0.85 + p.phase) * p.drift * 0.8;
        ctx.globalAlpha = p.alpha * (0.7 + 0.3 * Math.sin(elapsed * 0.002 + p.phase));
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(px, py, p.r, 0, Math.PI * 2); ctx.fill();
      }
      const near: { star: Star; factor: number }[] = [];
      for (const s of stars) {
        let boost = 0;
        if (ptr.active && mqFine.matches) {
          const dx = s.x - ptr.x, dy = s.y - ptr.y, dist = Math.hypot(dx, dy);
          if (dist < 155 && dist > 0.01) {
            boost = 1 - dist / 155; near.push({ star: s, factor: boost });
            s.vx += ((-dy / dist) * 0.2 + (dx / dist) * 0.12) * boost;
            s.vy += ((dx / dist) * 0.2 + (dy / dist) * 0.12) * boost;
          }
        }
        const tx = s.hx + 6 * Math.sin(0.00045 * elapsed + s.phase);
        const ty = s.hy + 5 * Math.cos(0.0004 * elapsed + s.phase);
        s.vx = (s.vx + (tx - s.x) * 0.045) * 0.86; s.vy = (s.vy + (ty - s.y) * 0.045) * 0.86;
        s.x += s.vx; s.y += s.vy; s.rot += s.rotSpeed * dt;
        const tw = 0.5 + 0.5 * Math.sin(elapsed * s.speed + s.phase);
        const alpha = Math.min(1, s.alpha * (0.68 + 0.36 * tw) + boost * (1 - s.alpha));
        const r = s.r * (0.85 + 0.22 * tw) * (1 + 0.2 * boost);
        ctx.globalAlpha = alpha * (isDark ? 0.42 : 0.48); ctx.fillStyle = s.halo; drawStar4(ctx, s.x, s.y, r * 1.52, s.rot); ctx.fill();
        ctx.globalAlpha = alpha; ctx.fillStyle = s.core; drawStar4(ctx, s.x, s.y, r, s.rot, 0.23); ctx.fill();
      }
      if (near.length > 1) {
        ctx.lineWidth = 0.85; ctx.globalAlpha = 1;
        for (let i = 0; i < near.length; i += 1) {
          for (let j = i + 1; j < near.length; j += 1) {
            const a = near[i], b = near[j];
            if (!a || !b) continue;
            const d = Math.hypot(a.star.x - b.star.x, a.star.y - b.star.y);
            if (d < 115) {
              ctx.strokeStyle = withAlpha(isDark ? dk.accentSky : lt.surface, Math.min(a.factor, b.factor) * (1 - d / 115) * (isDark ? 0.32 : 0.34));
              ctx.beginPath(); ctx.moveTo(a.star.x, a.star.y); ctx.lineTo(b.star.x, b.star.y); ctx.stroke();
            }
          }
        }
      }
      nextCometMs -= dt;
      if (nextCometMs <= 0) {
        if (comets.length < 4) { spawnComet(0); if (Math.random() < (isDark ? 0.5 : 0.35) && comets.length < 4) spawnComet(280 + Math.random() * 420); }
        nextCometMs = isDark ? 2800 + Math.random() * 3400 : 3800 + Math.random() * 3800;
      }
      for (let i = comets.length - 1; i >= 0; i -= 1) {
        const cm = comets[i];
        if (!cm) continue;
        if (cm.delay > 0) { cm.delay -= dt; continue; }
        cm.life += dt; if (cm.life >= cm.maxLife) { comets.splice(i, 1); continue; }
        cm.x += cm.vx * dt; cm.y += cm.vy * dt;
        const arc = Math.sin((cm.life / cm.maxLife) * Math.PI), sn = Math.hypot(cm.vx, cm.vy) || 1;
        const tx = cm.x - (cm.vx / sn) * cm.len, ty = cm.y - (cm.vy / sn) * cm.len;
        const g1 = ctx.createLinearGradient(tx, ty, cm.x, cm.y);
        g1.addColorStop(0, withAlpha(cm.midHex, 0)); g1.addColorStop(0.6, withAlpha(cm.midHex, 0.24 * arc)); g1.addColorStop(1, withAlpha(cm.coreHex, 0.50 * arc));
        ctx.globalAlpha = 1; ctx.strokeStyle = g1; ctx.lineWidth = 4.2; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(cm.x, cm.y); ctx.stroke();
        const g2 = ctx.createLinearGradient(tx, ty, cm.x, cm.y);
        g2.addColorStop(0, withAlpha(cm.midHex, 0)); g2.addColorStop(0.7, withAlpha(cm.midHex, 0.60 * arc)); g2.addColorStop(1, withAlpha(cm.coreHex, 0.96 * arc));
        ctx.strokeStyle = g2; ctx.lineWidth = 1.75; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(cm.x, cm.y); ctx.stroke();
        ctx.globalAlpha = 0.58 * arc; ctx.fillStyle = cm.midHex; drawStar4(ctx, cm.x, cm.y, 5.4, 0.25); ctx.fill();
        ctx.globalAlpha = 0.96 * arc; ctx.fillStyle = cm.coreHex; drawStar4(ctx, cm.x, cm.y, 2.9, 0.25); ctx.fill();
      }
      ctx.globalAlpha = 1; rafId = requestAnimationFrame(tick);
    };

    const syncRun = () => {
      if (mqReduced.matches) { if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; } renderStatic(); return; }
      if (document.visibilityState !== "visible") { if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; } return; }
      if (rafId === null) { lastTime = performance.now(); rafId = requestAnimationFrame(tick); }
    };
    const onMove = (e: PointerEvent) => { if (!mqFine.matches) return; if (!ptr.active) { ptr.x = e.clientX; ptr.y = e.clientY; } ptr.active = true; ptr.tx = e.clientX; ptr.ty = e.clientY; };
    const onBlur = () => { ptr.active = false; };

    resize(); syncRun();
    window.addEventListener("resize", resize); window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("blur", onBlur); document.addEventListener("visibilitychange", syncRun); mqReduced.addEventListener("change", syncRun);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize); window.removeEventListener("pointermove", onMove);
      window.removeEventListener("blur", onBlur); document.removeEventListener("visibilitychange", syncRun); mqReduced.removeEventListener("change", syncRun);
    };
  }, [isDark]);

  return (
    <div aria-hidden="true" className={isDark ? "fixed inset-0 z-0 pointer-events-none overflow-hidden bg-bg lumo-galaxy-milkyway" : "fixed inset-0 z-0 pointer-events-none overflow-hidden bg-bg lumo-daylight-sky"}>
      <canvas ref={canvasRef} className="block h-full w-full pointer-events-none" />
    </div>
  );
}
