export type OceanVariant = "dark" | "light";

export function DepthGradient({ variant = "dark" }: { variant?: OceanVariant }) {
  const bg =
    variant === "light"
      ? `
          radial-gradient(
            ellipse 125% 78% at 50% -12%,
            rgba(255, 252, 248, 0.98) 0%,
            #d4f2fc 8%,
            #b0e4f5 22%,
            #7fc8e5 42%,
            #52a8c4 62%,
            #3d8fa8 82%,
            #2d7a92 100%
          ),
          linear-gradient(
            180deg,
            rgba(255, 255, 255, 0.42) 0%,
            rgba(190, 232, 250, 0.2) 22%,
            rgba(90, 175, 205, 0.22) 52%,
            rgba(35, 115, 140, 0.32) 100%
          )
        `
      : `
          radial-gradient(
            ellipse 120% 70% at 50% -5%,
            #0D3347 0%,
            #0A2535 35%,
            #051520 62%,
            #000000 100%
          ),
          linear-gradient(
            180deg,
            rgba(13,51,71,0.22) 0%,
            rgba(10,37,53,0.16) 25%,
            rgba(5,21,32,0.42) 58%,
            rgba(0,0,0,0.9) 100%
          )
        `;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 1,
        background: bg,
      }}
    />
  );
}

