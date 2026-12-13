"""FFmpeg binary resolution and subprocess helpers."""
import shutil
import subprocess
from typing import Sequence


def get_ffmpeg_binary() -> str:
    """Return path to ffmpeg executable from PATH or imageio-ffmpeg."""
    system_ffmpeg = shutil.which("ffmpeg")
    if system_ffmpeg:
        return system_ffmpeg

    try:
        import imageio_ffmpeg  # type: ignore

        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError as exc:
        raise RuntimeError(
            "FFmpeg executable not found. Install ffmpeg or `pip install imageio-ffmpeg`."
        ) from exc


def run_ffmpeg(
    args: Sequence[str], check: bool = True, cwd: str | None = None
) -> subprocess.CompletedProcess[str]:
    """Execute an FFmpeg command and capture stdout/stderr as UTF-8 text."""
    cmd = [get_ffmpeg_binary(), "-hide_banner", *args]
    return subprocess.run(
        cmd,
        cwd=cwd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=check,
    )
