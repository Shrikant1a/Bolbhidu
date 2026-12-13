"""AI intelligence module: smart music analysis/selection, AI title generation, and 3-second hook generation."""
import json
import os
from pathlib import Path
import re
from typing import Any, List, Optional

import numpy as np
import requests
from sklearn.feature_extraction.text import TfidfVectorizer

from video_analyzer import extract_pcm_audio


def analyze_audio_track(audio_path: str) -> dict[str, Any]:
    """
    Analyze an audio file using real DSP (onset autocorrelation for BPM,
    FFT spectral centroid for brightness, and RMS energy) to classify mood.
    """
    path = Path(audio_path)
    samples, sr = extract_pcm_audio(str(path), sample_rate=16000)
    if len(samples) < sr:
        return {
            "fileName": path.name,
            "path": str(path),
            "bpm": 110,
            "energyDb": -20.0,
            "spectralCentroidHz": 1800.0,
            "mood": "corporate",
        }

    # Limit analysis to first 45s for speed
    samples = samples[: sr * 45]
    rms = float(np.sqrt(np.mean(samples ** 2) + 1e-10))
    energy_db = round(max(-60.0, min(0.0, 20.0 * float(np.log10(rms)))), 2)

    # Spectral centroid
    windowed = samples[: min(len(samples), sr * 10)]
    spectrum = np.abs(np.fft.rfft(windowed))
    freqs = np.fft.rfftfreq(len(windowed), d=1.0 / sr)
    spec_sum = float(np.sum(spectrum) + 1e-9)
    centroid = round(float(np.sum(freqs * spectrum) / spec_sum), 1)

    # Onset energy envelope & BPM estimation via autocorrelation
    hop = 512
    frame_energies = np.array(
        [
            float(np.sqrt(np.mean(samples[i : i + hop] ** 2)))
            for i in range(0, len(samples) - hop, hop)
        ],
        dtype=np.float32,
    )
    onset = np.maximum(0.0, np.diff(frame_energies, prepend=frame_energies[0]))
    onset = onset - np.mean(onset)
    env_rate = sr / hop  # ~31.25 Hz

    bpm = 110
    if len(onset) > int(env_rate * 4):
        corr = np.correlate(onset, onset, mode="full")[len(onset) - 1 :]
        min_lag = max(1, int(env_rate * 60.0 / 170.0))
        max_lag = min(len(corr) - 1, int(env_rate * 60.0 / 65.0))
        if max_lag > min_lag:
            best_lag = min_lag + int(np.argmax(corr[min_lag:max_lag]))
            bpm = int(round(60.0 * env_rate / best_lag))

    # Mood classification from BPM, energy, and brightness
    if bpm >= 118 and energy_db > -20.0:
        mood = "energetic" if centroid > 1900 else "motivational"
    elif bpm <= 92 and centroid < 1650:
        mood = "cinematic" if energy_db > -24.0 else "ambient"
    elif 92 < bpm < 118 and centroid >= 1650:
        mood = "corporate"
    else:
        mood = "chill"

    return {
        "fileName": path.name,
        "path": str(path),
        "bpm": bpm,
        "energyDb": energy_db,
        "spectralCentroidHz": centroid,
        "mood": mood,
    }


def select_smart_background_music(
    candidate_paths: List[str],
    editing_rules: dict[str, Any],
) -> dict[str, Any]:
    """
    Analyze all candidate audio tracks and select the best match
    for the active preset's target mood and BPM range.
    """
    existing = [p for p in candidate_paths if p and Path(p).exists()]
    if not existing:
        return {
            "selectedPath": None,
            "selectedFileName": None,
            "matchScore": 0,
            "reason": "No background music tracks available in project audio.",
            "candidates": [],
        }

    target_mood = str(editing_rules.get("musicMoodTarget", "energetic")).lower()
    bpm_range = editing_rules.get("targetBpmRange", [100, 130])
    bpm_min, bpm_max = float(bpm_range[0]), float(bpm_range[1])
    bpm_mid = (bpm_min + bpm_max) / 2.0

    scored_tracks: List[dict[str, Any]] = []
    for path in existing:
        features = analyze_audio_track(path)
        bpm = float(features["bpm"])
        mood = str(features["mood"]).lower()

        bpm_dist = abs(bpm - bpm_mid) / max(20.0, (bpm_max - bpm_min))
        bpm_score = max(0.0, 1.0 - bpm_dist * 0.6)
        mood_score = 1.0 if mood == target_mood else 0.55
        total_score = round((0.55 * mood_score + 0.45 * bpm_score) * 100.0, 1)

        features["matchScore"] = total_score
        scored_tracks.append(features)

    scored_tracks.sort(key=lambda t: t["matchScore"], reverse=True)
    best = scored_tracks[0]
    return {
        "selectedPath": best["path"],
        "selectedFileName": best["fileName"],
        "bpm": best["bpm"],
        "mood": best["mood"],
        "matchScore": best["matchScore"],
        "reason": f"Matched '{best['mood']}' mood ({best['bpm']} BPM) to {editing_rules.get('id', 'preset')} target ({target_mood}, {int(bpm_min)}-{int(bpm_max)} BPM)",
        "candidates": scored_tracks,
    }


def _extract_top_keyphrases(text: str, top_k: int = 5) -> List[str]:
    """Extract real salient keyphrases from transcript text using TF-IDF."""
    cleaned = re.sub(r"\s+", " ", text).strip()
    if not cleaned:
        return []

    sentences = [s.strip() for s in re.split(r"[.!?]+", cleaned) if len(s.strip().split()) >= 2]
    if not sentences:
        sentences = [cleaned]

    try:
        vec = TfidfVectorizer(ngram_range=(1, 2), stop_words="english", max_features=32)
        mat = vec.fit_transform(sentences)
        names = vec.get_feature_names_out()
        scores = np.asarray(mat.sum(axis=0)).ravel()
        order = np.argsort(scores)[::-1]
        phrases = [str(names[i]).title() for i in order[:top_k] if scores[i] > 0]
        if phrases:
            return phrases
    except Exception:
        pass

    words = [w for w in re.findall(r"[A-Za-z0-9']+", cleaned) if len(w) > 3]
    seen: List[str] = []
    for w in words:
        tw = w.title()
        if tw not in seen:
            seen.append(tw)
        if len(seen) >= top_k:
            break
    return seen


def _try_llm_titles_and_hook(
    transcript_text: str, preset_name: str, platform: str
) -> Optional[dict[str, Any]]:
    """Call OpenAI or Gemini API if an API key is configured in environment."""
    openai_key = os.getenv("OPENAI_API_KEY", "").strip()
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not openai_key and not gemini_key:
        return None

    prompt = (
        f"You are a viral short-form video editor. Preset: {preset_name}. Platform: {platform}.\n"
        f"Transcript:\n{transcript_text[:1800]}\n\n"
        "Return strict JSON with keys:\n"
        '- "titles": array of 4 objects {"title": string, "angle": string, "viralScore": number 70-99}\n'
        '- "hook": {"headline": string (max 8 words for first 3 seconds), "subtext": string (max 10 words)}\n'
        '- "hashtags": array of 5 hashtag strings'
    )

    try:
        if openai_key:
            resp = requests.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {openai_key}", "Content-Type": "application/json"},
                json={
                    "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
                    "messages": [{"role": "user", "content": prompt}],
                    "response_format": {"type": "json_object"},
                    "temperature": 0.7,
                },
                timeout=12,
            )
            if resp.ok:
                content = resp.json()["choices"][0]["message"]["content"]
                return json.loads(content)

        if gemini_key:
            resp = requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={gemini_key}",
                headers={"Content-Type": "application/json"},
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"responseMimeType": "application/json"},
                },
                timeout=12,
            )
            if resp.ok:
                content = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                return json.loads(content)
    except Exception:
        return None
    return None


def generate_titles_and_hook(
    transcript_segments: List[dict[str, Any]],
    preset_name: str = "Viral Instagram",
    platform: str = "Instagram Reels",
    fallback_script: str = "",
) -> dict[str, Any]:
    """
    Generate AI video titles and a 3-second opening hook grounded in the actual
    transcript (using LLM if API key is configured, or TF-IDF NLP extraction).
    """
    full_text = " ".join(str(s.get("text", "")).strip() for s in transcript_segments).strip()
    if not full_text:
        full_text = fallback_script.strip() or "Transform raw footage into high-retention short video"

    llm_res = _try_llm_titles_and_hook(full_text, preset_name, platform)
    if llm_res and isinstance(llm_res.get("titles"), list) and llm_res.get("hook"):
        return {
            "engine": "llm-api",
            "titles": llm_res["titles"][:5],
            "hook": {
                "headline": str(llm_res["hook"].get("headline", ""))[:70],
                "subtext": str(llm_res["hook"].get("subtext", ""))[:90],
                "durationSec": 3.0,
            },
            "hashtags": llm_res.get("hashtags", []),
            "keyphrases": _extract_top_keyphrases(full_text, top_k=5),
        }

    keyphrases = _extract_top_keyphrases(full_text, top_k=5)
    primary_topic = keyphrases[0] if keyphrases else "This Editing Secret"
    secondary_topic = keyphrases[1] if len(keyphrases) > 1 else "Better Results"

    first_sentence = re.split(r"[.!?]", full_text)[0].strip()
    first_words = " ".join(first_sentence.split()[:7]).strip()

    preset_lower = preset_name.lower()
    if "cinematic" in preset_lower:
        titles = [
            {"title": f"The Untold Story Behind {primary_topic}", "angle": "Cinematic Narrative", "viralScore": 91},
            {"title": f"{primary_topic}: A Visual Deep Dive", "angle": "Film Essay", "viralScore": 87},
            {"title": f"Why {primary_topic} Changes Everything", "angle": "Emotional Arc", "viralScore": 89},
            {"title": f"Inside {primary_topic} & {secondary_topic}", "angle": "Atmospheric Cut", "viralScore": 84},
        ]
        hook_headline = f"Watch {primary_topic} Differently"
    elif "documentary" in preset_lower:
        titles = [
            {"title": f"How {primary_topic} Actually Works", "angle": "Investigative", "viralScore": 90},
            {"title": f"The Real Truth About {primary_topic}", "angle": "Documentary", "viralScore": 92},
            {"title": f"Breaking Down {primary_topic} in 30 Seconds", "angle": "Explainer", "viralScore": 86},
            {"title": f"What Nobody Tells You About {secondary_topic}", "angle": "Deep Insight", "viralScore": 88},
        ]
        hook_headline = f"The Truth About {primary_topic}"
    elif "podcast" in preset_lower:
        titles = [
            {"title": f"\"{first_words}...\" — {primary_topic}", "angle": "Podcast Clip", "viralScore": 93},
            {"title": f"The Hardest Lesson on {primary_topic}", "angle": "Candid Take", "viralScore": 89},
            {"title": f"Why Everyone Gets {primary_topic} Wrong", "angle": "Hot Take", "viralScore": 91},
            {"title": f"{primary_topic} Explained Simply", "angle": "Clip Highlight", "viralScore": 85},
        ]
        hook_headline = first_words[:42] if len(first_words) >= 8 else f"Stop Ignoring {primary_topic}"
    elif "corporate" in preset_lower:
        titles = [
            {"title": f"How Teams Master {primary_topic}", "angle": "Executive Brief", "viralScore": 86},
            {"title": f"3 Insights on {primary_topic} & {secondary_topic}", "angle": "Thought Leadership", "viralScore": 88},
            {"title": f"Modern Strategy: {primary_topic}", "angle": "B2B Spotlight", "viralScore": 84},
            {"title": f"Why {primary_topic} Drives Real Growth", "angle": "Case Study", "viralScore": 87},
        ]
        hook_headline = f"Master {primary_topic} Faster"
    elif "motivational" in preset_lower:
        titles = [
            {"title": f"Stop Waiting: Master {primary_topic} Today", "angle": "High-Impact", "viralScore": 95},
            {"title": f"This Mindset Shift on {primary_topic} Hits Hard", "angle": "Discipline", "viralScore": 92},
            {"title": f"Never Give Up On {primary_topic}", "angle": "Momentum", "viralScore": 89},
            {"title": f"How {primary_topic} Separates Winners", "angle": "Drive", "viralScore": 90},
        ]
        hook_headline = f"STOP SCROLLING: {primary_topic.upper()}"
    else:  # Viral Instagram
        titles = [
            {"title": f"Wait Until You See {primary_topic}...", "angle": "Curiosity Gap", "viralScore": 96},
            {"title": f"Nobody Talks About This {primary_topic} Hack", "angle": "Viral Hook", "viralScore": 94},
            {"title": f"How {primary_topic} Saves Hours Instantly", "angle": "Value Reel", "viralScore": 91},
            {"title": f"Stop Doing {secondary_topic} the Hard Way", "angle": "Pattern Interrupt", "viralScore": 93},
        ]
        hook_headline = f"WAIT — Don't Skip {primary_topic}!"

    hook_subtext = first_words if first_words else f"First 3s hook for {platform}"
    hashtags = [f"#{re.sub(r'[^a-zA-Z0-9]', '', kp).lower()}" for kp in keyphrases[:4] if kp]
    hashtags.append("#reels" if "instagram" in platform.lower() else "#shorts")

    return {
        "engine": "tfidf-nlp",
        "titles": titles,
        "hook": {
            "headline": hook_headline[:60],
            "subtext": hook_subtext[:80],
            "durationSec": 3.0,
        },
        "hashtags": hashtags,
        "keyphrases": keyphrases,
    }
