/* Floating white motes — CSS-only, bottom → top */
import { useMemo } from "react";
import type { OceanVariant } from "./DepthGradient";

function seeded(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export default function Particles({ variant = "dark" }: { variant?: OceanVariant }) {
  const particles = useMemo(() => {
    const rand = seeded(variant === "light" ? 4242 : 1337);
    return Array.from({ length: 16 }, () => ({
      x: rand() * 100,
      size: 2 + rand() * 2.5,
      opacity: variant === "light" ? 0.35 + rand() * 0.45 : 0.25 + rand() * 0.4,
      duration: 12 + rand() * 14,
      delay: rand() * 16,
      drift: -20 + rand() * 40,
    }));
  }, [variant]);

  return (
    <div className="absolute inset-0 z-[4]" style={{ contain: "paint" }}>
      {particles.map((p, i) => (
        <div
          key={i}
          className="css-particle"
          style={{
            position: "absolute",
            left: `${p.x}%`,
            width: `${p.size}px`,
            height: `${p.size}px`,
            borderRadius: 999,
            background: "#FFFFFF",
            opacity: p.opacity,
            boxShadow: variant === "light" ? "0 0 8px rgba(255,255,255,0.85)" : undefined,
            animationDuration: `${p.duration}s`,
            animationDelay: `${p.delay}s`,
            ["--drift" as string]: `${p.drift}px`,
          }}
        />
      ))}
    </div>
  );
}
