import { memo, useState, useEffect } from 'react';
import { DepthGradient } from './DepthGradient';
import { SurfaceGlow } from './SurfaceGlow';
import { GodRays } from './GodRays';
import LightRays from './LightRays';
import Particles from './Particles';
import SunnyOceanBackground from './SunnyOceanBackground';

function useIsLightTheme() {
  const [isLight, setIsLight] = useState(() =>
    document.documentElement.getAttribute('data-theme') === 'light'
  );

  useEffect(() => {
    const obs = new MutationObserver(() => {
      setIsLight(document.documentElement.getAttribute('data-theme') === 'light');
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);

  return isLight;
}

const OceanBackground = memo(function OceanBackground() {
  const isLight = useIsLightTheme();

  if (isLight) {
    return <SunnyOceanBackground />;
  }

  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden ocean-fx"
      aria-hidden="true"
      style={{ background: '#010D0A' }}
    >
      <DepthGradient />
      <SurfaceGlow />
      <LightRays />
      <GodRays />
      <Particles />

      {/* Layer 6: Depth vignette */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          zIndex: 6,
          background: `radial-gradient(
            ellipse 80% 65% at 25% 30%,
            transparent 30%,
            rgba(0,0,0,0.30) 60%,
            rgba(0,0,0,0.85) 100%
          )`,
        }}
      />

      {/* Layer 7: Subtle side falloff */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 7,
          pointerEvents: 'none',
          background: `linear-gradient(
            90deg,
            rgba(0,0,0,0.22) 0%,
            rgba(0,0,0,0.06) 14%,
            transparent 30%,
            transparent 70%,
            rgba(0,0,0,0.08) 86%,
            rgba(0,0,0,0.24) 100%
          )`,
        }}
      />

      {/* Layer 8: Bottom abyss */}
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: '42%',
          zIndex: 8,
          pointerEvents: 'none',
          background: `linear-gradient(
            180deg,
            transparent 0%,
            rgba(0,0,0,0.45) 48%,
            rgba(0,0,0,0.96) 100%
          )`,
        }}
      />
    </div>
  );
});

export default OceanBackground;
