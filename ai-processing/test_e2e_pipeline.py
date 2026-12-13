"""End-to-end verification of Viral Reel Studio's upgraded AI editing pipeline."""
import json
from pathlib import Path
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parent))

from editing_presets import list_presets
from ffmpeg_utils import run_ffmpeg
from pipeline import analyze_project, run_pipeline


def main() -> None:
    presets = list_presets()
    assert len(presets) == 6, f"Expected 6 presets, got {len(presets)}"
    print("Presets verified:", [p["id"] for p in presets])

    with tempfile.TemporaryDirectory(prefix="vrs_e2e_") as tmp:
        tmp_dir = Path(tmp)
        raw_vid = tmp_dir / "raw_sample.mp4"
        music_wav = tmp_dir / "bg_beat.wav"
        out_mp4 = tmp_dir / "final_reel.mp4"

        # Create a 7-second multi-scene test video with speech-like tone bursts + 1.5s silence
        # Scene 1 (0-2.5s): red/blue testsrc + 440Hz tone
        # Silence (2.5-4.0s): black/static + silence
        # Scene 2 (4.0-7.0s): smptebars + 660Hz tone
        run_ffmpeg([
            "-y",
            "-f", "lavfi", "-i", "testsrc=duration=2.5:size=1280x720:rate=30",
            "-f", "lavfi", "-i", "sine=frequency=440:duration=2.5",
            "-f", "lavfi", "-i", "color=c=black:s=1280x720:d=1.5:r=30",
            "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo:d=1.5",
            "-f", "lavfi", "-i", "smptebars=duration=3.0:size=1280x720:rate=30",
            "-f", "lavfi", "-i", "sine=frequency=660:duration=3.0",
            "-filter_complex", "[0:v][1:a][2:v][3:a][4:v][5:a]concat=n=3:v=1:a=1[v][a]",
            "-map", "[v]", "-map", "[a]",
            "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac",
            str(raw_vid),
        ])

        # Create a 6-second rhythmic background music track
        run_ffmpeg([
            "-y",
            "-f", "lavfi", "-i", "sine=frequency=220:duration=6.0",
            "-af", "tremolo=f=2.0:d=0.7",
            "-ar", "44100", "-ac", "2",
            str(music_wav),
        ])

        # 1. Test AI Analysis & Preview
        analysis = analyze_project(
            raw_videos=[str(raw_vid)],
            music_candidates=[str(music_wav)],
            script_text="Stop scrolling! Here is how AI removes silence and builds viral reels automatically.",
            editing_style="Viral Instagram",
            platform="Instagram Reels",
            max_duration=15.0,
        )
        assert analysis["silenceRemovedSeconds"] > 0.5, "Expected silence removal > 0.5s"
        assert len(analysis["selectedScenes"]) >= 1, "Expected selected scenes"
        assert len(analysis["aiTitles"]) >= 3, "Expected AI-generated titles"
        assert analysis["hook"]["headline"], "Expected 3s hook headline"
        assert analysis["musicSelection"]["selectedFileName"] == "bg_beat.wav"
        print("Analysis verified:", json.dumps({
            "silenceRemovedSeconds": analysis["silenceRemovedSeconds"],
            "detectedSceneCuts": analysis["detectedSceneCuts"],
            "selectedCount": len(analysis["selectedScenes"]),
            "topTitle": analysis["aiTitles"][0]["title"],
            "hook": analysis["hook"]["headline"],
            "musicMatch": analysis["musicSelection"]["matchScore"],
        }, indent=2))

        # 2. Test Full Render with customized scenes & Motivational preset
        result = run_pipeline(
            raw_videos=[str(raw_vid)],
            output_path=str(out_mp4),
            music_candidates=[str(music_wav)],
            script_text="Stop scrolling! Here is how AI removes silence and builds viral reels automatically.",
            enable_subtitles=True,
            editing_style="Motivational",
            platform="YouTube Shorts",
            aspect_ratio="9:16",
            max_duration=15.0,
        )
        assert out_mp4.exists() and out_mp4.stat().st_size > 10000, "Final MP4 missing or too small"
        assert result["resolution"] == "1080x1920", f"Unexpected resolution: {result['resolution']}"
        assert result["subtitlesApplied"] is True
        print("Render verified:", result["fileName"], result["resolution"], f"{result['durationSeconds']}s")


if __name__ == "__main__":
    main()
