"""Decode the cinematic GIF scenes and write their public manifest."""

from collections import Counter
import hashlib
import json
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[3]
PUBLIC = ROOT / "apps/web/public/story/hearthvale/v5"
SOURCE = Path(__file__).resolve().parent
DELAYS = [30, 30, 40] * 100
NAMES = ["The burning age", "The Accord", "Hearthvale", "The Baron", "Your road"]


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def verify():
    moments = []
    for number, name in enumerate(NAMES, 1):
        stem = f"opening-{number:02}"
        animation = PUBLIC / f"{stem}.gif"
        poster = PUBLIC / f"{stem}.poster.webp"
        prompt = SOURCE / "prompts/cinematic" / f"{stem}.txt"
        assert prompt.read_text().strip(), f"Missing prompt: {prompt}"
        with Image.open(animation) as image:
            assert image.format == "GIF" and image.is_animated, f"Not animated GIF: {animation}"
            assert image.size == (1920, 1080), f"Wrong dimensions: {animation}"
            assert image.n_frames == 300, f"Wrong frame count: {animation}"
            assert image.info.get("loop") == 0, f"Missing infinite loop: {animation}"
            delays = []
            frames = set()
            for frame in range(image.n_frames):
                image.seek(frame)
                decoded = image.convert("RGB")
                assert decoded.size == (1920, 1080), f"Wrong decoded frame size: {animation}"
                delays.append(image.info["duration"])
                frames.add(hashlib.sha256(decoded.tobytes()).digest())
            assert delays == DELAYS, f"Wrong delays: {animation}"
            assert len(frames) == 300, f"Repeated frames: {animation}"
        with Image.open(poster) as image:
            image.load()
            assert image.format == "WEBP", f"Wrong poster format: {poster}"
            assert image.size == (1920, 1080), f"Wrong poster size: {poster}"
            assert not image.is_animated, f"Animated poster: {poster}"
        moments.append({
            "name": name,
            "clip": animation.name,
            "poster": poster.name,
            "frameCount": 300,
            "distinctDecodedFrames": len(frames),
            "durationSeconds": 10,
            "frameDelaysMs": dict(Counter(delays)),
            "clipBytes": animation.stat().st_size,
            "posterBytes": poster.stat().st_size,
            "clipSha256": sha256(animation),
            "posterSha256": sha256(poster),
            "prompt": str(prompt.relative_to(ROOT)),
        })
    manifest = {
        "region": "hearthvale",
        "sceneKind": "opening",
        "version": 5,
        "format": "gif",
        "width": 1920,
        "height": 1080,
        "averageFps": 30,
        "frameDelayPatternMs": [30, 30, 40],
        "playback": {
            "loop": "whole-clip",
            "autoAdvance": False,
            "continueBeforeEnd": True,
            "reducedMotion": "poster",
            "imageFailure": "poster",
            "textAndControls": "external",
            "audioRoot": "/story/hearthvale/v2/audio",
        },
        "moments": moments,
        "animationBytes": sum(moment["clipBytes"] for moment in moments),
        "posterBytes": sum(moment["posterBytes"] for moment in moments),
    }
    stage = PUBLIC / ".manifest.staged.json"
    stage.write_text(json.dumps(manifest, indent=2) + "\n")
    stage.replace(PUBLIC / "manifest.json")
    print(json.dumps({"verified": len(moments), "animationBytes": manifest["animationBytes"]}))


if __name__ == "__main__":
    verify()
