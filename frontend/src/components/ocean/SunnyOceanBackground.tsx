import { memo } from "react";
import { DepthGradient } from "./DepthGradient";
import { SurfaceGlow } from "./SurfaceGlow";
import { GodRays } from "./GodRays";
import LightRays from "./LightRays";
import Particles from "./Particles";

/**
 * Same layer stack as the dark abyss (depth → surface → haze rays → god rays →
 * CSS white motes → vignettes), recolored for sunlit water: bright
 * surface / upper column, gently deeper teal toward the bottom — no black abyss.
 */
const SunnyOceanBackground = memo(function SunnyOceanBackground() {
  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden ocean-fx ocean-fx--light"
      aria-hidden="true"
      style={{
        /* Base wash — matches app light tokens / sunny gradient family */
        background: `
          linear-gradient(
            180deg,
            #bfe8fb 0%,
            #9dd8f0 14%,
            #7fc8e5 28%,
            #62b4d6 42%,
            #4fa3c4 56%,
            #3d8fa8 72%,
            #2f7a92 88%,
            #286882 100%
          )
        `,
      }}
    >
      <DepthGradient variant="light" />
      <SurfaceGlow variant="light" />
      <LightRays variant="light" />
      <GodRays variant="light" />
      <Particles variant="light" />

      {/* Depth read from above — sunlit surface, slightly cooler shadow below (mirrors dark z-6) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          zIndex: 6,
          background: `
            radial-gradient(
              ellipse 82% 68% at 28% 22%,
              rgba(255, 255, 255, 0.35) 0%,
              transparent 42%
            ),
            radial-gradient(
              ellipse 90% 72% at 50% 108%,
              rgba(20, 95, 120, 0.22) 0%,
              transparent 58%
            )
          `,
        }}
      />

      {/* Side falloff — teal water column (mirrors dark z-7) */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 7,
          pointerEvents: "none",
          background: `
            linear-gradient(
              90deg,
              rgba(30, 120, 150, 0.14) 0%,
              transparent 16%,
              transparent 84%,
              rgba(25, 110, 138, 0.12) 100%
            )
          `,
        }}
      />

      {/* Lower water mass — deeper daytime teal, still luminous (mirrors dark z-8) */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: "44%",
          zIndex: 8,
          pointerEvents: "none",
          background: `
            linear-gradient(
              180deg,
              transparent 0%,
              rgba(45, 130, 155, 0.18) 38%,
              rgba(32, 105, 130, 0.32) 72%,
              rgba(24, 88, 112, 0.38) 100%
            )
          `,
        }}
      />
    </div>
  );
});

export default SunnyOceanBackground;
