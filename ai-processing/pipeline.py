"""Main AI Reel analysis & rendering orchestrator for Viral Reel Studio."""
import argparse
import json
from pathlib import Path
from typing import Any, List, Optional

from ai_intelligence import generate_titles_and_hook, select_smart_background_music
from editing_presets import build_editing_rules, resolve_preset_name
from transcribe_whisper import transcribe_audio, write_ass_subtitles
from video_analyzer import (
    SceneSegment,
    analyze_style_reference,
    analyze_videos_detailed,
    probe_video,
)
from video_ffmpeg import render_vertical_reel
from voice_xtts import generate_voiceover


def _emit_event(json_mode: bool, event_type: str, data: dict[str, Any]) -> None:
    if json_mode:
        print(json.dumps({"event": event_type, **data}), flush=True)


def _segment_to_dict(seg: SceneSegment, idx: int) -> dict[str, Any]:
    return {
        "id": f"seg_{idx + 1}",
        "sourcePath": seg.source_path,
        "source": Path(seg.source_path).name,
        "start": seg.start,
        "end": seg.end,
        "duration": round(seg.duration, 2),
        "score": seg.score,
        "reason": seg.reason,
        "reasons": seg.reasons,
        "audioEnergyDb": seg.audio_energy_db,
        "motionScore": seg.motion_score,
        "speechDensity": seg.speech_density,
        "nlpSalience": seg.nlp_salience,
        "isHookCandidate": seg.is_hook_candidate,
        "motionEffect": seg.recommended_motion,
        "transition": seg.recommended_transition,
        "transcriptExcerpt": seg.transcript_excerpt,
    }


def analyze_project(
    raw_videos: List[str],
    style_reference: Optional[str] = None,
    music_candidates: Optional[List[str]] = None,
    voiceover: Optional[str] = None,
    script_text: str = "",
    editing_style: str = "Viral Instagram",
    platform: str = "Instagram Reels",
    aspect_ratio: Optional[str] = None,
    max_duration: float = 45.0,
    rules_overrides: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    """
    Run AI analysis (scene detection, silence detection, transcription, highlight scoring,
    smart music matching, AI title generation, and 3-second hook generation) without rendering.
    """
    if not raw_videos:
        raise ValueError("At least one raw video path is required.")

    canonical_preset = resolve_preset_name(editing_style)
    rules = build_editing_rules(canonical_preset, rules_overrides)
    if aspect_ratio:
        rules["aspectRatio"] = aspect_ratio

    style_analysis = None
    if style_reference and Path(style_reference).exists():
        style_analysis = analyze_style_reference(style_reference)
        if not (rules_overrides and "maxClipDuration" in rules_overrides):
            rules["maxClipDuration"] = float(style_analysis["targetClipDuration"])

    # Transcribe primary audio source(s) for speech-based cutting & NLP scoring
    transcript_by_source: dict[str, List[dict[str, Any]]] = {}
    primary_transcript_segments: List[dict[str, Any]] = []
    transcript_engine = "none"

    if voiceover and Path(voiceover).exists():
        tr = transcribe_audio(audio_path=voiceover, fallback_script=script_text)
        primary_transcript_segments = tr.get("segments", [])
        transcript_engine = tr.get("engine", "whisper")
        for vp in raw_videos:
            transcript_by_source[vp] = primary_transcript_segments
    else:
        for idx, vp in enumerate(raw_videos):
            info = probe_video(vp)
            if info.has_audio or script_text.strip():
                tr = transcribe_audio(
                    audio_path=vp,
                    fallback_script=script_text if idx == 0 else "",
                )
                segs = tr.get("segments", [])
                transcript_by_source[vp] = segs
                if idx == 0:
                    primary_transcript_segments = segs
                    transcript_engine = tr.get("engine", "whisper")

    analysis = analyze_videos_detailed(
        video_paths=raw_videos,
        editing_rules=rules,
        transcript_by_source=transcript_by_source,
        max_total_duration=max_duration,
    )

    music_selection = select_smart_background_music(
        candidate_paths=music_candidates or [],
        editing_rules=rules,
    )

    titles_and_hook = generate_titles_and_hook(
        transcript_segments=primary_transcript_segments,
        preset_name=canonical_preset,
        platform=platform,
        fallback_script=script_text,
    )

    selected_segments: List[SceneSegment] = analysis["selectedSegments"]
    all_candidates: List[SceneSegment] = analysis["allCandidates"]
    selected_keys = {(s.source_path, s.start, s.end) for s in selected_segments}

    candidate_dicts = []
    for idx, seg in enumerate(all_candidates):
        d = _segment_to_dict(seg, idx)
        d["selected"] = (seg.source_path, seg.start, seg.end) in selected_keys
        candidate_dicts.append(d)

    selected_dicts = [_segment_to_dict(seg, idx) for idx, seg in enumerate(selected_segments)]

    return {
        "preset": canonical_preset,
        "editingRules": rules,
        "styleAnalysis": style_analysis,
        "transcriptEngine": transcript_engine,
        "transcriptSegments": primary_transcript_segments,
        "silenceRemovedSeconds": analysis["silenceRemovedSeconds"],
        "detectedSceneCuts": analysis["detectedSceneCuts"],
        "videoReports": analysis["videoReports"],
        "candidates": candidate_dicts,
        "selectedScenes": selected_dicts,
        "musicSelection": music_selection,
        "aiTitles": titles_and_hook["titles"],
        "hook": titles_and_hook["hook"],
        "hashtags": titles_and_hook["hashtags"],
        "keyphrases": titles_and_hook["keyphrases"],
        "titleEngine": titles_and_hook["engine"],
    }


def run_pipeline(
    raw_videos: List[str],
    output_path: str,
    style_reference: Optional[str] = None,
    background_music: Optional[str] = None,
    music_candidates: Optional[List[str]] = None,
    voiceover: Optional[str] = None,
    script_text: str = "",
    voice_id: str = "xtts_aria_energetic",
    enable_subtitles: bool = False,
    subtitle_segments: Optional[List[dict[str, Any]]] = None,
    sub_font: str = "Arial",
    sub_size: int = 58,
    sub_color: str = "#FFFFFF",
    sub_highlight: str = "#FACC15",
    sub_animated: bool = True,
    transition: str = "fade",
    aspect_ratio: str = "9:16",
    editing_style: str = "Viral Instagram",
    platform: str = "Instagram Reels",
    max_duration: float = 45.0,
    config_overrides: Optional[dict[str, Any]] = None,
    json_progress: bool = False,
) -> dict[str, Any]:
    """Execute the complete AI Reel analysis, customization, and FFmpeg rendering workflow."""
    if not raw_videos:
        raise ValueError("At least one raw video path is required.")

    cfg = config_overrides or {}
    canonical_preset = resolve_preset_name(editing_style)
    rules = build_editing_rules(canonical_preset, cfg.get("editingRules"))
    effective_aspect = aspect_ratio or rules.get("aspectRatio", "9:16")

    # Step 4: Analyze scenes, silence, and style reference
    _emit_event(json_progress, "stage", {"stage": "analyzing_scenes", "step": 4, "progress": 18})
    style_analysis = None
    if style_reference and Path(style_reference).exists():
        style_analysis = analyze_style_reference(style_reference)
        if not (cfg.get("editingRules") and "maxClipDuration" in cfg["editingRules"]):
            rules["maxClipDuration"] = float(style_analysis["targetClipDuration"])

    # Step 5: Voiceover generation (if script) & transcription
    _emit_event(json_progress, "stage", {"stage": "transcribing_audio", "step": 5, "progress": 32})
    active_voiceover = voiceover
    if script_text.strip() and not (active_voiceover and Path(active_voiceover).exists()):
        generated_vo = str(Path(output_path).with_suffix(".vo.wav"))
        generate_voiceover(
            text=script_text,
            output_path=generated_vo,
            voice_id=voice_id,
            speaker_wav=voiceover if voiceover and Path(voiceover).exists() else None,
        )
        active_voiceover = generated_vo

    transcript_segments: List[dict[str, Any]] = subtitle_segments or []
    transcript_by_source: dict[str, List[dict[str, Any]]] = {}
    if not transcript_segments and (enable_subtitles or active_voiceover or rules.get("speechBasedCutting")):
        audio_source = (
            active_voiceover
            if active_voiceover and Path(active_voiceover).exists()
            else raw_videos[0]
        )
        transcript = transcribe_audio(
            audio_path=audio_source,
            fallback_script=script_text,
        )
        transcript_segments = transcript.get("segments", [])
    for vp in raw_videos:
        transcript_by_source[vp] = transcript_segments

    # Step 6 & 7: Highlight selection & editing plan (or use user's customized scenes)
    _emit_event(
        json_progress,
        "stage",
        {"stage": "generating_editing_plan", "step": 6, "progress": 48},
    )

    custom_scenes_cfg = cfg.get("customScenes")
    silence_removed_sec = 0.0
    detected_cuts = 0

    if isinstance(custom_scenes_cfg, list) and len(custom_scenes_cfg) > 0:
        selected_segments = [
            SceneSegment(
                source_path=str(sc.get("sourcePath") or raw_videos[0]),
                start=float(sc["start"]),
                end=float(sc["end"]),
                score=float(sc.get("score", 85.0)),
                reason=str(sc.get("reason", "User customized scene")),
                recommended_motion=str(sc.get("motionEffect", rules.get("motionEffect", "ken_burns_in"))),
                recommended_transition=str(sc.get("transition", rules.get("defaultTransition", transition))),
                transcript_excerpt=str(sc.get("transcriptExcerpt", "")),
            )
            for sc in custom_scenes_cfg
            if float(sc.get("end", 0)) > float(sc.get("start", 0))
        ]
    else:
        analysis = analyze_videos_detailed(
            video_paths=raw_videos,
            editing_rules=rules,
            transcript_by_source=transcript_by_source,
            max_total_duration=max_duration,
        )
        selected_segments = analysis["selectedSegments"]
        silence_removed_sec = analysis["silenceRemovedSeconds"]
        detected_cuts = analysis["detectedSceneCuts"]

    # Smart music selection if no explicit track was forced
    music_info = None
    active_music = background_music
    if not active_music and music_candidates:
        music_info = select_smart_background_music(music_candidates, rules)
        active_music = music_info.get("selectedPath")
    elif active_music:
        music_info = select_smart_background_music([active_music], rules)

    # AI Titles & 3-second Hook
    ai_meta = generate_titles_and_hook(
        transcript_segments=transcript_segments,
        preset_name=canonical_preset,
        platform=platform,
        fallback_script=script_text,
    )
    hook_cfg = cfg.get("hookConfig") or {}
    hook_enabled = bool(hook_cfg.get("enabled", rules.get("hookEnabled", True)))
    hook_headline = str(hook_cfg.get("headline") or ai_meta["hook"]["headline"]) if hook_enabled else ""
    hook_duration = float(hook_cfg.get("durationSec", rules.get("hookDurationSec", 3.0)))

    # Ensure first clip uses hook motion when hook is enabled
    if hook_enabled and selected_segments:
        selected_segments[0].recommended_motion = str(
            hook_cfg.get("motionEffect") or rules.get("hookMotion", "punch_in")
        )

    editing_plan = {
        "editingStyle": canonical_preset,
        "aspectRatio": effective_aspect,
        "transition": transition or rules.get("defaultTransition", "fade"),
        "targetDuration": max_duration,
        "styleReferenceUsed": Path(style_reference).name if style_reference else None,
        "styleAnalysis": style_analysis,
        "hasVoiceover": bool(active_voiceover),
        "hasBackgroundMusic": bool(active_music),
        "musicSelection": music_info,
        "silenceRemovedSeconds": silence_removed_sec,
        "detectedSceneCuts": detected_cuts,
        "clipCount": len(selected_segments),
        "hook": {"enabled": hook_enabled, "headline": hook_headline, "durationSec": hook_duration},
        "aiTitles": ai_meta["titles"],
        "hashtags": ai_meta["hashtags"],
        "editingRules": rules,
    }

    # Step 8 & 9: Animated subtitles + 3-second hook overlay
    _emit_event(json_progress, "stage", {"stage": "generating_subtitles", "step": 9, "progress": 62})
    ass_path: Optional[str] = None
    sub_style_rules = rules.get("subtitleStyle", {})
    eff_font = sub_font or str(sub_style_rules.get("font", "Arial"))
    eff_size = sub_size or int(sub_style_rules.get("size", 58))
    eff_color = sub_color or str(sub_style_rules.get("color", "#FFFFFF"))
    eff_highlight = sub_highlight or str(sub_style_rules.get("highlightColor", "#FACC15"))
    eff_anim_style = str(
        (cfg.get("subtitleStyle") or {}).get("animationStyle")
        or rules.get("subtitleAnimation", "pop_karaoke")
    )
    eff_position = str(
        (cfg.get("subtitleStyle") or {}).get("position")
        or sub_style_rules.get("position", "bottom")
    )

    if (enable_subtitles or subtitle_segments or hook_headline) and (transcript_segments or hook_headline):
        ass_file = Path(output_path).with_suffix(".ass")
        write_ass_subtitles(
            segments=transcript_segments if enable_subtitles or subtitle_segments else [],
            output_ass_path=str(ass_file),
            font_name=eff_font,
            font_size=eff_size,
            primary_color=eff_color,
            highlight_color=eff_highlight,
            animated=sub_animated,
            animation_style=eff_anim_style,
            position=eff_position,
            hook_headline=hook_headline,
            hook_duration_sec=hook_duration,
        )
        ass_path = str(ass_file)

    # Step 10 & 11: Generate Storyboard
    storyboard = []
    timeline_cursor = 0.0
    per_segment_motions: List[str] = []
    per_cut_transitions: List[str] = []

    for idx, seg in enumerate(selected_segments):
        dur = round(seg.duration, 2)
        per_segment_motions.append(seg.recommended_motion)
        cut_tr = seg.recommended_transition if rules.get("transitionMode") == "auto" else (transition or rules.get("defaultTransition", "fade"))
        if idx < len(selected_segments) - 1:
            per_cut_transitions.append(cut_tr)

        caption = (
            transcript_segments[idx]["text"]
            if idx < len(transcript_segments)
            else seg.transcript_excerpt
        )
        storyboard.append(
            {
                "sceneNumber": idx + 1,
                "source": Path(seg.source_path).name,
                "sourceStart": seg.start,
                "sourceEnd": seg.end,
                "timelineStart": round(timeline_cursor, 2),
                "timelineEnd": round(timeline_cursor + dur, 2),
                "duration": dur,
                "score": seg.score,
                "motionEffect": seg.recommended_motion,
                "transition": cut_tr if idx < len(selected_segments) - 1 else "none",
                "reason": seg.reason,
                "caption": caption,
            }
        )
        timeline_cursor += dur

    _emit_event(
        json_progress,
        "stage",
        {
            "stage": "storyboard_ready",
            "step": 11,
            "progress": 76,
            "editingPlan": editing_plan,
            "storyboard": storyboard,
        },
    )

    # Step 12: Render final Reel using FFmpeg
    _emit_event(json_progress, "stage", {"stage": "rendering_ffmpeg", "step": 12, "progress": 88})
    final_mp4 = render_vertical_reel(
        segments=selected_segments,
        output_path=output_path,
        background_music_path=active_music,
        voiceover_path=active_voiceover,
        ass_subtitles_path=ass_path,
        transition=transition or str(rules.get("defaultTransition", "fade")),
        transition_duration=float(rules.get("transitionDuration", 0.35)),
        aspect_ratio=effective_aspect,
        editing_style=canonical_preset,
        editing_rules=rules,
        per_segment_motions=per_segment_motions,
        per_cut_transitions=per_cut_transitions,
    )

    exported_info = probe_video(str(final_mp4))
    summary = {
        "outputPath": str(final_mp4),
        "fileName": final_mp4.name,
        "sizeBytes": final_mp4.stat().st_size,
        "durationSeconds": round(exported_info.duration, 2),
        "resolution": f"{exported_info.width}x{exported_info.height}",
        "aspectRatio": effective_aspect,
        "editingStyle": canonical_preset,
        "subtitlesApplied": bool(ass_path),
        "editingPlan": editing_plan,
        "storyboard": storyboard,
        "segmentsUsed": [_segment_to_dict(seg, i) for i, seg in enumerate(selected_segments)],
    }

    _emit_event(json_progress, "completed", {"step": 12, "progress": 100, "result": summary})
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Viral Reel Studio AI Workflow")
    parser.add_argument("--raw", nargs="+", required=True, help="One or more raw video paths")
    parser.add_argument("--output", default="", help="Output MP4 file path (required unless --analyze-only)")
    parser.add_argument("--analyze-only", action="store_true", help="Run AI analysis & return preview JSON")
    parser.add_argument("--style-ref", default="", help="Optional style reference video path")
    parser.add_argument("--music", default="", help="Optional explicit background music path")
    parser.add_argument("--music-candidates", nargs="*", default=[], help="Candidate music tracks for smart matching")
    parser.add_argument("--voiceover", default="", help="Optional voiceover MP3/WAV path")
    parser.add_argument("--script", default="", help="Optional script text for XTTS")
    parser.add_argument("--voice-id", default="xtts_aria_energetic", help="XTTS voice ID")
    parser.add_argument("--enable-subtitles", action="store_true", help="Burn Whisper subtitles")
    parser.add_argument("--subtitles-json", default="", help="Optional JSON file with subtitle segments")
    parser.add_argument("--config-json", default="", help="Optional JSON file with editingRules, customScenes, hookConfig")
    parser.add_argument("--sub-font", default="", help="Subtitle font")
    parser.add_argument("--sub-size", type=int, default=0, help="Subtitle font size")
    parser.add_argument("--sub-color", default="", help="Subtitle primary color")
    parser.add_argument("--sub-highlight", default="", help="Subtitle highlight color")
    parser.add_argument("--sub-animated", action="store_true", help="Enable animated captions")
    parser.add_argument("--transition", default="", help="Transition type")
    parser.add_argument("--aspect-ratio", default="9:16", help="Target aspect ratio")
    parser.add_argument("--editing-style", default="Viral Instagram", help="Editing preset")
    parser.add_argument("--platform", default="Instagram Reels", help="Target platform")
    parser.add_argument("--max-duration", type=float, default=45.0, help="Max reel duration in seconds")
    parser.add_argument("--json-progress", action="store_true", help="Emit JSON progress events")
    args = parser.parse_args()

    loaded_segments: Optional[List[dict[str, Any]]] = None
    if args.subtitles_json and Path(args.subtitles_json).exists():
        loaded_segments = json.loads(Path(args.subtitles_json).read_text(encoding="utf-8"))

    loaded_config: Optional[dict[str, Any]] = None
    if args.config_json and Path(args.config_json).exists():
        loaded_config = json.loads(Path(args.config_json).read_text(encoding="utf-8"))

    if args.analyze_only:
        analysis_result = analyze_project(
            raw_videos=args.raw,
            style_reference=args.style_ref or None,
            music_candidates=args.music_candidates or ([args.music] if args.music else []),
            voiceover=args.voiceover or None,
            script_text=args.script,
            editing_style=args.editing_style,
            platform=args.platform,
            aspect_ratio=args.aspect_ratio,
            max_duration=args.max_duration,
            rules_overrides=(loaded_config or {}).get("editingRules"),
        )
        print(json.dumps(analysis_result))
    else:
        if not args.output:
            raise SystemExit("--output is required when not running --analyze-only")
        result = run_pipeline(
            raw_videos=args.raw,
            output_path=args.output,
            style_reference=args.style_ref or None,
            background_music=args.music or None,
            music_candidates=args.music_candidates or None,
            voiceover=args.voiceover or None,
            script_text=args.script,
            voice_id=args.voice_id,
            enable_subtitles=args.enable_subtitles,
            subtitle_segments=loaded_segments,
            sub_font=args.sub_font,
            sub_size=args.sub_size,
            sub_color=args.sub_color,
            sub_highlight=args.sub_highlight,
            sub_animated=args.sub_animated,
            transition=args.transition,
            aspect_ratio=args.aspect_ratio,
            editing_style=args.editing_style,
            platform=args.platform,
            max_duration=args.max_duration,
            config_overrides=loaded_config,
            json_progress=args.json_progress,
        )
        if not args.json_progress:
            print(json.dumps(result, indent=2))
