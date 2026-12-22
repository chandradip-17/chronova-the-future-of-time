import { useEffect, useRef } from 'react';

/**
 * Sizes a canvas to its box at device resolution and redraws when `draw`
 * changes, when the box resizes, or on every frame when `animate` is set.
 */
export function useCanvas(draw: (ctx: CanvasRenderingContext2D, width: number, height: number, time: number) => void, animate = false) {
  const ref = useRef<HTMLCanvasElement>(null);
  const latest = useRef(draw);

  useEffect(() => {
    latest.current = draw;
  });

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let frame = 0;
    const paint = (time: number) => {
      const { clientWidth: w, clientHeight: h } = canvas;
      if (!w || !h) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      latest.current(ctx, w, h, time);
    };
    if (animate) {
      let last = 0;
      const loop = (t: number) => {
        frame = requestAnimationFrame(loop);
        if (t - last < 32) return; // 30 fps is plenty for a slow rotation
        last = t;
        paint(t);
      };
      frame = requestAnimationFrame(loop);
      return () => cancelAnimationFrame(frame);
    }
    const queue = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(paint);
    };
    queue();
    const observer = new ResizeObserver(queue);
    observer.observe(canvas);
    void document.fonts?.ready.then(queue);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [draw, animate]);

  return ref;
}
