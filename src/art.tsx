"use client";
import { useEffect, useRef } from "react";
export function Terrain() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    function draw() {
      const canvas = ref.current!;
      const w = innerWidth,
        h = innerHeight,
        d = Math.min(devicePixelRatio, 2);
      canvas.width = w * d;
      canvas.height = h * d;
      const c = canvas.getContext("2d")!;
      c.scale(d, d);
      let seed = 53;
      const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let j = 0; j < 2; j++) {
        const rows = 15,
          cols = Math.ceil(w / 44) + 6;
        let prev: number[][] = [];
        for (let r = 0; r < rows; r++) {
          const points: number[][] = [];
          for (let i = 0; i < cols; i++) {
            const x = (i - 3 + rand() * 0.77 + (r % 2) * 0.33) * 44,
              t = x / w,
              z = r / rows;
            const peak = Math.pow(Math.abs(t - 0.5) * 2, 2.4);
            const y =
              h *
                (0.89 +
                  0.23 * z +
                  (0.065 * Math.sin(t * 11 + z * 4 + j * 2) +
                    0.04 * Math.cos(t * 19 - z * 6 + j * 3)) *
                    (1 - z) -
                  peak * (0.32 + 0.085 * Math.sin(z * 7 + j * 4)) * (1 - z)) +
              (rand() - 0.5) * 32;
            points.push([x, y]);
            const alpha = (1 - z * 0.68) * (j ? 0.6 : 1);
            c.globalAlpha = alpha;
            c.lineWidth = 0.65;
            c.strokeStyle = "#879099";
            c.fillStyle = "#606970";
            c.beginPath();
            for (const p of [
              points[i - 1],
              prev[i],
              prev[i + (r % 2 ? 1 : -1)],
            ])
              if (p) {
                c.moveTo(x, y);
                c.lineTo(p[0], p[1]);
              }
            c.stroke();
            c.beginPath();
            c.arc(x, y, rand() > 0.87 ? 2.3 : 1.1, 0, Math.PI * 2);
            c.fill();
          }
          prev = points;
        }
      }
      if (w > 760) {
        const x = w / 2 - Math.min(980, w * 0.81) * 0.275;
        const fade = c.createRadialGradient(
          x,
          h * 0.77,
          45,
          x,
          h * 0.77,
          Math.min(w * 0.22, 285),
        );
        fade.addColorStop(0, "#000");
        fade.addColorStop(0.36, "rgba(0,0,0,.92)");
        fade.addColorStop(1, "transparent");
        c.globalCompositeOperation = "destination-out";
        c.globalAlpha = 1;
        c.fillStyle = fade;
        c.fillRect(0, 0, w, h);
      }
    }
    let lastW = innerWidth,
      lastH = innerHeight,
      raf = 0;
    function onResize() {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        // Игнорируем небольшие изменения высоты (адресная строка на мобильных),
        // иначе фон перерисовывается и «прыгает».
        if (innerWidth === lastW && Math.abs(innerHeight - lastH) < 160) return;
        lastW = innerWidth;
        lastH = innerHeight;
        draw();
      });
    }
    draw();
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, []);
  return <canvas className="terrain" ref={ref} />;
}
export function Emblem() {
  return (
    <div className="emblem">
      <svg
        viewBox="0 0 440 440"
        fill="none"
        stroke="currentColor"
        strokeWidth=".7"
        aria-hidden
      >
        <g opacity=".36">
          <circle cx="220" cy="220" r="173" />
          <circle cx="220" cy="220" r="146" strokeDasharray="3 5" />
          <path
            d="M220 2V438M2 220H438M73 73L367 367M367 73L73 367"
            strokeDasharray="3 4"
          />
        </g>
        {Array.from({ length: 120 }, (_, i) => (
          <path
            key={i}
            transform={`rotate(${i * 3} 220 220)`}
            d={`M220 39v-${i % 5 ? 4 : 10}`}
            opacity={i % 5 ? 0.36 : 0.8}
          />
        ))}
        {[0, 90, 180, 270].map((n) => (
          <g key={n} transform={`rotate(${n} 220 220)`}>
            <path d="M220 18V67M207 47H233" />
            <circle cx="220" cy="47" r="3" fill="currentColor" />
            <path d="M39 54V39H54" />
          </g>
        ))}
      </svg>
      <svg
        className="diamonds"
        viewBox="0 0 200 200"
        fill="currentColor"
        fillRule="evenodd"
        aria-hidden="true"
      >
        <path d="M0 100 100 0 200 100 100 200Z M28 100 100 28 172 100 100 172Z" />
        <path d="M42 100 100 42 158 100 100 158Z M70 100 100 70 130 100 100 130Z" />
      </svg>
    </div>
  );
}
