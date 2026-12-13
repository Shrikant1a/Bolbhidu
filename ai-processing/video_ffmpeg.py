"""FFmpeg video cutting, motion/zoom FX, per-cut transitions, audio ducking, and MP4 export."""
from pathlib import Path
import shutil
import tempfile
from typing import Any, List, Optional

from ffmpeg_utils import run_ffmpeg
from video_analyzer import SceneSegment, probe_video

SUPPORTED_TRANSITIONS = {
    "cut",
    "fade",
    "dissolve",
    "slideleft",
    "slideright",
    "slideup",
    "wipeleft",
    "wiperight",
    "smoothleft",
    "smoothright",
    "circleopen",
    "zoomin",
    "pixelize",
}

ASPECT_RATIO_DIMENSIONS: dict[str, tuple[int, int]] = {
    "9:16": (1080, 1920),
    "1:1": (1080, 1080),
    "16:9": (1920, 1080),
    "4:5": (1080, 1350),
}


def get_dimensions_for_aspect_ratio(aspect_ratio: str) -> tuple[int, int]:
    """Return (width, height) for a supported aspect ratio."""
    return ASPECT_RATIO_DIMENSIONS.get(aspect_ratio, (1080, 1920))


def _build_motion_filter(
    motion_effect: str, duration: float, width: int, height: int, fps: int = 30
) -> str:
    """
    Build a smooth FFmpeg motion filter (Ken Burns zoompan with d=1, punch-in, or pan).
    """
    dur = max(0.5, duration)
    total_frames = max(15, int(round(dur * fps)))

    if motion_effect == "none":
        return (
            f"scale={width}:{height}:force_original_aspect_ratio=increase,"
            f"crop={width}:{height}"
        )

    if motion_effect == "pan_left":
        pre_w = int(round(width * 1.24))
        pre_w += pre_w % 2
        return (
            f"scale={pre_w}:{height}:force_original_aspect_ratio=increase,"
            f"crop=w={width}:h={height}"
            f":x='(iw-{width})*(1-min(1,t/{dur:.3f}))':y='(ih-{height})/2'"
        )

    if motion_effect == "pan_right":
        pre_w = int(round(width * 1.24))
        pre_w += pre_w % 2
        return (
            f"scale={pre_w}:{height}:force_original_aspect_ratio=increase,"
            f"crop=w={width}:h={height}"
            f":x='(iw-{width})*min(1,t/{dur:.3f})':y='(ih-{height})/2'"
        )

    # Zoom effects using per-frame scale(eval=frame) + static crop (avoids zoompan OOM/bottleneck)
    if motion_effect == "punch_in":
        z_expr = "if(lt(t,0.45),1+0.15*(t/0.45),1.15)"
    elif motion_effect == "ken_burns_out":
        z_expr = f"max(1.0,1.16-0.16*min(1,t/{dur:.3f}))"
    else:
        # ken_burns_in
        z_expr = f"min(1.16,1.0+0.16*min(1,t/{dur:.3f}))"

    return (
        f"scale={width}:{height}:force_original_aspect_ratio=increase,"
        f"crop={width}:{height},"
        f"scale=w='trunc(iw*({z_expr})/2)*2':h='trunc(ih*({z_expr})/2)*2':eval=frame:flags=bilinear,"
        f"crop={width}:{height}:'(iw-{width})/2':'(ih-{height})/2'"
    )


def cut_and_format_vertical_clip(
    segment: SceneSegment,
    output_path: str,
    width: int = 1080,
    height: int = 1920,
    fps: int = 30,
    editing_style: str = "Viral Instagram",
    motion_effect: Optional[str] = None,
    color_grade: Optional[str] = None,
) -> tuple[Path, bool]:
    """
    Cut a single segment, apply motion/zoom FX, color grading, and convert to target aspect ratio.
    Returns (output_path, has_audio).
    """
    info = probe_video(segment.source_path)
    dest = Path(output_path)
    dest.parent.mkdir(parents=True, exist_ok=True)

    active_motion = motion_effect or segment.recommended_motion or "ken_burns_in"
    motion_vf = _build_motion_filter(active_motion, segment.duration, width, height, fps=fps)

    grade = (color_grade or "").strip()
    if not grade:
        style_lower = editing_style.lower()
        if "cinematic" in style_lower:
            grade = "eq=contrast=1.08:saturation=1.14"
        elif "motivational" in style_lower or "fast hook" in style_lower:
            grade = "eq=contrast=1.10:saturation=1.10"
        elif "viral" in style_lower:
            grade = "eq=contrast=1.06:saturation=1.16"

    grade_part = f",{grade}" if grade else ""
    vf = f"{motion_vf},setsar=1,fps={fps}{grade_part},format=yuv420p"

    args = [
        "-y",
        "-ss",
        str(segment.start),
        "-to",
        str(segment.end),
        "-i",
        segment.source_path,
        "-vf",
        vf,
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "22",
    ]

    if info.has_audio:
        args.extend(["-c:a", "aac", "-ar", "44100", "-ac", "2", "-b:a", "128k"])
    else:
        args.append("-an")

    args.append(str(dest))
    run_ffmpeg(args)
    return dest, info.has_audio


def merge_clips_with_transitions(
    clip_paths: List[Path],
    clip_has_audio: List[bool],
    output_path: str,
    transition: str = "fade",
    per_cut_transitions: Optional[List[str]] = None,
    transition_duration: float = 0.35,
) -> tuple[Path, bool]:
    """
    Merge 1 or more clips into a single video with per-cut FFmpeg xfade or hard jump-cut transitions.
    Returns (merged_path, has_audio).
    """
    dest = Path(output_path)
    dest.parent.mkdir(parents=True, exist_ok=True)

    if len(clip_paths) == 1:
        run_ffmpeg(["-y", "-i", str(clip_paths[0]), "-c", "copy", str(dest)])
        return dest, clip_has_audio[0]

    all_have_audio = all(clip_has_audio)
    durations = [probe_video(str(p)).duration for p in clip_paths]
    inputs: List[str] = ["-y"]
    for p in clip_paths:
        inputs.extend(["-i", str(p)])

    filter_parts: List[str] = []
    current_v = "[0:v]"
    offset = max(0.1, durations[0])

    # Track effective cut durations so audio stays in sync
    cut_durations: List[float] = []
    for idx in range(1, len(clip_paths)):
        raw_tr = (
            per_cut_transitions[idx - 1]
            if per_cut_transitions and idx - 1 < len(per_cut_transitions)
            else transition
        )
        safe_tr = raw_tr if raw_tr in SUPPORTED_TRANSITIONS else "fade"
        if safe_tr == "cut" or transition_duration <= 0.05:
            eff_dur = 0.02
            xfade_name = "fade"
        else:
            eff_dur = min(transition_duration, max(0.08, durations[idx] * 0.35, durations[idx - 1] * 0.35))
            xfade_name = safe_tr

        cut_durations.append(eff_dur)
        offset = max(0.05, offset - eff_dur)
        next_v = f"[{idx}:v]"
        out_v = "[vout]" if idx == len(clip_paths) - 1 else f"[v{idx}]"
        filter_parts.append(
            f"{current_v}{next_v}xfade=transition={xfade_name}:duration={eff_dur:.3f}:offset={offset:.3f}{out_v}"
        )
        current_v = out_v
        offset += durations[idx]

    map_args = ["-map", "[vout]"]

    if all_have_audio:
        current_a = "[0:a]"
        for idx in range(1, len(clip_paths)):
            next_a = f"[{idx}:a]"
            out_a = "[aout]" if idx == len(clip_paths) - 1 else f"[a{idx}]"
            eff_dur = cut_durations[idx - 1]
            filter_parts.append(f"{current_a}{next_a}acrossfade=d={eff_dur:.3f}{out_a}")
            current_a = out_a
        map_args.extend(["-map", "[aout]"])

    filter_complex = ";".join(filter_parts)
    args = [
        *inputs,
        "-filter_complex",
        filter_complex,
        *map_args,
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "22",
        "-pix_fmt",
        "yuv420p",
    ]
    if all_have_audio:
        args.extend(["-c:a", "aac", "-b:a", "192k"])
    else:
        args.append("-an")
    args.append(str(dest))

    run_ffmpeg(args)
    return dest, all_have_audio


def mix_audio_and_export_mp4(
    merged_video_path: Path,
    video_has_audio: bool,
    output_mp4_path: str,
    background_music_path: Optional[str] = None,
    voiceover_path: Optional[str] = None,
    ass_subtitles_path: Optional[str] = None,
    music_volume: float = 0.22,
    voiceover_volume: float = 1.0,
    ducking_strength: float = 0.75,
) -> Path:
    """
    Synchronize voiceover, smart-ducked background music, and animated ASS subtitles
    with the edited video and export the final MP4 with faststart enabled.
    """
    dest = Path(output_mp4_path).resolve()
    dest.parent.mkdir(parents=True, exist_ok=True)

    has_music = bool(background_music_path and Path(background_music_path).exists())
    has_vo = bool(voiceover_path and Path(voiceover_path).exists())
    has_subs = bool(ass_subtitles_path and Path(ass_subtitles_path).exists())

    if not has_music and not has_vo and not has_subs:
        run_ffmpeg(
            [
                "-y",
                "-i",
                str(merged_video_path),
                "-c",
                "copy",
                "-movflags",
                "+faststart",
                str(dest),
            ]
        )
        return dest

    video_info = probe_video(str(merged_video_path))
    target_duration = max(0.5, video_info.duration)

    with tempfile.TemporaryDirectory(prefix="vrs_subs_") as sub_tmp:
        sub_cwd: Optional[str] = None
        vf_args: List[str] = []
        if has_subs and ass_subtitles_path:
            local_ass = Path(sub_tmp) / "captions.ass"
            shutil.copy2(ass_subtitles_path, local_ass)
            sub_cwd = sub_tmp
            vf_args = ["-vf", "ass=captions.ass"]

        inputs: List[str] = ["-y", "-i", str(merged_video_path.resolve())]
        audio_labels: List[str] = []
        filter_parts: List[str] = []
        speech_ref_label: Optional[str] = None

        if has_music or has_vo:
            if video_has_audio:
                orig_vol = 0.22 if has_vo else 0.90
                filter_parts.append(f"[0:a]volume={orig_vol}[aorig]")
                audio_labels.append("[aorig]")
                if not has_vo:
                    speech_ref_label = "[aorig]"

            next_input_idx = 1
            if has_vo and voiceover_path:
                inputs.extend(["-i", str(Path(voiceover_path).resolve())])
                filter_parts.append(
                    f"[{next_input_idx}:a]atrim=0:{target_duration:.3f},asetpts=PTS-STARTPTS,volume={voiceover_volume}[avo]"
                )
                audio_labels.append("[avo]")
                speech_ref_label = "[avo]"
                next_input_idx += 1

            if has_music and background_music_path:
                inputs.extend(["-stream_loop", "-1", "-i", str(Path(background_music_path).resolve())])
                effective_music_vol = music_volume if (has_vo or video_has_audio) else 0.72
                filter_parts.append(
                    f"[{next_input_idx}:a]atrim=0:{target_duration:.3f},asetpts=PTS-STARTPTS,volume={effective_music_vol}[amusic_raw]"
                )
                if speech_ref_label and ducking_strength > 0.1:
                    # Split speech reference for sidechaincompress ducking
                    filter_parts.append(f"{speech_ref_label}asplit=2[aspeech_mix][aspeech_sc]")
                    audio_labels = [
                        "[aspeech_mix]" if lbl == speech_ref_label else lbl
                        for lbl in audio_labels
                    ]
                    ratio = round(2.0 + ducking_strength * 6.0, 1)
                    filter_parts.append(
                        f"[amusic_raw][aspeech_sc]sidechaincompress=threshold=0.02:ratio={ratio}:attack=40:release=350[amusic]"
                    )
                    audio_labels.append("[amusic]")
                else:
                    audio_labels.append("[amusic_raw]")

        args: List[str] = [*inputs]
        if filter_parts:
            if len(audio_labels) == 1:
                final_audio_label = audio_labels[0]
            else:
                inputs_str = "".join(audio_labels)
                filter_parts.append(
                    f"{inputs_str}amix=inputs={len(audio_labels)}:duration=first:dropout_transition=2[amixed]"
                )
                final_audio_label = "[amixed]"
            args.extend(["-filter_complex", ";".join(filter_parts), "-map", "0:v", "-map", final_audio_label])
        else:
            args.extend(["-map", "0:v"])
            if video_has_audio:
                args.extend(["-map", "0:a"])

        if vf_args:
            args.extend([*vf_args, "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p"])
        else:
            args.extend(["-c:v", "copy"])

        if filter_parts or video_has_audio:
            args.extend(["-c:a", "aac", "-b:a", "192k"])
        args.extend(["-shortest", "-movflags", "+faststart", str(dest)])

        run_ffmpeg(args, cwd=sub_cwd)
        return dest


def render_vertical_reel(
    segments: List[SceneSegment],
    output_path: str,
    background_music_path: Optional[str] = None,
    voiceover_path: Optional[str] = None,
    ass_subtitles_path: Optional[str] = None,
    transition: str = "fade",
    transition_duration: float = 0.35,
    aspect_ratio: str = "9:16",
    editing_style: str = "Viral Instagram",
    editing_rules: Optional[dict[str, Any]] = None,
    per_segment_motions: Optional[List[str]] = None,
    per_cut_transitions: Optional[List[str]] = None,
) -> Path:
    """Cut segments with motion/color FX, merge with per-cut transitions, burn subtitles, duck & mix audio, and export MP4."""
    width, height = get_dimensions_for_aspect_ratio(aspect_ratio)
    rules = editing_rules or {}
    color_grade = rules.get("colorGrade")
    music_vol = float(rules.get("musicVolume", 0.22))
    ducking = float(rules.get("duckingStrength", 0.75))

    with tempfile.TemporaryDirectory(prefix="vrs_render_") as tmp_dir:
        tmp_root = Path(tmp_dir)
        cut_clips: List[Path] = []
        cut_audio_flags: List[bool] = []

        for idx, seg in enumerate(segments):
            clip_out = tmp_root / f"clip_{idx:03d}.mp4"
            seg_motion = (
                per_segment_motions[idx]
                if per_segment_motions and idx < len(per_segment_motions)
                else seg.recommended_motion
            )
            clip_path, has_audio = cut_and_format_vertical_clip(
                seg,
                str(clip_out),
                width=width,
                height=height,
                editing_style=editing_style,
                motion_effect=seg_motion,
                color_grade=color_grade,
            )
            cut_clips.append(clip_path)
            cut_audio_flags.append(has_audio)

        merged_path = tmp_root / "merged_out.mp4"
        merged_video, merged_has_audio = merge_clips_with_transitions(
            clip_paths=cut_clips,
            clip_has_audio=cut_audio_flags,
            output_path=str(merged_path),
            transition=transition,
            per_cut_transitions=per_cut_transitions,
            transition_duration=transition_duration,
        )

        return mix_audio_and_export_mp4(
            merged_video_path=merged_video,
            video_has_audio=merged_has_audio,
            output_mp4_path=output_path,
            background_music_path=background_music_path,
            voiceover_path=voiceover_path,
            ass_subtitles_path=ass_subtitles_path,
            music_volume=music_vol,
            ducking_strength=ducking,
        )
