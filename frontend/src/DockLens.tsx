import { useEffect, useRef, useState } from 'react';

const scale = 52;

// The dock is a capsule. Store the sampling offset in RG and reflected light
// in B. Only the geometry is cached, so scrolling content stays live.
function lensMap(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const pixels = ctx.createImageData(canvas.width, canvas.height);
  const radius = height / 2;
  const halfLine = width / 2 - radius;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const px = (x + .5) / 2 - width / 2;
      const py = (y + .5) / 2 - radius;
      const dx = px - Math.max(-halfLine, Math.min(halfLine, px));
      const length = Math.hypot(dx, py);
      const depth = Math.max(0, Math.min(1, (radius - length) / radius));
      const cosTheta = Math.sin(depth ** .25 * Math.PI / 2);
      const bend = .62 * (1 - cosTheta);
      const fresnel = .04 + .96 * (1 - cosTheta) ** 5;
      const light = Math.max(0, -(dx * .65 + py * .76) / (length || 1));
      const i = (y * canvas.width + x) * 4;
      pixels.data[i] = 127.5 - 255 * bend * (dx + px * .08) / scale;
      pixels.data[i + 1] = 127.5 - 255 * bend * py / scale;
      pixels.data[i + 2] = 255 * (fresnel + light * bend);
      pixels.data[i + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas.toDataURL();
}

export function DockLens() {
  const ref = useRef<SVGSVGElement>(null);
  const [map, setMap] = useState<string>();
  useEffect(() => {
    const bar = ref.current?.nextElementSibling;
    // WebKit accepts url() in CSS but cannot apply SVG backdrop filters.
    if (!bar || !CSS.supports('backdrop-filter', 'url(#dock-lens)') ||
        !/Chrome\//.test(navigator.userAgent)) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.target.getBoundingClientRect();
      if (width && height) setMap(lensMap(Math.round(width), Math.round(height)));
    });
    observer.observe(bar, { box: 'border-box' });
    return () => observer.disconnect();
  }, []);

  return (
    <svg ref={ref} width="0" height="0" aria-hidden="true" className="absolute pointer-events-none">
      {map && (
        <filter id="dock-lens" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="1.2" edgeMode="duplicate" result="softBackdrop" />
          <feImage href={map} preserveAspectRatio="none" result="map" />
          {(['r', 'g', 'b'] as const).map((channel, i) => (
            <feDisplacementMap key={channel} in="softBackdrop" in2="map"
              xChannelSelector="R" yChannelSelector="G" scale={scale + (i - 1) * 3} result={channel} />
          ))}
          <feColorMatrix in="r" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
          <feColorMatrix in="g" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="green" />
          <feColorMatrix in="b" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="blue" />
          <feBlend in="red" in2="green" mode="screen" result="rg" />
          <feBlend in="rg" in2="blue" mode="screen" result="glass" />
          <feColorMatrix in="map" values="0 0 1 0 0  0 0 .965 0 0  0 0 .925 0 0  0 0 0 0 1" />
          <feBlend in2="glass" mode="screen" />
        </filter>
      )}
    </svg>
  );
}
