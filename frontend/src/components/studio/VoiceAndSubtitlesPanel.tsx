'use client';

import React, { useEffect, useState } from 'react';
import {
  Captions,
  Loader2,
  Mic,
  Play,
  Sparkles,
  Volume2,
  Wand2,
} from 'lucide-react';
import {
  fetchAvailableVoices,
  generateAiVoice,
  generateSubtitles,
  startVideoRenderJob,
} from '@/lib/aiApi';
import { getAssetMediaUrl } from '@/lib/uploadApi';
import {
  SubtitleSegment,
  SubtitleStyleConfig,
  UploadedAsset,
  VoicePreset,
} from '@/types/studio';

interface VoiceAndSubtitlesPanelProps {
  projectId: string;
  projectTitle: string;
  assets: UploadedAsset[];
  onVoiceSaved: (asset: UploadedAsset) => void;
  onRenderStarted: (jobId: string) => void;
}

const FONT_OPTIONS = ['Arial', 'Impact', 'Verdana', 'Georgia', 'Trebuchet MS'];

export function VoiceAndSubtitlesPanel({
  projectId,
  projectTitle,
  assets,
  onVoiceSaved,
  onRenderStarted,
}: VoiceAndSubtitlesPanelProps) {
  const [voices, setVoices] = useState<VoicePreset[]>([]);
  const [selectedVoiceId, setSelectedVoiceId] = useState('xtts_aria_energetic');
  const [scriptText, setScriptText] = useState(
    'Stop scrolling! Here are three AI tools that turn raw clips into viral reels in seconds.'
  );
  const [generatedVoiceAsset, setGeneratedVoiceAsset] =
    useState<UploadedAsset | null>(null);
  const [isGeneratingVoice, setIsGeneratingVoice] = useState(false);

  const [segments, setSegments] = useState<SubtitleSegment[]>([]);
  const [isGeneratingSubs, setIsGeneratingSubs] = useState(false);
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyleConfig>({
    font: 'Arial',
    size: 58,
    color: '#FFFFFF',
    highlightColor: '#FACC15',
    animated: true,
  });

  const [isRendering, setIsRendering] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    fetchAvailableVoices()
      .then((list) => {
        if (list.length > 0) {
          setVoices(list);
          setSelectedVoiceId(list[0].id);
        }
      })
      .catch(() => {
        setVoices([
          {
            id: 'xtts_aria_energetic',
            name: 'Aria — Viral Hook (Female)',
            language: 'en',
            style: 'Energetic & crisp',
          },
        ]);
      });
  }, []);

  const handleGenerateVoice = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setIsGeneratingVoice(true);
    try {
      const res = await generateAiVoice({
        projectId,
        text: scriptText,
        voiceId: selectedVoiceId,
      });
      setGeneratedVoiceAsset(res.asset);
      onVoiceSaved(res.asset);
      setStatusMessage(`AI voice generated (${res.engine}) and saved to project audio.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to generate AI voice.'
      );
    } finally {
      setIsGeneratingVoice(false);
    }
  };

  const handleGenerateSubtitles = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    const sourceAsset =
      generatedVoiceAsset ||
      assets.find((a) => a.category === 'audio') ||
      assets.find((a) => a.category === 'raw-footage');

    if (!sourceAsset) {
      setErrorMessage(
        'Generate an AI voiceover or upload an audio/video file first.'
      );
      return;
    }

    setIsGeneratingSubs(true);
    try {
      const res = await generateSubtitles({
        projectId,
        fileName: sourceAsset.fileName,
        category: sourceAsset.category,
        fallbackScript: scriptText,
      });
      setSegments(res.segments);
      setStatusMessage(
        `Generated ${res.segments.length} timestamped subtitle segments (${res.engine}).`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to generate subtitles.'
      );
    } finally {
      setIsGeneratingSubs(false);
    }
  };

  const handleSegmentTextChange = (index: number, newText: string) => {
    setSegments((prev) =>
      prev.map((seg, i) => (i === index ? { ...seg, text: newText } : seg))
    );
  };

  const handleRenderWithVoiceAndSubs = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setIsRendering(true);
    try {
      const job = await startVideoRenderJob({
        projectId,
        title: projectTitle,
        platform: 'Instagram Reels',
        scriptText,
        voiceId: selectedVoiceId,
        enableSubtitles: true,
        subtitleSegments: segments,
        subtitleStyle,
      });
      onRenderStarted(job.jobId);
      setStatusMessage(`Video render job queued (${job.jobId}) with AI voice & synced subtitles.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to start render job.'
      );
    } finally {
      setIsRendering(false);
    }
  };

  return (
    <section
      aria-label="AI Voice and Subtitles Studio"
      className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-5 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-500/30 bg-violet-500/10 text-violet-400">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              AI Voiceover (XTTS) &amp; Auto-Subtitles (Whisper)
            </h2>
            <p className="text-xs text-zinc-400">
              Generate voiceovers, preview audio, customize animated captions, and render to 9:16 MP4
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRenderWithVoiceAndSubs}
          disabled={isRendering}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-600/20 hover:from-violet-500 hover:to-indigo-500 disabled:opacity-60 cursor-pointer"
        >
          {isRendering ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Wand2 className="h-3.5 w-3.5" />
          )}
          Render Reel with Voice &amp; Subtitles
        </button>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {errorMessage}
        </div>
      )}
      {statusMessage && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          {statusMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: XTTS AI Voice Generation */}
        <div className="space-y-4 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-semibold text-white">
              <Mic className="h-4 w-4 text-fuchsia-400" />
              XTTS AI Voiceover
            </span>
            <span className="text-[11px] text-zinc-500">Saves to /audio</span>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Select Voice
            </label>
            <select
              value={selectedVoiceId}
              onChange={(e) => setSelectedVoiceId(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 focus:border-violet-500 focus:outline-none"
            >
              {voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} — {v.style}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Voiceover Script
            </label>
            <textarea
              rows={3}
              value={scriptText}
              onChange={(e) => setScriptText(e.target.value)}
              placeholder="Enter text for XTTS AI voice generation..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleGenerateVoice}
            disabled={isGeneratingVoice || !scriptText.trim()}
            className="inline-flex items-center gap-2 rounded-xl border border-fuchsia-500/40 bg-fuchsia-500/15 px-4 py-2 text-xs font-medium text-fuchsia-200 hover:bg-fuchsia-500/25 disabled:opacity-50 cursor-pointer"
          >
            {isGeneratingVoice ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
            Generate &amp; Save AI Voice
          </button>

          {generatedVoiceAsset && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="truncate font-medium text-zinc-200">
                  {generatedVoiceAsset.name}
                </span>
                <span className="text-[10px] text-emerald-400">Saved</span>
              </div>
              <audio
                src={getAssetMediaUrl(generatedVoiceAsset.url)}
                controls
                className="w-full h-8"
              />
            </div>
          )}
        </div>

        {/* Right: Whisper Subtitles & Styling */}
        <div className="space-y-4 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-semibold text-white">
              <Captions className="h-4 w-4 text-cyan-400" />
              Whisper Subtitles &amp; Styling
            </span>
            <button
              type="button"
              onClick={handleGenerateSubtitles}
              disabled={isGeneratingSubs}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50 cursor-pointer"
            >
              {isGeneratingSubs ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Play className="h-3 w-3" />
              )}
              Auto-Generate Subtitles
            </button>
          </div>

          {/* Style Controls */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Font</label>
              <select
                value={subtitleStyle.font}
                onChange={(e) =>
                  setSubtitleStyle((s) => ({ ...s, font: e.target.value }))
                }
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs text-zinc-100"
              >
                {FONT_OPTIONS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">
                Size ({subtitleStyle.size}px)
              </label>
              <input
                type="range"
                min={36}
                max={84}
                value={subtitleStyle.size}
                onChange={(e) =>
                  setSubtitleStyle((s) => ({ ...s, size: Number(e.target.value) }))
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Text Color</label>
              <input
                type="color"
                value={subtitleStyle.color}
                onChange={(e) =>
                  setSubtitleStyle((s) => ({ ...s, color: e.target.value }))
                }
                className="h-8 w-full rounded-lg border border-zinc-800 bg-zinc-900 cursor-pointer"
              />
            </div>

            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Highlight</label>
              <input
                type="color"
                value={subtitleStyle.highlightColor}
                onChange={(e) =>
                  setSubtitleStyle((s) => ({
                    ...s,
                    highlightColor: e.target.value,
                  }))
                }
                className="h-8 w-full rounded-lg border border-zinc-800 bg-zinc-900 cursor-pointer"
              />
            </div>
          </div>

          <label className="flex items-center justify-between rounded-lg border border-zinc-800/80 bg-zinc-900/50 px-3 py-2 text-xs text-zinc-200 cursor-pointer">
            <span>Animated Pop-In &amp; Word Highlight Captions</span>
            <input
              type="checkbox"
              checked={subtitleStyle.animated}
              onChange={(e) =>
                setSubtitleStyle((s) => ({ ...s, animated: e.target.checked }))
              }
              className="h-4 w-4 accent-cyan-400"
            />
          </label>

          {/* Live Caption Preview */}
          <div className="rounded-xl border border-zinc-800 bg-black/80 py-3 px-4 text-center">
            <span
              style={{
                fontFamily: subtitleStyle.font,
                fontSize: `${Math.min(26, Math.round(subtitleStyle.size * 0.38))}px`,
                color: subtitleStyle.color,
              }}
              className={`font-bold tracking-tight inline-block ${
                subtitleStyle.animated ? 'animate-pulse' : ''
              }`}
            >
              Viral{' '}
              <span style={{ color: subtitleStyle.highlightColor }}>
                AI Captions
              </span>{' '}
              Preview
            </span>
          </div>

          {/* Timestamped Segments */}
          {segments.length > 0 && (
            <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
              {segments.map((seg, idx) => (
                <div
                  key={`${seg.start}_${idx}`}
                  className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/70 px-2.5 py-1.5"
                >
                  <span className="shrink-0 font-mono text-[10px] text-cyan-300">
                    {seg.start.toFixed(1)}s–{seg.end.toFixed(1)}s
                  </span>
                  <input
                    type="text"
                    value={seg.text}
                    onChange={(e) => handleSegmentTextChange(idx, e.target.value)}
                    className="w-full bg-transparent text-xs text-zinc-200 focus:outline-none"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
