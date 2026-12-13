'use client';

import React, { useEffect, useRef, useState } from 'react';
import { extractAudioWaveform } from '@/lib/waveform';

interface AudioWaveformCanvasProps {
  url: string;
  volume: number;
  muted: boolean;
  widthPx: number;
  heightPx?: number;
  color?: string;
}

export function AudioWaveformCanvas({
  url,
  volume,
  muted,
  widthPx,
  heightPx = 36,
  color = '#22d3ee',
}: AudioWaveformCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);

  const sampleCount = Math.max(24, Math.min(240, Math.floor(widthPx / 3)));

  useEffect(() => {
    let cancelled = false;
    extractAudioWaveform(url, sampleCount).then((data) => {
      if (!cancelled) setPeaks(data);
    });
    return () => {
      cancelled = true;
    };
  }, [url, sampleCount]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || peaks.length === 0) return;

    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const safeW = Math.max(10, Math.round(widthPx));
    canvas.width = safeW * dpr;
    canvas.height = heightPx * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, safeW, heightPx);

    const gain = muted ? 0.12 : Math.max(0.15, Math.min(1.25, volume));
    ctx.fillStyle = muted ? '#52525b' : color;

    const step = safeW / peaks.length;
    const barWidth = Math.max(1.2, step * 0.62);
    const midY = heightPx / 2;

    for (let i = 0; i < peaks.length; i += 1) {
      const amp = Math.min(1, peaks[i] * gain);
      const barH = Math.max(2, amp * (heightPx - 6));
      const x = i * step;
      const y = midY - barH / 2;
      ctx.fillRect(x, y, barWidth, barH);
    }
  }, [peaks, volume, muted, widthPx, heightPx, color]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: `${Math.max(10, widthPx)}px`, height: `${heightPx}px` }}
      className="pointer-events-none block opacity-90"
    />
  );
}
