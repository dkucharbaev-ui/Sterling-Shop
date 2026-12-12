/// <reference types="@webgpu/types" />
import { useEffect, useRef } from 'react';
import shader from './picker.wgsl?raw';

type Material = 'picker' | 'prism' | 'fluid';

export function usePickerGlass(visible: boolean) {
  return useGlassLens<HTMLDivElement>(visible, 'picker');
}

export function useGlassLens<T extends HTMLElement>(visible: boolean, material: Material) {
  const ref = useRef<T>(null);

  useEffect(() => {
    const host = ref.current;
    const lens = material === 'picker' ? host?.querySelector<HTMLElement>(':scope > .lg-tab-lens') : host;
    const background = host?.closest('.sterling-interior, .sterling-home')
      ?.querySelector<HTMLImageElement>('.sterling-interior__backdrop, .sterling-home__gradient');
    if (!visible || !lens || !background || !navigator.gpu) return;

    const controller = new AbortController();
    const { signal } = controller;
    const preferences = matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more)');
    if (!preferences.matches) {
      renderLens(lens, background, controller, material).catch(error => {
        if (!signal.aborted) console.warn('Using CSS glass fallback', error);
        controller.abort();
      });
    }
    preferences.addEventListener('change', () => controller.abort(), { signal });
    return () => controller.abort();
  }, [visible, material]);

  return ref;
}

async function renderLens(lens: HTMLElement, background: HTMLImageElement, controller: AbortController, material: Material) {
  const { signal } = controller;
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'low-power' });
  if (!adapter || signal.aborted) return;
  const device = await adapter.requestDevice();
  if (signal.aborted) return device.destroy();
  signal.addEventListener('abort', () => device.destroy(), { once: true });
  device.lost.then(() => controller.abort());

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('webgpu');
  if (!context) return controller.abort();
  const format = navigator.gpu.getPreferredCanvasFormat();
  const module = device.createShaderModule({ code: shader });
  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: { module, entryPoint: 'vertex' },
    fragment: { module, entryPoint: 'fragment', targets: [{ format }] },
  });
  await background.decode();
  if (signal.aborted) return;

  // Only the fixed SVG is behind this control. Rasterize it once, never the form.
  const source = document.createElement('canvas');
  source.width = background.naturalWidth;
  source.height = background.naturalHeight;
  const paint = source.getContext('2d');
  if (!paint) return controller.abort();
  paint.drawImage(background, 0, 0);
  const texture = device.createTexture({
    size: [source.width, source.height], format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
  });
  device.queue.copyExternalImageToTexture({ source }, { texture }, [source.width, source.height]);
  const geometry = device.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const group = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: geometry } },
      { binding: 1, resource: device.createSampler({ minFilter: 'linear', magFilter: 'linear' }) },
      { binding: 2, resource: texture.createView() },
    ],
  });
  context.configure({ device, format, alphaMode: 'premultiplied' });

  let frame = 0;
  const draw = () => {
    frame = 0;
    const box = lens.getBoundingClientRect();
    const page = background.getBoundingClientRect();
    if (!box.width || !box.height || !page.width || !page.height) return;
    const corner = material === 'fluid'
      ? parseFloat(getComputedStyle(lens).borderTopLeftRadius) / box.height
      : 0.5;
    const width = Math.round(box.width * devicePixelRatio);
    const height = Math.round(box.height * devicePixelRatio);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    device.queue.writeBuffer(geometry, 0, new Float32Array([
      (box.left - page.left) / page.width, (box.top - page.top) / page.height,
      box.width / page.width, box.height / page.height, width, height,
      Number(lens.style.getPropertyValue('--lg-lift')), Number(material !== 'picker'), corner,
    ]));
    paintLens();
  };

  const paintLens = () => {
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({ colorAttachments: [{
      view: context.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store',
    }] });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.draw(3);
    pass.end();
    device.queue.submit([encoder.finish()]);
  };

  const schedule = () => { frame ||= requestAnimationFrame(draw); };
  const resize = new ResizeObserver(schedule);
  resize.observe(lens);
  resize.observe(background);
  const movement = new MutationObserver(schedule);
  movement.observe(lens, { attributes: true, attributeFilter: ['style'] });
  window.addEventListener('scroll', schedule, { capture: true, passive: true, signal });
  lens.closest('.sterling-panel-enter, .sterling-home__actions')?.addEventListener('animationend', schedule, { signal });
  window.addEventListener('resize', schedule, { signal });
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    resize.disconnect();
    movement.disconnect();
    canvas.remove();
    context.unconfigure();
  }, { once: true });
  if (material === 'fluid') {
    // Animate the reflections only. Geometry updates stay event-driven.
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const time = new Float32Array(1);
    let animation = 0;
    let last = 0;
    const animate = (now: number) => {
      if (now - last >= 1000 / 30 - 1) {
        last = now;
        time[0] = now / 1000;
        device.queue.writeBuffer(geometry, 36, time);
        paintLens();
      }
      animation = requestAnimationFrame(animate);
    };
    const syncMotion = () => {
      cancelAnimationFrame(animation);
      if (!reducedMotion.matches && !document.hidden) animation = requestAnimationFrame(animate);
    };
    reducedMotion.addEventListener('change', syncMotion, { signal });
    document.addEventListener('visibilitychange', syncMotion, { signal });
    signal.addEventListener('abort', () => cancelAnimationFrame(animation), { once: true });
    syncMotion();
  }
  lens.prepend(canvas);
  draw();
}
