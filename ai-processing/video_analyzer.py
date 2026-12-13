"""Real AI video analysis: scene detection, silence removal, speech-based cutting, and multi-modal highlight selection."""
from dataclasses import dataclass, field
from pathlib import Path
import re
import tempfile
from typing import Any, List, Optional
import wave

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

from ffmpeg_utils import run_ffmpeg


@dataclass
class VideoInfo:
    path: str
    duration: float
    width: int
    height: int
    fps: float
    has_audio: bool


@dataclass
class SceneSegment:
    source_path: str
    start: float
    end: float
    score: float
    reason: str
    audio_energy_db: float = -40.0
    motion_score: float = 0.0
    speech_density: float = 0.0
    nlp_salience: float = 0.0
    is_hook_candidate: bool = False
    recommended_motion: str = "ken_burns_in"
    recommended_transition: str = "fade"
    transcript_excerpt: str = ""
    reasons: List[str] = field(default_factory=list)

    @property
    def duration(self) -> float:
        return max(0.0, self.end - self.start)


def _parse_duration_seconds(stderr: str) -> float:
    match = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", stderr)
    if not match:
        return 0.0
    hours, minutes, seconds = match.groups()
    return int(hours) * 3600 + int(minutes) * 60 + float(seconds)


def probe_video(video_path: str) -> VideoInfo:
    """Analyze a video file using FFmpeg to extract duration, resolution, fps, and audio presence."""
    source = Path(video_path)
    if not source.exists():
        raise FileNotFoundError(f"Video file not found: {source}")

    result = run_ffmpeg(["-i", str(source)], check=False)
    stderr = result.stderr or ""

    duration = _parse_duration_seconds(stderr)
    res_match = re.search(r"Video:.*?,\s*(\d{2,5})x(\d{2,5})", stderr)
    width = int(res_match.group(1)) if res_match else 1920
    height = int(res_match.group(2)) if res_match else 1080

    fps_match = re.search(r"(\d+(?:\.\d+)?)\s*fps", stderr)
    fps = float(fps_match.group(1)) if fps_match else 30.0
    has_audio = bool(re.search(r"Stream\s+#\d+:\d+.*?Audio:", stderr))

    return VideoInfo(
        path=str(source),
        duration=duration,
        width=width,
        height=height,
        fps=fps,
        has_audio=has_audio,
    )


def extract_pcm_audio(media_path: str, sample_rate: int = 16000) -> tuple[np.ndarray, int]:
    """Decode audio stream to mono float32 numpy array via FFmpeg."""
    with tempfile.TemporaryDirectory(prefix="vrs_pcm_") as tmp_dir:
        wav_path = Path(tmp_dir) / "audio.wav"
        res = run_ffmpeg(
            [
                "-y",
                "-i",
                media_path,
                "-vn",
                "-ac",
                "1",
                "-ar",
                str(sample_rate),
                "-f",
                "wav",
                str(wav_path),
            ],
            check=False,
        )
        if res.returncode != 0 or not wav_path.exists():
            return np.zeros(0, dtype=np.float32), sample_rate

        with wave.open(str(wav_path), "rb") as wf:
            frames = wf.readframes(wf.getnframes())
            samples = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
            return samples, sample_rate


def detect_silence_intervals(
    video_path: str,
    noise_db: float | str = -32,
    min_silence_sec: float = 0.5,
) -> List[tuple[float, float]]:
    """Detect silent/dead-air intervals in a video's audio stream using FFmpeg silencedetect."""
    noise_str = f"{noise_db}dB" if isinstance(noise_db, (int, float)) else str(noise_db)
    if not noise_str.endswith("dB"):
        noise_str = f"{noise_str}dB"

    result = run_ffmpeg(
        [
            "-i",
            video_path,
            "-af",
            f"silencedetect=noise={noise_str}:d={min_silence_sec:.2f}",
            "-f",
            "null",
            "-",
        ],
        check=False,
    )
    stderr = result.stderr or ""
    starts = [float(x) for x in re.findall(r"silence_start:\s*([0-9.]+)", stderr)]
    ends = [float(x) for x in re.findall(r"silence_end:\s*([0-9.]+)", stderr)]

    intervals: List[tuple[float, float]] = []
    for idx, start in enumerate(starts):
        end = ends[idx] if idx < len(ends) else start + min_silence_sec
        if end > start:
            intervals.append((round(start, 3), round(end, 3)))
    return intervals


def detect_scene_changes(
    video_path: str, threshold: float = 0.22
) -> List[dict[str, float]]:
    """Detect visual scene change timestamps and scores using FFmpeg's scene filter."""
    result = run_ffmpeg(
        [
            "-i",
            video_path,
            "-vf",
            f"select='gt(scene,{threshold})',showinfo",
            "-f",
            "null",
            "-",
        ],
        check=False,
    )
    stderr = result.stderr or ""
    pts_times = [float(x) for x in re.findall(r"pts_time:([0-9.]+)", stderr)]
    cuts: List[dict[str, float]] = []
    seen = set()
    for t in sorted(pts_times):
        rt = round(t, 3)
        if rt > 0.2 and rt not in seen:
            seen.add(rt)
            cuts.append({"timestamp": rt, "confidence": 1.0})
    return cuts


def compute_visual_motion_profile(
    video_path: str, sample_fps: float = 2.0, width: int = 96, height: int = 54
) -> List[tuple[float, float]]:
    """
    Compute real frame-to-frame visual motion intensity across the video
    by decoding low-res raw RGB24 frames via FFmpeg and computing L1 frame deltas in NumPy.
    Returns list of (timestamp_sec, normalized_motion_0_to_1).
    """
    with tempfile.TemporaryDirectory(prefix="vrs_motion_") as tmp_dir:
        raw_path = Path(tmp_dir) / "frames.rgb"
        res = run_ffmpeg(
            [
                "-y",
                "-i",
                video_path,
                "-an",
                "-vf",
                f"fps={sample_fps},scale={width}:{height}",
                "-f",
                "rawvideo",
                "-pix_fmt",
                "rgb24",
                str(raw_path),
            ],
            check=False,
        )
        if res.returncode != 0 or not raw_path.exists():
            return []

        frame_bytes = width * height * 3
        data = raw_path.read_bytes()
        num_frames = len(data) // frame_bytes
        if num_frames < 2:
            return []

        frames = np.frombuffer(data[: num_frames * frame_bytes], dtype=np.uint8).reshape(
            (num_frames, height, width, 3)
        ).astype(np.float32)
        diffs = np.mean(np.abs(frames[1:] - frames[:-1]), axis=(1, 2, 3)) / 255.0
        max_diff = float(np.max(diffs)) if len(diffs) > 0 else 1.0
        norm = max(max_diff, 0.08)

        profile: List[tuple[float, float]] = []
        for idx, d in enumerate(diffs):
            ts = round((idx + 1) / sample_fps, 3)
            profile.append((ts, round(float(min(1.0, d / norm)), 4)))
        return profile


def _subtract_silences(
    total_duration: float,
    silences: List[tuple[float, float]],
    min_keep: float = 1.0,
    padding_sec: float = 0.1,
) -> tuple[List[tuple[float, float]], float]:
    """Invert silent intervals into active non-silent intervals with breath padding."""
    if total_duration <= 0:
        return [], 0.0
    if not silences:
        return [(0.0, total_duration)], 0.0

    active: List[tuple[float, float]] = []
    cursor = 0.0
    removed_sec = 0.0

    for s_start, s_end in sorted(silences):
        padded_end = max(cursor, min(total_duration, s_start + padding_sec))
        if padded_end - cursor >= min_keep:
            active.append((round(cursor, 3), round(padded_end, 3)))
        next_cursor = max(cursor, s_end - padding_sec)
        if next_cursor > padded_end:
            removed_sec += next_cursor - padded_end
        cursor = next_cursor

    if total_duration - cursor >= min_keep:
        active.append((round(cursor, 3), round(total_duration, 3)))

    if not active:
        return [(0.0, total_duration)], 0.0
    return active, round(removed_sec, 2)


def _snap_to_speech_boundary(
    timestamp: float,
    transcript_segments: List[dict[str, Any]],
    tolerance: float = 0.4,
    prefer_end: bool = False,
) -> float:
    """Snap a cut timestamp to the nearest speech segment boundary to avoid mid-word cuts."""
    if not transcript_segments:
        return timestamp

    candidates: List[float] = []
    for seg in transcript_segments:
        candidates.append(float(seg["end"] if prefer_end else seg["start"]))
        candidates.append(float(seg["start"] if prefer_end else seg["end"]))

    best = timestamp
    best_dist = tolerance + 1e-6
    for cand in candidates:
        dist = abs(cand - timestamp)
        if dist < best_dist:
            best_dist = dist
            best = cand
    return round(best, 3)


def _audio_metrics_for_interval(
    samples: np.ndarray, sample_rate: int, start: float, end: float
) -> tuple[float, float]:
    """Return (rms_db, peak_dynamic_ratio) for an audio interval."""
    if len(samples) == 0 or end <= start:
        return -45.0, 0.0
    i0 = max(0, int(start * sample_rate))
    i1 = min(len(samples), int(end * sample_rate))
    if i1 <= i0:
        return -45.0, 0.0
    chunk = samples[i0:i1]
    rms = float(np.sqrt(np.mean(chunk ** 2) + 1e-10))
    rms_db = max(-60.0, min(0.0, 20.0 * float(np.log10(rms))))
    peak = float(np.max(np.abs(chunk)))
    crest = min(1.0, (peak - rms) * 1.5)
    return round(rms_db, 2), round(max(0.0, crest), 3)


def _motion_for_interval(
    motion_profile: List[tuple[float, float]], start: float, end: float
) -> float:
    if not motion_profile:
        return 0.35
    vals = [val for ts, val in motion_profile if start <= ts <= end]
    if not vals:
        return 0.35
    return round(float(np.mean(vals)), 3)


def _compute_nlp_salience_scores(texts: List[str]) -> List[float]:
    """Compute real TF-IDF + hook keyword salience scores across segment transcripts."""
    if not texts or all(not t.strip() for t in texts):
        return [0.0 for _ in texts]

    hook_keywords = {
        "secret", "stop", "never", "always", "best", "worst", "mistake",
        "how", "why", "truth", "viral", "ai", "hack", "tip", "steps",
        "watch", "wait", "actually", "insane", "free", "fast", "learn",
    }

    non_empty = [t if t.strip() else "filler" for t in texts]
    try:
        vec = TfidfVectorizer(stop_words="english", max_features=64)
        mat = vec.fit_transform(non_empty)
        tfidf_norms = np.asarray(mat.sum(axis=1)).ravel()
        max_norm = float(np.max(tfidf_norms)) if len(tfidf_norms) > 0 else 1.0
        max_norm = max(max_norm, 1e-6)
    except Exception:
        tfidf_norms = np.ones(len(texts))
        max_norm = 1.0

    scores: List[float] = []
    for idx, text in enumerate(texts):
        cleaned = text.strip().lower()
        if not cleaned:
            scores.append(0.0)
            continue
        words = re.findall(r"[a-z0-9']+", cleaned)
        keyword_hits = sum(1 for w in words if w in hook_keywords)
        has_question = 0.15 if "?" in text else 0.0
        has_number = 0.12 if re.search(r"\b\d+\b", cleaned) else 0.0
        tfidf_part = float(tfidf_norms[idx] / max_norm) * 0.55
        kw_part = min(0.35, keyword_hits * 0.12)
        scores.append(round(min(1.0, tfidf_part + kw_part + has_question + has_number), 3))
    return scores


def analyze_style_reference(style_video_path: str) -> dict[str, float | str]:
    """Analyze a style reference video to extract target clip pacing and visual cadence."""
    info = probe_video(style_video_path)
    cuts = detect_scene_changes(style_video_path, threshold=0.22)
    cut_times = [c["timestamp"] for c in cuts]
    if len(cut_times) >= 2:
        intervals = [cut_times[i + 1] - cut_times[i] for i in range(len(cut_times) - 1)]
        avg_cut = sum(intervals) / len(intervals)
        target_clip_duration = max(1.5, min(6.0, round(avg_cut, 2)))
    elif info.duration > 0:
        target_clip_duration = max(1.5, min(5.0, round(info.duration / 2.0, 2)))
    else:
        target_clip_duration = 4.0

    return {
        "source": Path(style_video_path).name,
        "duration": round(info.duration, 2),
        "detectedCuts": len(cuts),
        "targetClipDuration": target_clip_duration,
    }


def analyze_videos_detailed(
    video_paths: List[str],
    editing_rules: dict[str, Any],
    transcript_by_source: Optional[dict[str, List[dict[str, Any]]]] = None,
    max_total_duration: float = 45.0,
) -> dict[str, Any]:
    """
    Perform full AI scene detection, silence removal, speech-based cutting,
    and multi-modal highlight selection.
    """
    remove_silence = bool(editing_rules.get("removeSilence", True))
    silence_db = float(editing_rules.get("silenceThresholdDb", -32))
    min_silence_sec = float(editing_rules.get("minSilenceSec", 0.5))
    silence_padding = float(editing_rules.get("silencePaddingSec", 0.12))
    speech_cutting = bool(editing_rules.get("speechBasedCutting", True))
    snap_tol = float(editing_rules.get("speechSnapToleranceSec", 0.4))
    min_clip = float(editing_rules.get("minClipDuration", 1.2))
    max_clip = float(editing_rules.get("maxClipDuration", 6.5))
    weights = editing_rules.get("highlightWeights", {})
    w_speech = float(weights.get("speech", 0.35))
    w_energy = float(weights.get("energy", 0.25))
    w_motion = float(weights.get("motion", 0.25))
    w_hook = float(weights.get("hook", 0.15))

    default_motion = str(editing_rules.get("motionEffect", "ken_burns_in"))
    default_transition = str(editing_rules.get("defaultTransition", "fade"))
    transition_mode = str(editing_rules.get("transitionMode", "auto"))

    infos: List[VideoInfo] = []
    all_candidates: List[SceneSegment] = []
    total_silence_removed = 0.0
    total_detected_cuts = 0
    per_video_reports: List[dict[str, Any]] = []

    for path in video_paths:
        info = probe_video(path)
        infos.append(info)
        if info.duration <= 0.2:
            continue

        silences = (
            detect_silence_intervals(path, noise_db=silence_db, min_silence_sec=min_silence_sec)
            if (info.has_audio and remove_silence)
            else []
        )
        scene_cuts = detect_scene_changes(path, threshold=0.22)
        total_detected_cuts += len(scene_cuts)
        cut_times = [c["timestamp"] for c in scene_cuts]

        active_ranges, removed_sec = _subtract_silences(
            info.duration,
            silences,
            min_keep=min_clip,
            padding_sec=silence_padding,
        )
        total_silence_removed += removed_sec

        samples, sr = extract_pcm_audio(path) if info.has_audio else (np.zeros(0, dtype=np.float32), 16000)
        motion_profile = compute_visual_motion_profile(path)
        src_transcript = (transcript_by_source or {}).get(path, [])

        per_video_reports.append(
            {
                "source": Path(path).name,
                "duration": round(info.duration, 2),
                "resolution": f"{info.width}x{info.height}",
                "detectedSceneCuts": len(scene_cuts),
                "silentIntervalsCount": len(silences),
                "silenceRemovedSeconds": removed_sec,
            }
        )

        for a_start, a_end in active_ranges:
            boundaries = [a_start]
            for cut in cut_times:
                if a_start + min_clip <= cut <= a_end - min_clip:
                    boundaries.append(cut)

            # Also split on speech sentence boundaries if a range exceeds max_clip
            if speech_cutting and src_transcript:
                for tseg in src_transcript:
                    t_end = float(tseg["end"])
                    if a_start + min_clip <= t_end <= a_end - min_clip:
                        if all(abs(t_end - b) >= min_clip for b in boundaries):
                            boundaries.append(round(t_end, 3))

            boundaries = sorted(set(boundaries))
            boundaries.append(a_end)

            for i in range(len(boundaries) - 1):
                seg_start = boundaries[i]
                seg_end = boundaries[i + 1]

                # Sub-chunk segments longer than max_clip
                cursor = seg_start
                while cursor < seg_end - 0.1:
                    chunk_end = min(seg_end, cursor + max_clip)
                    if speech_cutting and src_transcript:
                        snapped_start = _snap_to_speech_boundary(
                            cursor, src_transcript, tolerance=snap_tol, prefer_end=False
                        )
                        snapped_end = _snap_to_speech_boundary(
                            chunk_end, src_transcript, tolerance=snap_tol, prefer_end=True
                        )
                        if snapped_end - snapped_start >= min_clip:
                            cursor, chunk_end = snapped_start, min(info.duration, snapped_end)

                    seg_len = chunk_end - cursor
                    if seg_len < min_clip:
                        break

                    rms_db, crest = _audio_metrics_for_interval(samples, sr, cursor, chunk_end)
                    motion_val = _motion_for_interval(motion_profile, cursor, chunk_end)

                    overlapping_texts = [
                        str(ts.get("text", "")).strip()
                        for ts in src_transcript
                        if float(ts["end"]) > cursor and float(ts["start"]) < chunk_end
                    ]
                    excerpt = " ".join(overlapping_texts).strip()
                    word_count = len(excerpt.split()) if excerpt else 0
                    speech_density = min(1.0, (word_count / max(1.0, seg_len)) / 2.8)

                    has_scene_hook = any(abs(ct - cursor) < 0.5 for ct in cut_times)

                    all_candidates.append(
                        SceneSegment(
                            source_path=path,
                            start=round(cursor, 3),
                            end=round(chunk_end, 3),
                            score=0.0,
                            reason="",
                            audio_energy_db=rms_db,
                            motion_score=motion_val,
                            speech_density=round(speech_density, 3),
                            is_hook_candidate=has_scene_hook or rms_db > -22.0 or motion_val > 0.55,
                            transcript_excerpt=excerpt,
                        )
                    )
                    cursor = chunk_end

    if not all_candidates:
        for info in infos:
            if info.duration > 0:
                all_candidates.append(
                    SceneSegment(
                        source_path=info.path,
                        start=0.0,
                        end=round(min(info.duration, max_total_duration), 3),
                        score=75.0,
                        reason="Full clip fallback",
                        reasons=["Full clip fallback"],
                        is_hook_candidate=True,
                        recommended_motion=default_motion,
                        recommended_transition=default_transition,
                    )
                )

    # Compute NLP salience across all candidate excerpts
    nlp_scores = _compute_nlp_salience_scores([c.transcript_excerpt for c in all_candidates])

    for idx, seg in enumerate(all_candidates):
        seg.nlp_salience = nlp_scores[idx]
        energy_norm = max(0.0, min(1.0, (seg.audio_energy_db + 45.0) / 35.0))
        speech_norm = max(seg.speech_density, seg.nlp_salience)
        hook_norm = 1.0 if seg.is_hook_candidate else 0.2

        raw_score = (
            w_speech * speech_norm
            + w_energy * energy_norm
            + w_motion * seg.motion_score
            + w_hook * hook_norm
        )
        seg.score = round(min(99.0, max(20.0, raw_score * 100.0)), 1)

        reasons: List[str] = []
        if seg.nlp_salience >= 0.45:
            reasons.append("High speech salience")
        if seg.audio_energy_db >= -24.0:
            reasons.append(f"Strong vocal energy ({seg.audio_energy_db:.1f} dB)")
        if seg.motion_score >= 0.45:
            reasons.append(f"Dynamic visual motion ({int(seg.motion_score * 100)}%)")
        if seg.is_hook_candidate:
            reasons.append("Hook-ready opening energy")
        if not reasons:
            reasons.append("Balanced active scene")
        seg.reasons = reasons
        seg.reason = " · ".join(reasons)

        # Smart motion & transition recommendation
        if default_motion == "dynamic_auto":
            if seg.score >= 72.0 or seg.audio_energy_db >= -22.0:
                seg.recommended_motion = "punch_in"
            elif seg.motion_score >= 0.5:
                seg.recommended_motion = "ken_burns_out"
            else:
                seg.recommended_motion = "ken_burns_in"
        else:
            seg.recommended_motion = default_motion

        if transition_mode == "auto":
            if seg.motion_score >= 0.55:
                seg.recommended_transition = "zoomin"
            elif seg.speech_density >= 0.5:
                seg.recommended_transition = "cut"
            else:
                seg.recommended_transition = default_transition
        else:
            seg.recommended_transition = default_transition

    # Select top-scoring highlights within max_total_duration
    ranked = sorted(all_candidates, key=lambda s: s.score, reverse=True)
    chosen: List[SceneSegment] = []
    accumulated = 0.0
    for seg in ranked:
        if accumulated + seg.duration <= max_total_duration or not chosen:
            chosen.append(seg)
            accumulated += seg.duration
        if accumulated >= max_total_duration:
            break

    # Promote the highest-scoring hook candidate to index 0 if hookEnabled
    path_order = {p: idx for idx, p in enumerate(video_paths)}
    chosen.sort(key=lambda s: (path_order.get(s.source_path, 0), s.start))
    if editing_rules.get("hookEnabled", True) and len(chosen) > 1:
        best_hook = max(chosen, key=lambda s: (1 if s.is_hook_candidate else 0, s.score))
        if best_hook is not chosen[0]:
            chosen.remove(best_hook)
            chosen.insert(0, best_hook)

    return {
        "infos": infos,
        "allCandidates": all_candidates,
        "selectedSegments": chosen,
        "silenceRemovedSeconds": round(total_silence_removed, 2),
        "detectedSceneCuts": total_detected_cuts,
        "videoReports": per_video_reports,
    }


def select_important_scenes(
    video_paths: List[str],
    max_total_duration: float = 45.0,
    min_clip_duration: float = 1.2,
    max_clip_duration: float = 8.0,
    editing_rules: Optional[dict[str, Any]] = None,
) -> tuple[List[VideoInfo], List[SceneSegment]]:
    """Backward-compatible wrapper returning (video_infos, ordered_selected_segments)."""
    rules = dict(editing_rules or {})
    rules.setdefault("minClipDuration", min_clip_duration)
    rules.setdefault("maxClipDuration", max_clip_duration)
    analysis = analyze_videos_detailed(
        video_paths=video_paths,
        editing_rules=rules,
        max_total_duration=max_total_duration,
    )
    return analysis["infos"], analysis["selectedSegments"]
