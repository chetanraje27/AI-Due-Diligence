import type { OceanVariant } from "./DepthGradient";

export function SurfaceGlow({ variant = "dark" }: { variant?: OceanVariant }) {
  const background =
    variant === "light"
      ? `radial-gradient(
          ellipse at 48% 6%,
          rgba(255, 255, 255, 0.72) 0%,
          rgba(200, 240, 255, 0.45) 26%,
          rgba(120, 210, 235, 0.22) 52%,
          transparent 82%
        )`
      : `radial-gradient(
          ellipse at 50% 8%,
          rgba(0, 212, 255, 0.24) 0%,
          rgba(0, 180, 216, 0.16) 28%,
          rgba(10, 37, 53, 0.10) 55%,
          transparent 80%
        )`;

  return (
    <div
      style={{
        position: "absolute",
        top: "-10%",
        left: "-8%",
        width: "116%",
        height: "55%",
        zIndex: 2,
        background,
        filter: "blur(16px)",
        pointerEvents: "none",
      }}
    />
  );
}
