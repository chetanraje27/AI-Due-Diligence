import type { OceanVariant } from "./DepthGradient";

const HAZE_PATCHES_DARK: Array<{
  left: string;
  top: string;
  width: string;
  height: string;
  opacity: number;
  duration: string;
  delay: string;
  rotate: string;
  color: string;
  fade: string;
}> = [
  { left: "-8%", top: "-4%", width: "42%", height: "54%", opacity: 0.34, duration: "8.6s", delay: "0s", rotate: "-8deg", color: "rgba(72,202,228,0.18)", fade: "var(--o-08)" },
  { left: "12%", top: "-6%", width: "36%", height: "56%", opacity: 0.3, duration: "10.2s", delay: "1.4s", rotate: "5deg", color: "rgba(0,212,255,0.14)", fade: "var(--o-08)" },
  { left: "34%", top: "-5%", width: "40%", height: "58%", opacity: 0.33, duration: "9.1s", delay: "2.6s", rotate: "-3deg", color: "var(--o-16)", fade: "var(--o-08)" },
  { left: "58%", top: "-7%", width: "38%", height: "60%", opacity: 0.28, duration: "11.4s", delay: "0.8s", rotate: "6deg", color: "rgba(72,202,228,0.14)", fade: "var(--o-08)" },
  { left: "78%", top: "-3%", width: "34%", height: "52%", opacity: 0.26, duration: "9.8s", delay: "3.1s", rotate: "-7deg", color: "rgba(0,212,255,0.12)", fade: "var(--o-08)" },
];

const HAZE_PATCHES_LIGHT: typeof HAZE_PATCHES_DARK = [
  { left: "-8%", top: "-4%", width: "42%", height: "54%", opacity: 0.5, duration: "8.6s", delay: "0s", rotate: "-8deg", color: "rgba(255,255,255,0.55)", fade: "rgba(180, 230, 250, 0.2)" },
  { left: "12%", top: "-6%", width: "36%", height: "56%", opacity: 0.44, duration: "10.2s", delay: "1.4s", rotate: "5deg", color: "rgba(255, 248, 235, 0.42)", fade: "rgba(160, 220, 245, 0.18)" },
  { left: "34%", top: "-5%", width: "40%", height: "58%", opacity: 0.48, duration: "9.1s", delay: "2.6s", rotate: "-3deg", color: "rgba(200, 240, 255, 0.45)", fade: "rgba(140, 210, 235, 0.16)" },
  { left: "58%", top: "-7%", width: "38%", height: "60%", opacity: 0.4, duration: "11.4s", delay: "0.8s", rotate: "6deg", color: "rgba(255, 255, 255, 0.38)", fade: "rgba(150, 215, 235, 0.15)" },
  { left: "78%", top: "-3%", width: "34%", height: "52%", opacity: 0.38, duration: "9.8s", delay: "3.1s", rotate: "-7deg", color: "rgba(220, 245, 255, 0.4)", fade: "rgba(130, 200, 225, 0.14)" },
];

export default function LightRays({ variant = "dark" }: { variant?: OceanVariant }) {
  const patches = variant === "light" ? HAZE_PATCHES_LIGHT : HAZE_PATCHES_DARK;

  return (
    <div className="absolute top-0 left-0 right-0 h-[78%] z-[2]">
      {patches.map((p, i) => (
        <div
          // eslint-disable-next-line react/no-array-index-key
          key={i}
          style={{
            position: "absolute",
            left: p.left,
            top: p.top,
            width: p.width,
            height: p.height,
            background: `radial-gradient(ellipse 62% 78% at 50% 0%, ${p.color} 0%, ${p.fade} 42%, transparent 100%)`,
            opacity: p.opacity,
            borderRadius: "46% 54% 58% 42% / 50% 45% 55% 50%",
            filter: "blur(18px)",
            transform: `rotate(${p.rotate})`,
            animation: `ray-shimmer ${p.duration} ease-in-out ${p.delay} infinite`,
          }}
        />
      ))}
    </div>
  );
}

