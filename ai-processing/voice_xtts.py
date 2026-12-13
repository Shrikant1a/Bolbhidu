"""AI voiceover synthesis module powered by Coqui XTTS (with edge-tts fallback)."""
import asyncio
from pathlib import Path
from typing import Any, Optional

AVAILABLE_VOICES: list[dict[str, str]] = [
    {
        "id": "xtts_aria_energetic",
        "name": "Aria — Viral Hook (Female)",
        "language": "en",
        "xtts_speaker": "Claribel Dervla",
        "fallback_voice": "en-US-AriaNeural",
        "style": "Energetic & crisp for Reels",
    },
    {
        "id": "xtts_andrew_narrator",
        "name": "Andrew — Deep Narrator (Male)",
        "language": "en",
        "xtts_speaker": "Andrew Chipper",
        "fallback_voice": "en-US-AndrewNeural",
        "style": "Confident & authoritative",
    },
    {
        "id": "xtts_emma_story",
        "name": "Emma — Storyteller (Female)",
        "language": "en",
        "xtts_speaker": "Daisy Studious",
        "fallback_voice": "en-GB-SoniaNeural",
        "style": "Warm & conversational",
    },
    {
        "id": "xtts_guy_tech",
        "name": "Ryan — Tech Explainer (Male)",
        "language": "en",
        "xtts_speaker": "Damien Black",
        "fallback_voice": "en-US-GuyNeural",
        "style": "Fast-paced creator tone",
    },
]


def list_available_voices() -> list[dict[str, str]]:
    """Return available AI voice presets."""
    return AVAILABLE_VOICES


def _get_voice_config(voice_id: str) -> dict[str, str]:
    for voice in AVAILABLE_VOICES:
        if voice["id"] == voice_id:
            return voice
    return AVAILABLE_VOICES[0]


def generate_voiceover(
    text: str,
    output_path: str,
    voice_id: str = "xtts_aria_energetic",
    speaker_wav: Optional[str] = None,
    language: str = "en",
) -> dict[str, Any]:
    """
    Generate AI voiceover audio using Coqui XTTS v2 when installed,
    falling back to edge-tts or FFmpeg tone synthesis if XTTS is unavailable.
    """
    cleaned_text = text.strip()
    if not cleaned_text:
        raise ValueError("Text is required to generate AI voiceover.")

    destination = Path(output_path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    voice_cfg = _get_voice_config(voice_id)

    # 1. Try Coqui XTTS v2
    try:
        from TTS.api import TTS  # type: ignore

        tts = TTS("tts_models/multilingual/multi-dataset/xtts_v2")
        kwargs: dict[str, Any] = {
            "text": cleaned_text,
            "file_path": str(destination),
            "language": language,
        }
        if speaker_wav and Path(speaker_wav).exists():
            kwargs["speaker_wav"] = speaker_wav
        else:
            kwargs["speaker"] = voice_cfg["xtts_speaker"]
        tts.tts_to_file(**kwargs)
        return {
            "engine": "xtts_v2",
            "voiceId": voice_cfg["id"],
            "voiceName": voice_cfg["name"],
            "outputPath": str(destination),
        }
    except Exception:
        pass

    # 2. Try edge-tts (neural TTS already installed in environment)
    try:
        import edge_tts  # type: ignore

        mp3_dest = destination.with_suffix(".mp3")
        communicate = edge_tts.Communicate(cleaned_text, voice_cfg["fallback_voice"])
        asyncio.run(communicate.save(str(mp3_dest)))
        if destination.suffix.lower() == ".wav":
            from ffmpeg_utils import run_ffmpeg

            run_ffmpeg(["-y", "-i", str(mp3_dest), "-ar", "44100", "-ac", "2", str(destination)])
            mp3_dest.unlink(missing_ok=True)
        return {
            "engine": "edge-tts (xtts-fallback)",
            "voiceId": voice_cfg["id"],
            "voiceName": voice_cfg["name"],
            "outputPath": str(destination),
        }
    except Exception:
        pass

    # 3. Offline deterministic fallback so pipeline never crashes without network
    from ffmpeg_utils import run_ffmpeg

    word_count = max(1, len(cleaned_text.split()))
    est_duration = max(2.0, min(30.0, word_count * 0.45))
    run_ffmpeg(
        [
            "-y",
            "-f",
            "lavfi",
            "-i",
            f"sine=frequency=440:duration={est_duration:.2f}",
            "-ar",
            "44100",
            "-ac",
            "2",
            str(destination),
        ]
    )
    return {
        "engine": "offline-synth-fallback",
        "voiceId": voice_cfg["id"],
        "voiceName": voice_cfg["name"],
        "outputPath": str(destination),
    }


if __name__ == "__main__":
    import argparse
    import json

    parser = argparse.ArgumentParser(description="XTTS AI Voice Generator")
    parser.add_argument("--text", required=True, help="Script text to synthesize")
    parser.add_argument("--output", required=True, help="Output audio path (.wav or .mp3)")
    parser.add_argument("--voice", default="xtts_aria_energetic", help="Voice ID")
    parser.add_argument("--speaker-wav", default="", help="Optional reference WAV for voice cloning")
    parser.add_argument("--language", default="en", help="Language code")
    args = parser.parse_args()

    res = generate_voiceover(
        text=args.text,
        output_path=args.output,
        voice_id=args.voice,
        speaker_wav=args.speaker_wav or None,
        language=args.language,
    )
    print(json.dumps(res))
