import React, { useMemo } from "react";

export default function SkyBackground() {
  // Deterministic starfield for Night Sky (Dark Mode)
  const stars = useMemo(() => {
    const arr = [];
    for (let i = 0; i < 85; i++) {
      const seed = (i * 9301 + 49297) % 233280;
      const x = ((seed * 17) % 1000) / 10;
      const y = ((seed * 31) % 780) / 10;
      const size = 1.4 + (i % 3) * 0.8;
      const dur = 2.6 + (i % 5) * 0.9;
      const delay = (i % 7) * 0.5;
      arr.push({ id: i, x, y, size, dur, delay });
    }
    return arr;
  }, []);

  return (
    <div className="sky-backdrop" aria-hidden="true">
      <div className="sky-celestial" />
      <div className="stars-layer">
        {stars.map((s) => (
          <div
            key={s.id}
            className="star"
            style={{
              left: `${s.x}%`,
              top: `${s.y}%`,
              width: `${s.size}px`,
              height: `${s.size}px`,
              "--dur": `${s.dur}s`,
              "--delay": `${s.delay}s`
            }}
          />
        ))}
      </div>
      <div className="cloud-layer">
        <div className="cloud cloud-1" />
        <div className="cloud cloud-2" />
        <div className="cloud cloud-3" />
        <div className="cloud cloud-4" />
        <div className="cloud cloud-5" />
      </div>
    </div>
  );
}
