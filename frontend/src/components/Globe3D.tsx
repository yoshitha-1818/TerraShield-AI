import { useEffect, useRef } from 'react';

export interface GlobeMarker {
  lat: number;
  lon: number;
  label?: string;
}

interface GlobeProps {
  /** Only real WGS84 scene coordinates from persisted georeferenced assessments. */
  markers?: GlobeMarker[];
  size?: number;
  className?: string;
}

/**
 * Light-theme canvas 3D Earth adapted from the Bolt reference:
 * Sky/Ocean Blue sphere, Sage/Emerald continents, subtle orbital satellite ring,
 * and hover-to-pause interaction. Pure HTML5 Canvas — zero extra dependencies.
 */
export default function Globe3D({
  markers = [],
  size = 280,
  className = '',
}: GlobeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rotationRef = useRef(-45);
  const pausedRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const R = size * 0.36;
    const CX = size / 2;
    const CY = size / 2;

    const continents: number[][] = [
      // North America
      [-168, 65], [-160, 70], [-140, 70], [-125, 70], [-110, 72], [-95, 72],
      [-80, 73], [-62, 60], [-65, 50], [-75, 42], [-80, 30], [-82, 25],
      [-90, 20], [-97, 16], [-105, 20], [-115, 30], [-125, 40], [-135, 55], [-150, 58],
      // South America
      [-80, 8], [-72, 11], [-60, 5], [-50, 0], [-42, -8], [-38, -15],
      [-48, -25], [-55, -34], [-62, -40], [-70, -52], [-73, -45], [-75, -30], [-78, -15], [-80, 0],
      // Africa
      [-17, 15], [-5, 22], [10, 32], [25, 32], [35, 30], [43, 12], [51, 11],
      [40, -5], [38, -18], [30, -30], [20, -34], [15, -25], [12, -10], [8, 3], [-5, 5],
      // Eurasia
      [-10, 36], [0, 43], [10, 44], [22, 40], [30, 45], [40, 43], [50, 30],
      [60, 25], [68, 24], [72, 20], [80, 10], [88, 22], [95, 16], [105, 10],
      [110, 20], [122, 30], [130, 42], [140, 50], [155, 60], [170, 66], [178, 68],
      [160, 70], [140, 72], [110, 74], [80, 72], [60, 68], [40, 66], [28, 58],
      [20, 50], [10, 52], [0, 50], [-5, 43],
      // Australia
      [113, -22], [122, -14], [132, -11], [142, -11], [147, -18], [153, -25],
      [150, -35], [140, -38], [132, -32], [122, -34], [115, -30],
      // Greenland
      [-45, 60], [-38, 65], [-25, 70], [-20, 76], [-30, 82], [-45, 82], [-55, 76], [-52, 68],
    ];

    const project = (
      lat: number,
      lon: number,
      rot: number
    ): { x: number; y: number; visible: boolean; scale: number } => {
      const phi = (lat * Math.PI) / 180;
      const theta = ((lon + rot) * Math.PI) / 180;
      const x = Math.cos(phi) * Math.sin(theta);
      const y = Math.sin(phi);
      const z = Math.cos(phi) * Math.cos(theta);
      return { x: CX + R * x, y: CY - R * y, visible: z > 0, scale: z };
    };

    const drawGlobe = (rot: number) => {
      ctx.clearRect(0, 0, size, size);

      // Subtle grounded shadow
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(CX, CY + R * 1.12, R * 0.8, R * 0.13, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(23, 74, 115, 0.11)';
      ctx.filter = 'blur(5px)';
      ctx.fill();
      ctx.restore();

      // Back half of satellite orbit ring
      ctx.save();
      ctx.translate(CX, CY);
      ctx.rotate(-0.42);
      ctx.beginPath();
      ctx.ellipse(0, 0, R * 1.32, R * 0.42, 0, Math.PI, Math.PI * 2);
      ctx.strokeStyle = 'rgba(37, 99, 166, 0.25)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.restore();

      // Ocean sphere in Sky/Ocean Blue palette
      const ocean = ctx.createRadialGradient(
        CX - R * 0.35,
        CY - R * 0.4,
        R * 0.08,
        CX,
        CY,
        R * 1.04
      );
      ocean.addColorStop(0, '#EAF4FC');
      ocean.addColorStop(0.45, '#69AEE8');
      ocean.addColorStop(1, '#2563A6');
      ctx.beginPath();
      ctx.arc(CX, CY, R, 0, Math.PI * 2);
      ctx.fillStyle = ocean;
      ctx.fill();

      // Continents in Forest/Sage Green palette
      for (const chain of continents) {
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < chain.length; i += 2) {
          const p = project(chain[i + 1], chain[i], rot);
          if (p.visible) {
            if (!started) {
              ctx.moveTo(p.x, p.y);
              started = true;
            } else {
              ctx.lineTo(p.x, p.y);
            }
          } else {
            started = false;
          }
        }
        if (started) {
          ctx.closePath();
          ctx.fillStyle = 'rgba(53, 168, 121, 0.78)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(39, 103, 73, 0.35)';
          ctx.lineWidth = 0.75;
          ctx.stroke();
        }
      }

      // Light graticule
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 0.6;
      for (let lat = -60; lat <= 60; lat += 30) {
        ctx.beginPath();
        let started = false;
        for (let lon = -180; lon <= 180; lon += 6) {
          const p = project(lat, lon, rot);
          if (p.visible) {
            if (!started) {
              ctx.moveTo(p.x, p.y);
              started = true;
            } else {
              ctx.lineTo(p.x, p.y);
            }
          } else {
            started = false;
          }
        }
        ctx.stroke();
      }
      for (let lon = 0; lon < 180; lon += 30) {
        ctx.beginPath();
        let started = false;
        for (let lat = -90; lat <= 90; lat += 6) {
          for (const l of [lon, lon + 180]) {
            const p = project(lat, l, rot);
            if (p.visible) {
              if (!started) {
                ctx.moveTo(p.x, p.y);
                started = true;
              } else {
                ctx.lineTo(p.x, p.y);
              }
            } else {
              started = false;
            }
          }
        }
        ctx.stroke();
      }

      // Real georeferenced assessment pins (only when passed)
      for (const m of markers) {
        const p = project(m.lat, m.lon, rot);
        if (!p.visible) continue;
        const alpha = 0.45 + p.scale * 0.55;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(37, 99, 166, ${alpha})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Subtle day-side highlight & rim
      const sheen = ctx.createRadialGradient(
        CX - R * 0.35,
        CY - R * 0.4,
        0,
        CX - R * 0.35,
        CY - R * 0.4,
        R * 1.25
      );
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
      sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0.05)');
      sheen.addColorStop(1, 'rgba(23, 74, 115, 0.14)');
      ctx.beginPath();
      ctx.arc(CX, CY, R, 0, Math.PI * 2);
      ctx.fillStyle = sheen;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(CX, CY, R - 0.5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(23, 74, 115, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Front half of satellite orbit ring + orbiting satellite beacon
      const satAngle = ((rot * 2.2) % 360) * (Math.PI / 180);
      ctx.save();
      ctx.translate(CX, CY);
      ctx.rotate(-0.42);
      ctx.beginPath();
      ctx.ellipse(0, 0, R * 1.32, R * 0.42, 0, 0, Math.PI);
      ctx.strokeStyle = 'rgba(37, 99, 166, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.stroke();

      const sx = Math.cos(satAngle) * (R * 1.32);
      const sy = Math.sin(satAngle) * (R * 0.42);
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(sx, sy, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = '#35A879';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    };

    let raf = 0;
    const animate = () => {
      if (!pausedRef.current) rotationRef.current += 0.08;
      drawGlobe(rotationRef.current);
      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);

    return () => cancelAnimationFrame(raf);
  }, [markers, size]);

  return (
    <div
      className={`relative select-none ${className}`}
      title="Hover to pause satellite orbit"
      onMouseEnter={() => {
        pausedRef.current = true;
      }}
      onMouseLeave={() => {
        pausedRef.current = false;
      }}
    >
      <canvas ref={canvasRef} style={{ width: size, height: size }} />
    </div>
  );
}
