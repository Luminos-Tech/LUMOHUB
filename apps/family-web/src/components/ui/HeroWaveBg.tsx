import React from "react";
import Image from "next/image";

export function HeroWaveBg() {
  return (
    <div aria-hidden="true" className="pointer-events-none select-none absolute inset-0 overflow-hidden">
      <Image
        src="/brand/logo-luminostech.png"
        alt=""
        width={220}
        height={220}
        className="absolute -right-6 -bottom-7 h-44 w-44 sm:h-52 sm:w-52 object-contain brightness-0 invert opacity-[0.16] -rotate-6"
      />
    </div>
  );
}
