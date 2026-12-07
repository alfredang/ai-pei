"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Finger or mouse signature on a canvas. Puts a PNG data URL in a hidden input
 * named `signature` and renders the submit button, which stays disabled until
 * there is enough ink (40 px of stroke).
 */
export function SignaturePad({ submitLabel, name = "signature" }: { submitLabel: string; name?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [data, setData] = useState("");
  const [ink, setInk] = useState(0);
  const drawing = useRef<{ x: number; y: number } | null>(null);
  const inkRef = useRef(0);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const rect = c.getBoundingClientRect();
    c.width = Math.round(rect.width * ratio);
    c.height = Math.round(rect.height * ratio);
    const ctx = c.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0b1f17";
  }, []);

  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = point(e);
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const p = point(e);
    const ctx = e.currentTarget.getContext("2d")!;
    ctx.beginPath();
    ctx.moveTo(drawing.current.x, drawing.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    inkRef.current += Math.hypot(p.x - drawing.current.x, p.y - drawing.current.y);
    drawing.current = p;
  }

  function up() {
    if (!drawing.current) return;
    drawing.current = null;
    setInk(inkRef.current);
    if (inkRef.current >= 40) setData(canvasRef.current!.toDataURL("image/png"));
  }

  function clear() {
    const c = canvasRef.current!;
    const ctx = c.getContext("2d")!;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.restore();
    inkRef.current = 0;
    setInk(0);
    setData("");
  }

  const ready = ink >= 40 && data;
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between">
        <span className="portal-label">Signature</span>
        <button type="button" onClick={clear} className="text-sm text-(--color-muted) underline">Clear</button>
      </div>
      <canvas
        ref={canvasRef}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        className="w-full h-40 rounded-lg border-2 border-dashed border-(--color-border) bg-[#fff] touch-none cursor-crosshair"
        aria-label="Sign here with your finger or mouse"
        role="img"
      />
      <p className="text-xs text-(--color-muted)">{ready ? "Signature captured." : "Sign inside the box with your finger or mouse."}</p>
      <input type="hidden" name={name} value={data} />
      <button className="portal-btn px-6 justify-center" disabled={!ready}>
        {submitLabel}
      </button>
    </div>
  );
}
