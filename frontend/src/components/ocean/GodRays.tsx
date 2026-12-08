import type { OceanVariant } from "./DepthGradient";

/* God rays — pure CSS animations, same layout for dark / light oceans */
const RAYS = [
  { left: "2%", angle: -16, width: 74, opacity: 0.18, blur: 14, delay: "0s", height: 68 },
  { left: "10%", angle: -11, width: 62, opacity: 0.24, blur: 12, delay: "0.6s", height: 72 },
  { left: "18%", angle: -6, width: 50, opacity: 0.2, blur: 13, delay: "1.2s", height: 75 },
  { left: "27%", angle: -2, width: 58, opacity: 0.27, blur: 11, delay: "0.3s", height: 78 },
  { left: "36%", angle: 3, width: 44, opacity: 0.17, blur: 14, delay: "1.8s", height: 80 },
  { left: "46%", angle: 7, width: 54, opacity: 0.23, blur: 13, delay: "0.9s", height: 82 },
  { left: "56%", angle: 11, width: 40, opacity: 0.14, blur: 15, delay: "2.4s", height: 84 },
  { left: "66%", angle: 15, width: 48, opacity: 0.19, blur: 14, delay: "1.5s", height: 86 },
  { left: "76%", angle: 20, width: 34, opacity: 0.12, blur: 16, delay: "0.7s", height: 84 },
  { left: "86%", angle: 24, width: 40, opacity: 0.1, blur: 18, delay: "2.0s", height: 80 },
] as const;

function rayGradient(variant: OceanVariant, opacity: number) {
  if (variant === "light") {
    const o = opacity * 1.15;
    return `linear-gradient(180deg,
              rgba(255, 255, 255, ${o * 0.95}) 0%,
              rgba(210, 245, 255, ${o * 0.75}) 28%,
              rgba(100, 195, 225, ${o * 0.45}) 58%,
              rgba(45, 140, 170, ${o * 0.2}) 82%,
              transparent 100%
            )`;
  }
  return `linear-gradient(180deg,
              rgba(0, 212, 255, ${opacity}) 0%,
              rgba(0, 180, 216, ${opacity * 0.8}) 30%,
              rgba(10, 37, 53, ${opacity * 0.5}) 60%,
              transparent 100%
            )`;
}

export function GodRays({ variant = "dark" }: { variant?: OceanVariant }) {
  const blend = variant === "light" ? "soft-light" : "screen";

  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 3, pointerEvents: "none", overflow: "hidden" }}>
      {RAYS.map((ray, i) => (
        <div
          key={i}
          className="god-ray"
          style={{
            position: "absolute",
            top: "-14%",
            left: ray.left,
            width: `${ray.width}px`,
            height: `${ray.height}%`,
            transformOrigin: "top left",
            transform: `rotate(${ray.angle}deg)`,
            background: rayGradient(variant, ray.opacity),
            filter: `blur(${ray.blur}px)`,
            mixBlendMode: blend,
            borderRadius: "0 0 50% 50%",
            animationDelay: ray.delay,
          }}
        />
      ))}
    </div>
  );
}
