import React from "react";
import Image from "next/image";

export function HeroWaveBg() {
  return (
    <Image
      src="/brand/logo-luminostech.png"
      alt=""
      aria-hidden="true"
      width={220}
      height={220}
      className="pointer-events-none select-none absolute -right-7 -top-7 h-44 w-44 sm:h-52 sm:w-52 object-contain brightness-0 invert opacity-[0.18] -rotate-6"
    />
  );
}
