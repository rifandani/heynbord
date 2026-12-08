"""Bounded-memory, original-RGB GIF delivery for the five opening scenes.

Only Pillow is required. Pillow's incremental GIF writer avoids save_all's
retained frame list. A single trained global palette prevents palette changes.
"""
from __future__ import annotations

import hashlib
import os
import tempfile
import time
from pathlib import Path

from PIL import GifImagePlugin, Image, ImageChops, ImageStat


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def inspect_gif(path: Path) -> dict:
    """Independently decode every frame without retaining the animation."""
    delays, hashes, sizes = [], set(), set()
    with Image.open(path) as image:
        if image.format != "GIF":
            raise ValueError("Delivery is not a GIF")
        loop = image.info.get("loop")
        for index in range(image.n_frames):
            image.seek(index)
            rgb = image.convert("RGB")
            sizes.add(rgb.size)
            delays.append(image.info.get("duration", 0))
            hashes.add(hashlib.sha256(rgb.tobytes()).hexdigest())
    return dict(format="GIF", decoded_frames=len(delays),
                unique_decoded_frames=len(hashes), dimensions=[list(s) for s in sorted(sizes)],
                all_delays_ms=delays, total_ms=sum(delays), loop=loop,
                bytes=path.stat().st_size, sha256=_sha256(path))


def encode_gif(render, destination: Path, *, delays: list[int],
               size: tuple[int, int] = (1920, 1080)) -> dict:
    """Sample original RGB renders at cumulative delays and stream a GIF.

    Atomic replacement occurs only after all 300 frames independently decode.
    Palette quantization is the only lossy step. LZW and opaque bounding-box
    frame cropping are lossless relative to the quantized frames.
    """
    if delays != [30, 30, 40] * 100:
        raise ValueError("Expected 300 delays: [30,30,40] * 100")
    destination = Path(destination)
    destination.parent.mkdir(parents=True, exist_ok=True)
    times, elapsed = [], 0
    for delay in delays:
        times.append(elapsed / 1000)
        elapsed += delay
    started = time.monotonic()
    # Keep only small palette-training thumbnails, never full RGB frame lists.
    sample_indices = sorted(set(round(i * 299 / 19) for i in range(20)) | {105})
    thumb_size = (320, 180)
    atlas = Image.new("RGB", (thumb_size[0] * 7, thumb_size[1] * 3))
    for position, index in enumerate(sample_indices):
        frame = render(times[index])
        if frame.mode != "RGB" or frame.size != size:
            raise ValueError("render must return an original RGB image of the requested size")
        atlas.paste(frame.resize(thumb_size, Image.Resampling.LANCZOS),
                    ((position % 7) * thumb_size[0], (position // 7) * thumb_size[1]))
    palette = atlas.quantize(colors=256, method=Image.Quantize.MEDIANCUT,
                             dither=Image.Dither.NONE)
    palette_hash = hashlib.sha256(bytes(palette.getpalette())).hexdigest()
    del atlas, frame
    handle, stage_name = tempfile.mkstemp(prefix="." + destination.stem + "-",
                                          suffix=".staged.gif", dir=destination.parent)
    stage = Path(stage_name)
    previous = None
    quantized_hashes, crop_areas, sample_errors = set(), [], {}
    try:
        with os.fdopen(handle, "wb") as stream:
            for index, seconds in enumerate(times):
                original = render(seconds)
                if original.mode != "RGB" or original.size != size:
                    raise ValueError("render must return an original RGB image of the requested size")
                frame = original.quantize(palette=palette, dither=Image.Dither.FLOYDSTEINBERG)
                quantized_hashes.add(hashlib.sha256(frame.tobytes()).hexdigest())
                if index in (0, 105, 225):
                    comparisons = {}
                    for name, candidate in (("floyd_steinberg", frame), ("none", original.quantize(palette=palette, dither=Image.Dither.NONE))):
                        comparisons[name] = dict(mean_absolute_rgb=round(sum(ImageStat.Stat(ImageChops.difference(original, candidate.convert("RGB"))).mean) / 3, 6))
                    sample_errors[str(index)] = comparisons
                if index == 0:
                    for block in GifImagePlugin._get_global_header(frame, {"loop": 0}):
                        stream.write(block)
                    box = (0, 0, *size)
                else:
                    box = ImageChops.difference(frame, previous).getbbox()
                    if box is None:
                        raise ValueError(f"Quantization removed frame {index}'s motion")
                crop_areas.append((box[2] - box[0]) * (box[3] - box[1]))
                GifImagePlugin._write_frame_data(stream, frame.crop(box), box[:2],
                    {"duration": delays[index], "disposal": 1, "optimize": False,
                     "include_color_table": False})
                previous = frame
                del original
                if index % 25 == 0:
                    print(f"GIF rendered and compressed {index + 1}/300: {destination.name}", flush=True)
            stream.write(b";")
            stream.flush()
            os.fsync(stream.fileno())
        decoded = inspect_gif(stage)
        if (decoded["decoded_frames"] != 300 or decoded["unique_decoded_frames"] != 300
                or decoded["dimensions"] != [list(size)] or decoded["all_delays_ms"] != delays
                or decoded["total_ms"] != 10000 or decoded["loop"] != 0):
            raise ValueError(f"GIF validation failed: {decoded}")
        os.replace(stage, destination)
    finally:
        stage.unlink(missing_ok=True)
    return dict(encoder="Pillow GifImagePlugin incremental GIF89a / LZW",
                input="Original RGB renders sampled at cumulative presentation delays",
                palette=dict(type="stable scene-global median-cut", colors=256,
                             sample_indices=sample_indices, sample_times_seconds=[times[i] for i in sample_indices],
                             training_thumbnail_size=list(thumb_size), sha256=palette_hash),
                dither="Floyd-Steinberg: retain smoke and sky gradients; fine moving grain is visible",
                dither_comparison_sample_mae=sample_errors,
                compression=dict(method="GIF lossless LZW with opaque changed-bounding-box frames",
                                 spatial_or_temporal_reduction=False, local_palettes=False,
                                 frame_merging=False, disposal=1,
                                 raw_rgb_bytes=size[0] * size[1] * 3 * len(delays),
                                 encoded_bytes=decoded["bytes"],
                                 encoded_to_raw_ratio=round(decoded["bytes"] / (size[0] * size[1] * 3 * len(delays)), 6),
                                 mean_frame_rectangle_fraction=round(sum(crop_areas) / (size[0] * size[1] * len(delays)), 6)),
                memory_strategy="One original RGB frame, current/previous indexed frame, small training atlas and bounded decoder state; no retained 300-frame RGB list",
                unique_quantized_frames=len(quantized_hashes), independent_decode=decoded,
                elapsed_seconds=round(time.monotonic() - started, 3),
                limits=["GIF has at most 256 colors per scene. Palette quantization loses color detail.",
                        "Dithering reduces broad gradient bands but adds fine grain and temporal shimmer.",
                        "Full camera and subject motion is retained. Broad motion limits lossless delta compression."])
