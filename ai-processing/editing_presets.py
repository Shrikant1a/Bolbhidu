"""Configurable editing presets and rule definitions for Viral Reel Studio."""
from typing import Any

EDITING_PRESETS: dict[str, dict[str, Any]] = {
    "Cinematic": {
        "id": "Cinematic",
        "label": "Cinematic",
        "description": "Film-grade color, smooth dissolves, Ken Burns motion, and atmospheric pacing.",
        "aspectRatio": "9:16",
        "pacing": "slow",
        "minClipDuration": 2.0,
        "maxClipDuration": 7.5,
        "removeSilence": True,
        "silenceThresholdDb": -34,
        "minSilenceSec": 0.7,
        "silencePaddingSec": 0.18,
        "speechBasedCutting": True,
        "speechSnapToleranceSec": 0.45,
        "highlightWeights": {
            "speech": 0.25,
            "energy": 0.20,
            "motion": 0.35,
            "hook": 0.20,
        },
        "transitionMode": "auto",
        "defaultTransition": "dissolve",
        "transitionDuration": 0.55,
        "motionEffect": "ken_burns_in",
        "colorGrade": "eq=contrast=1.08:saturation=1.14:brightness=-0.01,unsharp=3:3:0.4",
        "subtitleAnimation": "fade_slide",
        "subtitleStyle": {
            "font": "Georgia",
            "size": 52,
            "color": "#F8FAFC",
            "highlightColor": "#FDE68A",
            "animated": True,
            "position": "bottom",
        },
        "musicMoodTarget": "cinematic",
        "targetBpmRange": [70, 105],
        "musicVolume": 0.28,
        "duckingStrength": 0.65,
        "hookEnabled": True,
        "hookDurationSec": 3.0,
        "hookMotion": "ken_burns_in",
        "hookOverlayStyle": "cinematic_serif",
    },
    "Viral Instagram": {
        "id": "Viral Instagram",
        "label": "Viral Instagram",
        "description": "Fast hook-first cuts, punch-in zooms, Hormozi-style pop captions, and high-energy beats.",
        "aspectRatio": "9:16",
        "pacing": "fast",
        "minClipDuration": 1.0,
        "maxClipDuration": 3.8,
        "removeSilence": True,
        "silenceThresholdDb": -30,
        "minSilenceSec": 0.35,
        "silencePaddingSec": 0.08,
        "speechBasedCutting": True,
        "speechSnapToleranceSec": 0.30,
        "highlightWeights": {
            "speech": 0.35,
            "energy": 0.30,
            "motion": 0.20,
            "hook": 0.15,
        },
        "transitionMode": "auto",
        "defaultTransition": "zoomin",
        "transitionDuration": 0.25,
        "motionEffect": "dynamic_auto",
        "colorGrade": "eq=contrast=1.06:saturation=1.18:brightness=0.02",
        "subtitleAnimation": "pop_karaoke",
        "subtitleStyle": {
            "font": "Impact",
            "size": 64,
            "color": "#FFFFFF",
            "highlightColor": "#FACC15",
            "animated": True,
            "position": "center",
        },
        "musicMoodTarget": "energetic",
        "targetBpmRange": [115, 145],
        "musicVolume": 0.24,
        "duckingStrength": 0.75,
        "hookEnabled": True,
        "hookDurationSec": 3.0,
        "hookMotion": "punch_in",
        "hookOverlayStyle": "viral_bold",
    },
    "Documentary": {
        "id": "Documentary",
        "label": "Documentary",
        "description": "Narrative speech-aligned cuts, natural breath pacing, subtle pan/zoom, and crisp subtitles.",
        "aspectRatio": "9:16",
        "pacing": "medium",
        "minClipDuration": 2.2,
        "maxClipDuration": 8.0,
        "removeSilence": True,
        "silenceThresholdDb": -35,
        "minSilenceSec": 0.65,
        "silencePaddingSec": 0.16,
        "speechBasedCutting": True,
        "speechSnapToleranceSec": 0.50,
        "highlightWeights": {
            "speech": 0.45,
            "energy": 0.20,
            "motion": 0.20,
            "hook": 0.15,
        },
        "transitionMode": "auto",
        "defaultTransition": "fade",
        "transitionDuration": 0.40,
        "motionEffect": "pan_right",
        "colorGrade": "eq=contrast=1.05:saturation=0.94:brightness=0.0",
        "subtitleAnimation": "minimal_clean",
        "subtitleStyle": {
            "font": "Trebuchet MS",
            "size": 52,
            "color": "#F1F5F9",
            "highlightColor": "#38BDF8",
            "animated": True,
            "position": "bottom",
        },
        "musicMoodTarget": "ambient",
        "targetBpmRange": [75, 110],
        "musicVolume": 0.20,
        "duckingStrength": 0.80,
        "hookEnabled": True,
        "hookDurationSec": 3.0,
        "hookMotion": "ken_burns_out",
        "hookOverlayStyle": "documentary_bar",
    },
    "Podcast": {
        "id": "Podcast",
        "label": "Podcast",
        "description": "Aggressive dead-air removal, strict speech-boundary jump cuts, and readable karaoke captions.",
        "aspectRatio": "9:16",
        "pacing": "fast",
        "minClipDuration": 1.2,
        "maxClipDuration": 6.5,
        "removeSilence": True,
        "silenceThresholdDb": -31,
        "minSilenceSec": 0.38,
        "silencePaddingSec": 0.10,
        "speechBasedCutting": True,
        "speechSnapToleranceSec": 0.35,
        "highlightWeights": {
            "speech": 0.55,
            "energy": 0.25,
            "motion": 0.05,
            "hook": 0.15,
        },
        "transitionMode": "cut",
        "defaultTransition": "cut",
        "transitionDuration": 0.0,
        "motionEffect": "punch_in",
        "colorGrade": "eq=contrast=1.03:saturation=1.05",
        "subtitleAnimation": "pop_karaoke",
        "subtitleStyle": {
            "font": "Arial",
            "size": 60,
            "color": "#FFFFFF",
            "highlightColor": "#22D3EE",
            "animated": True,
            "position": "bottom",
        },
        "musicMoodTarget": "chill",
        "targetBpmRange": [80, 110],
        "musicVolume": 0.12,
        "duckingStrength": 0.85,
        "hookEnabled": True,
        "hookDurationSec": 3.0,
        "hookMotion": "punch_in",
        "hookOverlayStyle": "podcast_quote",
    },
    "Corporate": {
        "id": "Corporate",
        "label": "Corporate",
        "description": "Clean minimalist framing, steady transitions, crisp audio, and polished lower-third captions.",
        "aspectRatio": "9:16",
        "pacing": "medium",
        "minClipDuration": 1.8,
        "maxClipDuration": 6.0,
        "removeSilence": True,
        "silenceThresholdDb": -33,
        "minSilenceSec": 0.50,
        "silencePaddingSec": 0.14,
        "speechBasedCutting": True,
        "speechSnapToleranceSec": 0.40,
        "highlightWeights": {
            "speech": 0.45,
            "energy": 0.20,
            "motion": 0.20,
            "hook": 0.15,
        },
        "transitionMode": "slideleft",
        "defaultTransition": "slideleft",
        "transitionDuration": 0.35,
        "motionEffect": "ken_burns_in",
        "colorGrade": "eq=contrast=1.03:saturation=1.02:brightness=0.02",
        "subtitleAnimation": "minimal_clean",
        "subtitleStyle": {
            "font": "Verdana",
            "size": 50,
            "color": "#FFFFFF",
            "highlightColor": "#60A5FA",
            "animated": True,
            "position": "bottom",
        },
        "musicMoodTarget": "corporate",
        "targetBpmRange": [95, 122],
        "musicVolume": 0.16,
        "duckingStrength": 0.82,
        "hookEnabled": True,
        "hookDurationSec": 3.0,
        "hookMotion": "ken_burns_in",
        "hookOverlayStyle": "corporate_clean",
    },
    "Motivational": {
        "id": "Motivational",
        "label": "Motivational",
        "description": "High-contrast drama, kinetic bounce captions, dynamic zoom punches, and driving beat sync.",
        "aspectRatio": "9:16",
        "pacing": "fast",
        "minClipDuration": 1.1,
        "maxClipDuration": 4.5,
        "removeSilence": True,
        "silenceThresholdDb": -31,
        "minSilenceSec": 0.40,
        "silencePaddingSec": 0.09,
        "speechBasedCutting": True,
        "speechSnapToleranceSec": 0.35,
        "highlightWeights": {
            "speech": 0.35,
            "energy": 0.35,
            "motion": 0.15,
            "hook": 0.15,
        },
        "transitionMode": "auto",
        "defaultTransition": "wipeleft",
        "transitionDuration": 0.28,
        "motionEffect": "dynamic_auto",
        "colorGrade": "eq=contrast=1.12:saturation=1.08:brightness=-0.02,unsharp=3:3:0.5",
        "subtitleAnimation": "kinetic_bounce",
        "subtitleStyle": {
            "font": "Impact",
            "size": 66,
            "color": "#FFFFFF",
            "highlightColor": "#F97316",
            "animated": True,
            "position": "center",
        },
        "musicMoodTarget": "motivational",
        "targetBpmRange": [110, 140],
        "musicVolume": 0.26,
        "duckingStrength": 0.70,
        "hookEnabled": True,
        "hookDurationSec": 3.0,
        "hookMotion": "punch_in",
        "hookOverlayStyle": "motivational_impact",
    },
}

# Map legacy preset names to the new presets so existing projects keep working
LEGACY_PRESET_ALIASES: dict[str, str] = {
    "Hormozi Bold Captions": "Viral Instagram",
    "Cinematic B-Roll Cut": "Cinematic",
    "Fast Hook + Zoom": "Motivational",
    "Minimalist Tech Clean": "Corporate",
}


def resolve_preset_name(name: str | None) -> str:
    """Resolve a preset name or legacy alias to a canonical preset key."""
    if not name:
        return "Viral Instagram"
    if name in EDITING_PRESETS:
        return name
    if name in LEGACY_PRESET_ALIASES:
        return LEGACY_PRESET_ALIASES[name]
    lowered = name.strip().lower()
    for key in EDITING_PRESETS:
        if key.lower() == lowered:
            return key
    return "Viral Instagram"


def build_editing_rules(
    preset_name: str | None = None,
    overrides: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Merge a canonical preset's rules with optional user-configured overrides."""
    canonical = resolve_preset_name(preset_name)
    base = dict(EDITING_PRESETS[canonical])
    base["highlightWeights"] = dict(EDITING_PRESETS[canonical]["highlightWeights"])
    base["subtitleStyle"] = dict(EDITING_PRESETS[canonical]["subtitleStyle"])

    if not overrides:
        return base

    for key, val in overrides.items():
        if val is None:
            continue
        if key == "highlightWeights" and isinstance(val, dict):
            base["highlightWeights"].update(val)
        elif key == "subtitleStyle" and isinstance(val, dict):
            base["subtitleStyle"].update(val)
        else:
            base[key] = val
    return base


def list_presets() -> list[dict[str, Any]]:
    """Return all available presets with their default rules."""
    return [build_editing_rules(key) for key in EDITING_PRESETS]
