"""Speech-to-text transcription and multi-style animated ASS subtitle generation."""
from pathlib import Path
import re
from typing import Any, List, Optional

import numpy as np

from video_analyzer import extract_pcm_audio, probe_video


def _format_ass_time(seconds: float) -> str:
    """Format seconds into ASS timestamp H:MM:SS.cc."""
    total_cs = max(0, int(round(seconds * 100)))
    cs = total_cs % 100
    total_s = total_cs // 100
    s = total_s % 60
    total_m = total_s // 60
    m = total_m % 60
    h = total_m // 60
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def _hex_to_ass_color(hex_color: str, alpha_hex: str = "00") -> str:
    """Convert #RRGGBB to ASS &HAABBGGRR format."""
    cleaned = hex_color.strip().lstrip("#")
    if len(cleaned) != 6 or not re.fullmatch(r"[0-9a-fA-F]{6}", cleaned):
        return f"&H{alpha_hex}FFFFFF"
    r, g, b = cleaned[0:2], cleaned[2:4], cleaned[4:6]
    return f"&H{alpha_hex}{b}{g}{r}".upper()


def _energy_aligned_segments(
    audio_path: str, script_text: str, total_duration: float
) -> List[dict[str, Any]]:
    """
    Align script phrases to real speech-energy bursts detected in the audio waveform
    when Whisper is unavailable.
    """
    words = [w for w in script_text.strip().split() if w]
    if not words:
        return []

    chunk_size = 4
    chunks = [" ".join(words[i : i + chunk_size]) for i in range(0, len(words), chunk_size)]
    dur = max(1.0, total_duration)

    samples, sr = extract_pcm_audio(audio_path, sample_rate=8000)
    if len(samples) > sr // 2:
        hop = int(sr * 0.1)  # 100ms frames
        energies = np.array(
            [
                float(np.sqrt(np.mean(samples[i : i + hop] ** 2)))
                for i in range(0, len(samples) - hop, hop)
            ],
            dtype=np.float32,
        )
        thresh = max(0.01, float(np.percentile(energies, 35)))
        active_idx = np.where(energies >= thresh)[0]
        if len(active_idx) >= len(chunks):
            span_start = float(active_idx[0]) * 0.1
            span_end = min(dur, float(active_idx[-1] + 1) * 0.1)
            active_dur = max(1.0, span_end - span_start)
            step = active_dur / len(chunks)
            return [
                {
                    "start": round(span_start + idx * step, 2),
                    "end": round(min(dur, span_start + (idx + 1) * step), 2),
                    "text": text,
                }
                for idx, text in enumerate(chunks)
            ]

    step = dur / len(chunks)
    return [
        {
            "start": round(idx * step, 2),
            "end": round(max(idx * step + 0.3, min(dur, (idx + 1) * step)), 2),
            "text": text,
        }
        for idx, text in enumerate(chunks)
    ]


def transcribe_audio(
    audio_path: str,
    model_size: str = "base",
    fallback_script: str = "",
) -> dict[str, Any]:
    """
    Transcribe audio/video file into timestamped segments using OpenAI Whisper,
    with real audio-energy-aligned script segmentation fallback if Whisper is not installed.
    """
    source = Path(audio_path)
    if not source.exists():
        raise FileNotFoundError(f"Audio source not found: {source}")

    info = probe_video(str(source))
    total_duration = info.duration if info.duration > 0 else 5.0

    try:
        import whisper  # type: ignore

        model = whisper.load_model(model_size)
        result = model.transcribe(str(source), word_timestamps=True)
        segments: List[dict[str, Any]] = []
        for seg in result.get("segments", []):
            text = str(seg.get("text", "")).strip()
            if not text:
                continue
            segments.append(
                {
                    "start": round(float(seg["start"]), 2),
                    "end": round(float(seg["end"]), 2),
                    "text": text,
                }
            )
        if segments:
            return {
                "engine": f"whisper-{model_size}",
                "source": str(source),
                "duration": round(total_duration, 2),
                "segments": segments,
            }
    except Exception:
        pass

    text_source = fallback_script.strip() or "AI generated vertical reel"
    segments = _energy_aligned_segments(str(source), text_source, total_duration)
    return {
        "engine": "energy-aligned-speech",
        "source": str(source),
        "duration": round(total_duration, 2),
        "segments": segments,
    }


def _build_animated_ass_text(
    text: str,
    duration_sec: float,
    animation_style: str,
    animated: bool,
) -> str:
    """Format a subtitle line with ASS override tags for the requested animation style."""
    if not animated:
        return text

    duration_cs = max(20, int(round(duration_sec * 100)))
    words = text.split()
    per_word_cs = max(10, duration_cs // max(1, len(words)))

    if animation_style == "kinetic_bounce":
        karaoke = " ".join(f"{{\\k{per_word_cs}}}{w}" for w in words)
        return (
            r"{\fscx70\fscy70\t(0,90,\fscx115\fscy115)\t(90,180,\fscx96\fscy96)\t(180,250,\fscx100\fscy100)}"
            + karaoke
        )
    if animation_style == "fade_slide":
        return r"{\fad(180,150)\move(540,1690,540,1640,0,220)}" + text
    if animation_style == "typewriter_glow":
        karaoke = " ".join(f"{{\\k{per_word_cs}}}{w}" for w in words)
        return r"{\blur2\fad(100,100)}" + karaoke
    if animation_style == "minimal_clean":
        return r"{\fad(140,140)}" + text

    # Default: pop_karaoke (Hormozi-style pop-in + word-by-word highlight)
    karaoke_text = " ".join(f"{{\\k{per_word_cs}}}{w}" for w in words)
    anim_prefix = r"{\fscx85\fscy85\t(0,120,\fscx106\fscy106)\t(120,220,\fscx100\fscy100)}"
    return f"{anim_prefix}{karaoke_text}"


def write_ass_subtitles(
    segments: List[dict[str, Any]],
    output_ass_path: str,
    font_name: str = "Arial",
    font_size: int = 58,
    primary_color: str = "#FFFFFF",
    highlight_color: str = "#FACC15",
    animated: bool = True,
    animation_style: str = "pop_karaoke",
    position: str = "bottom",
    hook_headline: str = "",
    hook_duration_sec: float = 3.0,
) -> Path:
    """
    Write an ASS subtitle file with customizable font, size, color, position,
    animation style, and optional 3-second opening hook banner.
    """
    dest = Path(output_ass_path)
    dest.parent.mkdir(parents=True, exist_ok=True)

    ass_primary = _hex_to_ass_color(primary_color)
    ass_secondary = _hex_to_ass_color(highlight_color)

    alignment_map = {"bottom": 2, "center": 5, "top": 8}
    alignment = alignment_map.get(position, 2)
    margin_v = 260 if alignment == 2 else 140

    header = f"""[Script Info]
Title: Viral Reel Studio Captions
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,{font_name},{font_size},{ass_primary},{ass_secondary},&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,4,2,{alignment},60,60,{margin_v},1
Style: HookBanner,Impact,68,&H0000D7FF,&H00FFFFFF,&H00000000,&HB0000000,-1,0,0,0,100,100,1,0,3,6,0,8,55,55,190,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""

    lines: List[str] = [header]

    if hook_headline.strip():
        hook_end = _format_ass_time(max(1.5, hook_duration_sec))
        clean_hook = hook_headline.replace("\n", " ").strip()
        hook_anim = r"{\fscx80\fscy80\t(0,150,\fscx105\fscy105)\t(150,260,\fscx100\fscy100)\fad(100,250)}"
        lines.append(
            f"Dialogue: 1,0:00:00.00,{hook_end},HookBanner,,0,0,0,,{hook_anim}{clean_hook}\n"
        )

    for seg in segments:
        start_s = float(seg["start"])
        end_s = float(seg["end"])
        start_str = _format_ass_time(start_s)
        end_str = _format_ass_time(end_s)
        text = str(seg["text"]).replace("\n", " ").strip()
        if not text:
            continue

        styled_text = _build_animated_ass_text(
            text=text,
            duration_sec=max(0.3, end_s - start_s),
            animation_style=animation_style,
            animated=animated,
        )
        lines.append(f"Dialogue: 0,{start_str},{end_str},Default,,0,0,0,,{styled_text}\n")

    dest.write_text("".join(lines), encoding="utf-8")
    return dest


if __name__ == "__main__":
    import argparse
    import json

    parser = argparse.ArgumentParser(description="Whisper Subtitle Generator")
    parser.add_argument("--audio", required=True, help="Path to audio or video file")
    parser.add_argument("--model", default="base", help="Whisper model size")
    parser.add_argument("--script", default="", help="Optional fallback script text")
    parser.add_argument("--ass-out", default="", help="Optional path to write .ass subtitles")
    parser.add_argument("--font", default="Arial", help="Subtitle font name")
    parser.add_argument("--size", type=int, default=58, help="Subtitle font size")
    parser.add_argument("--color", default="#FFFFFF", help="Primary hex color")
    parser.add_argument("--highlight", default="#FACC15", help="Highlight hex color")
    parser.add_argument("--animated", action="store_true", help="Enable animated captions")
    parser.add_argument("--anim-style", default="pop_karaoke", help="Subtitle animation style")
    args = parser.parse_args()

    transcript = transcribe_audio(
        audio_path=args.audio,
        model_size=args.model,
        fallback_script=args.script,
    )
    if args.ass_out:
        ass_path = write_ass_subtitles(
            segments=transcript["segments"],
            output_ass_path=args.ass_out,
            font_name=args.font,
            font_size=args.size,
            primary_color=args.color,
            highlight_color=args.highlight,
            animated=args.animated,
            animation_style=args.anim_style,
        )
        transcript["assPath"] = str(ass_path)

    print(json.dumps(transcript))
