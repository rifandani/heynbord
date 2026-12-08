"""Your road: generated cinematic art, depth camera, pinned cloth and ground light.

Run with out/story-scenes/venv/bin/python. No network or art generation at build time.
--preview writes review frames; the default builds and verifies the v5 GIF atomically.
"""
from __future__ import annotations

import argparse
from collections import Counter
import hashlib
import json
import math
import os
from pathlib import Path
import platform
import subprocess

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, __version__ as PIL_VERSION

ROOT = Path(__file__).resolve().parents[3]
HERE = Path(__file__).parent
ART = HERE / "art/cinematic/opening-05"
OUT = ROOT / "apps/web/public/story/hearthvale/v5"
REVIEW = ROOT / "out/story-scenes/cinematic/opening-05-v5"
EVIDENCE = HERE / "evidence/opening-05.json"
W, H = 1920, 1080
DELAYS = [30, 30, 40] * 100
TIMES = np.r_[0, np.cumsum(DELAYS)[:-1]] / 1000
TAU = math.tau

# Measured on the new 1672 x 941 plate, not the old overhead map.
# Each point is on the road surface; the route turns behind the wooden toll gate.
ROAD_NATIVE = [(1040, 685), (1138, 652), (1202, 613), (1192, 586),
               (1147, 560), (1082, 539), (1013, 524), (1004, 505),
               (1056, 484), (1120, 461), (1180, 440), (1200, 420),
               (1175, 406), (1154, 389), (1160, 368), (1218, 349),
               (1283, 338), (1342, 323), (1344, 311), (1288, 292),
               (1269, 279), (1312, 264), (1366, 250), (1390, 238),
               (1365, 227), (1340, 219), (1342, 203), (1360, 190)]
ROAD = np.array(ROAD_NATIVE, dtype=np.float64) * [W / 1672, H / 941]
LENGTHS = np.r_[0, np.cumsum(np.linalg.norm(np.diff(ROAD, axis=0), axis=1))]
ROAD_PHASES = LENGTHS / LENGTHS[-1]
CLEARINGS = np.array([0.02, .16, .28, .39, .48, .58, .69, .79, .88, .97])
BASE = Image.open(ART / "main.png").convert("RGB").resize((W, H), Image.Resampling.LANCZOS)
BANNER = Image.open(ART / "banner.png").convert("RGBA").resize((650, 867), Image.Resampling.LANCZOS)
BANK = Image.open(ART / "bank.png").convert("RGBA").resize((790, 593), Image.Resampling.LANCZOS)
# Pillow RGBa is used during warps to prevent dark transparent-edge fringes.


def sha(path: Path) -> str:
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def smooth(a: float, b: float, x: float) -> float:
    u = min(1., max(0., (x - a) / (b - a)))
    return u * u * (3 - 2 * u)


def point(p: float) -> tuple[float, float]:
    return float(np.interp(p, ROAD_PHASES, ROAD[:, 0])), float(np.interp(p, ROAD_PHASES, ROAD[:, 1]))


def make_inputs() -> None:
    """Persist authored masks and measured route as tracked, inspectable build inputs."""
    water = Image.new("L", (W, H))
    d = ImageDraw.Draw(water)
    polys = [
        [(450, 745), (725, 720), (1135, 775), (1380, 855), (1860, 925), (1920, 1080), (1000, 1080), (750, 1000), (810, 930), (670, 870)],
        [(410, 690), (600, 665), (815, 680), (900, 725), (730, 745), (540, 735)],
        [(1060, 815), (1220, 795), (1375, 785), (1430, 820), (1360, 860)],
    ]
    for poly in polys:
        d.polygon(poly, fill=255)
    # Do not bend the large, fixed foreground boulders.
    for box in [(475, 740, 795, 850), (655, 875, 1090, 1080), (1015, 846, 1210, 930),
                (1335, 790, 1550, 890), (1410, 915, 1920, 1080)]:
        d.ellipse(box, fill=0)
    water.filter(ImageFilter.GaussianBlur(9)).save(ART / "water-mask.png")
    (ART / "road.json").write_text(json.dumps({"plate_dimensions": [1672, 941],
        "road_points_native": ROAD_NATIVE, "clearing_distance_fractions": CLEARINGS.tolist(),
        "note": "Perspective interpretation of the Trail. Ten light responses; several far clearings are occluded by terrain."}, indent=2) + "\n")


def depth(y: float) -> float:
    return min(1.35, max(.07, ((y - 180) / 900) ** 1.3 if y > 180 else .07))


def camera_inverse(x: float, y: float, t: float) -> tuple[float, float]:
    a = TAU * (t % 10) / 10
    d = depth(y)
    dolly = (1 - math.cos(a)) / 2
    z = 1.047 + d * (.016 + .073 * dolly)
    return ((x - 1000) / z + 1000 + math.sin(a) * (8 + 34 * d),
            (y - 380) / z + 380 + 25 * dolly * d + 3 * math.sin(a) * d)


def project(x: float, y: float, t: float) -> tuple[float, float]:
    # Fixed point inversion of the smooth row-depth camera, for local effect placement.
    xx, yy = x, y
    for _ in range(5):
        sx, sy = camera_inverse(xx, yy, t)
        xx += x - sx
        yy += y - sy
    return xx, yy


def mesh_warp(img: Image.Image, fn, step: int = 80) -> Image.Image:
    w, h = img.size
    mesh = []
    for y in range(0, h, step):
        for x in range(0, w, step):
            r, b = min(w, x + step), min(h, y + step)
            coords = [*fn(x, y), *fn(x, b), *fn(r, b), *fn(r, y)]
            mesh.append(((x, y, r, b), coords))
    alpha = img.mode == "RGBA"
    source = img.convert("RGBa") if alpha else img
    result = source.transform(img.size, Image.Transform.MESH, mesh, Image.Resampling.BICUBIC)
    return result.convert("RGBA") if alpha else result


def cloth(t: float) -> Image.Image:
    a = TAU * (t % 10) / 10
    # Three complete wind cycles; two ripples move from the tied edge to the free hem.
    def warp(x, y):
        pole = 94 - .043 * y
        u = max(0., min(1., (x - pole - 6) / 535))
        v = y / 867
        gust = .93 + .07 * math.cos(3 * a - .8)
        return (pole + (x - pole) / (1 - (1 - gust) * u)
                - u ** 1.2 * (17 * math.sin(3 * a - 4.3 * u) + 6 * math.sin(6 * a - 6 * u + v)),
                y - u ** 1.2 * (27 * math.sin(3 * a - 4 * u) + 9 * math.sin(6 * a - 7 * u + 2 * v)))
    return mesh_warp(BANNER, warp, 24)


def bank(t: float) -> Image.Image:
    a = TAU * (t % 10) / 10
    def warp(x, y):
        tip = max(0., 1 - y / 420) ** 1.4
        return (x - tip * (18 * math.sin(3 * a - y / 135) + 6 * math.sin(5 * a + x / 210)),
                y - tip * 5 * math.sin(3 * a - x / 250))
    return mesh_warp(BANK, warp, 32)


def glow(img: Image.Image, x: float, y: float, rx: float, ry: float,
         color=(255, 207, 106), opacity=.2) -> None:
    rx, ry = max(2, int(rx)), max(2, int(ry))
    yy, xx = np.mgrid[-1:1:complex(2 * ry + 1), -1:1:complex(2 * rx + 1)]
    alpha = np.clip((1 - xx * xx - yy * yy), 0, 1) ** 2 * opacity * 255
    tile = np.zeros((2 * ry + 1, 2 * rx + 1, 4), dtype=np.uint8)
    tile[:, :, :3] = color
    tile[:, :, 3] = alpha.astype(np.uint8)
    patch = Image.fromarray(tile)
    img.paste(patch, (round(x) - rx, round(y) - ry), patch)


WATER = None
MIST = None


def prepare() -> None:
    global WATER, MIST
    # Use the saved mask and route; a delivery build must not rewrite source art.
    WATER = Image.open(ART / "water-mask.png")
    # Soft multi-scale cloud noise, not detailed scene art. The tile wraps exactly.
    rng = np.random.default_rng(5805)
    noise = Image.fromarray(rng.integers(0, 256, (16, 32), dtype=np.uint8))
    MIST = noise.resize((W, 240), Image.Resampling.BICUBIC).filter(ImageFilter.GaussianBlur(22))


def atmosphere(img: Image.Image, t: float) -> None:
    a = TAU * (t % 10) / 10
    # Traveling near-bank mist. Periodic sampling moves continuously right, never backwards.
    shift = int(W * (t % 10) / 10)
    tile = ImageChops.offset(MIST, shift, 0)
    alpha = np.array(tile, dtype=np.float32) / 255
    yy = np.linspace(-1, 1, 240)[:, None]
    alpha = np.clip(alpha - .25, 0, 1) * np.exp(-yy * yy * 4) * 30
    fog = Image.new("RGBA", (W, 240), (218, 227, 207, 0))
    fog.putalpha(Image.fromarray(alpha.astype(np.uint8)))
    img.paste(fog, (0, 598), fog)
    # Seeds with depth-dependent travel and a full-period reset hidden by alpha.
    d = ImageDraw.Draw(img, "RGBA")
    for i in range(36):
        p = (t / 10 + i * .61803398875) % 1
        fade = math.sin(math.pi * p) ** 2
        z = .3 + (i % 7) / 7
        x = (i * 283.73 + 440 * p * z) % 2100 - 90
        y = 720 - (i * 81.3 % 450) - 60 * p + 9 * math.sin(a * 2 + i)
        r = .65 + z * .75
        d.ellipse((x - r * 2, y - r, x + r * 2, y + r), fill=(255, 231, 173, round(100 * fade)))


def road_light(img: Image.Image, t: float, camera_t: float) -> None:
    # A single restrained pool and short ground sparks start at one second and reach the hall.
    progress = (t - 1) / 7.1
    if not 0 < progress < 1:
        return
    fade = smooth(0, .055, progress) * (1 - smooth(.91, 1, progress))
    x, y = point(progress)
    x, y = project(x, y, camera_t)
    perspective = .17 + .83 * (1 - progress) ** .7
    glow(img, x, y, 93 * perspective, 22 * perspective, opacity=.38 * fade)
    # The road stays visible; the light is broken across its damp ruts and gravel.
    d = ImageDraw.Draw(img, "RGBA")
    for i in range(28):
        p = progress - i * .0019
        if p < 0:
            continue
        px, py = point(p)
        px, py = project(px, py, camera_t)
        off = math.sin(i * 12.31) * 29 * perspective
        lift = math.sin(TAU * t * 2 + i) * 1.5 * perspective
        rr = (.45 + (i % 3) * .25) * max(.55, perspective)
        al = int(200 * fade * (1 - i / 32))
        d.line((px + off, py - lift, px + off + 4 * perspective, py - lift - 1),
               fill=(255, 228, 147, al), width=max(1, round(rr * 2)))
    # Ten sequential low, irregular road pools, each responding once to the moving band.
    for i, p in enumerate(CLEARINGS):
        response = math.exp(-((progress - p - .014) / .05) ** 2) * fade
        if response < .01:
            continue
        cx, cy = project(*point(float(p)), camera_t)
        z = .18 + .82 * (1 - p)
        glow(img, cx, cy, 62 * z, 15 * z, opacity=.24 * response)
    # Reflected gold stays local to the wet ford when the light first leaves it.
    if progress < .18:
        xx, yy = project(1225, 823, camera_t)
        glow(img, xx, yy, 58, 5, opacity=.17 * math.sin(math.pi * progress / .18))


def render(t: float, *, fixed_camera=False, action=True) -> Image.Image:
    t = t % 10
    a = TAU * t / 10
    # Refract only exposed current channels. Source material comes from the generated plate.
    if action:
        def ripple(x, y):
            near = max(0., (y - 665) / 415)
            return (x - near * (2.5 * math.sin(x / 79 + y / 51 - 4 * a)),
                    y - near * 1.5 * math.sin(x / 61 - 3 * a))
        refracted = mesh_warp(BASE, ripple, 48)
        scene = Image.composite(refracted, BASE, WATER)
    else:
        scene = BASE.copy()
    ct = 0 if fixed_camera else t
    scene = mesh_warp(scene, lambda x, y: camera_inverse(x, y, ct), 80)
    if action:
        atmosphere(scene, t)
        road_light(scene, t, ct)
        hx, hy = project(1567, 200, ct)
        glow(scene, hx, hy, 11, 15, (238, 44, 24), .12 + .07 * math.sin(a * 2))
    # Anchored shadow, on the left bank, follows the same camera as its pole.
    dolly = (1 - math.cos(TAU * ct / 10)) / 2
    bx = -4 - 65 * math.sin(TAU * ct / 10)
    by = 78 + 21 * dolly
    cloth_img = cloth(t if action else 0)
    if dolly:
        cloth_img = cloth_img.resize((round(650 * (1 + .045 * dolly)), round(867 * (1 + .045 * dolly))), Image.Resampling.BICUBIC)
    shadow = Image.new("RGBA", (W, H))
    sd = ImageDraw.Draw(shadow)
    pole_x, pole_y = bx + 32, by + cloth_img.height - 10
    sd.polygon([(pole_x - 5, pole_y), (pole_x + 6, pole_y), (pole_x + 255, pole_y + 68),
                (pole_x + 242, pole_y + 72)], fill=(20, 26, 20, 95))
    shadow = shadow.filter(ImageFilter.GaussianBlur(5))
    scene.paste(shadow, (0, 0), shadow)
    scene.paste(cloth_img, (round(bx), round(by)), cloth_img)
    near = bank(t if action else 0)
    nx = 1300 - 96 * math.sin(TAU * ct / 10)
    ny = 575 + 27 * dolly
    if dolly:
        near = near.resize((round(790 * (1 + .055 * dolly)), round(593 * (1 + .055 * dolly))), Image.Resampling.BICUBIC)
    scene.paste(near, (round(nx), round(ny)), near)
    return scene


def difference(a: Image.Image, b: Image.Image) -> dict:
    def visible(im):
        if im.mode == "RGBA":
            bg = Image.new("RGB", im.size, (53, 64, 62))
            bg.paste(im, (0, 0), im)
            return bg
        return im.convert("RGB")
    arr = np.asarray(ImageChops.difference(visible(a), visible(b)))
    return {"mean_absolute_rgb": round(float(arr.mean()), 6),
            "changed_pixels": int(np.any(arr, axis=2).sum())}


def review() -> None:
    REVIEW.mkdir(parents=True, exist_ok=True)
    samples = [0, 75, 150, 225, 299]
    sheet = Image.new("RGB", (960 * 3, 540 * 2), (24, 26, 27))
    for j, i in enumerate(samples):
        im = render(float(TIMES[i]))
        im.save(REVIEW / f"source-{i:03}.png")
        sheet.paste(im.resize((960, 540), Image.Resampling.LANCZOS), ((j % 3) * 960, (j // 3) * 540))
    sheet.save(REVIEW / "source-strip.jpg", quality=94)
    # A sequence in a locked camera proves that cloth and water move independently.
    sheet2 = Image.new("RGB", (900 * 3, 550))
    for j, t in enumerate([2, 2.3, 2.6]):
        im = render(t, fixed_camera=True).crop((0, 220, 900, 770))
        sheet2.paste(im, (900 * j, 0))
    sheet2.save(REVIEW / "cloth-sequence.jpg", quality=94)


def write_gif() -> dict:
    """Pass original RGB renders to the shared bounded-memory GIF encoder."""
    from gif_delivery import encode_gif

    metrics = encode_gif(render, OUT / "opening-05.gif", delays=DELAYS, size=(W, H))
    (REVIEW / "encoding.json").write_text(json.dumps(metrics, indent=2) + "\n")
    # The poster comes from a separate original RGB render, not a GIF frame.
    stage_poster = OUT / ".opening-05.poster.staged.webp"
    render(6.5).save(stage_poster, "WEBP", quality=92, method=6)
    os.replace(stage_poster, OUT / "opening-05.poster.webp")
    return metrics


def verify() -> dict:
    durations, hashes, adjacent = [], [], []
    decoded = {}
    palette_quality = {}
    with Image.open(OUT / "opening-05.gif") as gif:
        assert gif.format == "GIF"
        global_palette = bytes(gif.getpalette())
        assert gif.size == (W, H) and gif.n_frames == 300 and gif.info.get("loop") == 0
        first = previous = None
        for i in range(300):
            gif.seek(i)
            frame = gif.convert("RGB")
            assert frame.size == (W, H)
            durations.append(gif.info["duration"])
            hashes.append(hashlib.sha256(frame.tobytes()).hexdigest())
            if first is None:
                first = frame.copy()
            if previous is not None:
                adjacent.append(difference(frame, previous))
            previous = frame.copy()
            if i in (0, 75, 150, 225, 299):
                frame.save(REVIEW / f"decoded-{i:03}.png")
                decoded[i] = frame.copy()
                original = np.asarray(render(float(TIMES[i])), dtype=np.float32)
                error = original - np.asarray(frame, dtype=np.float32)
                mse = float(np.mean(error * error))
                palette_quality[str(i)] = {
                    "mean_absolute_rgb": float(np.mean(np.abs(error))),
                    "root_mean_square_rgb": math.sqrt(mse),
                    "peak_signal_to_noise_db": 10 * math.log10(255 ** 2 / mse) if mse else None,
                    "max_absolute_channel_error": int(np.max(np.abs(error))),
                }
    assert durations == DELAYS and sum(durations) == 10000 and len(set(hashes)) == 300
    with Image.open(OUT / "opening-05.poster.webp") as poster:
        assert poster.size == (W, H) and getattr(poster, "n_frames", 1) == 1
    seam = difference(previous, first)
    analytical = difference(render(0), render(10))
    assert analytical["changed_pixels"] == 0
    strip = Image.new("RGB", (960 * 3, 540 * 2))
    for j, (i, frame) in enumerate(decoded.items()):
        strip.paste(frame.resize((960, 540), Image.Resampling.LANCZOS), ((j % 3) * 960, (j // 3) * 540))
    strip.save(REVIEW / "decoded-strip.jpg", quality=95)
    # Original RGB above final decoded GIF, at native pixel scale.
    quality_sheet = Image.new("RGB", (1600, 640))
    source = render(float(TIMES[150]))
    for j, box in enumerate([(120, 180, 520, 500), (650, 0, 1050, 320),
                             (900, 760, 1300, 1080), (1450, 690, 1850, 1010)]):
        quality_sheet.paste(source.crop(box), (400 * j, 0))
        quality_sheet.paste(decoded[150].crop(box), (400 * j, 320))
    quality_sheet.save(REVIEW / "palette-detail-crops.png")
    seam_strip = Image.new("RGB", (960 * 3, 540))
    for j, frame in enumerate([decoded[299], decoded[0], ImageChops.difference(decoded[299], decoded[0])]):
        seam_strip.paste(frame.resize((960, 540)), (j * 960, 0))
    seam_strip.save(REVIEW / "loop-boundary.jpg", quality=95)
    files = [ART / n for n in ("main.png", "banner.png", "bank.png", "water-mask.png", "road.json")]
    prompts = sorted((HERE / "prompts/cinematic").glob("opening-05*.txt"))
    subject_locked = difference(render(2, fixed_camera=True), render(2.3, fixed_camera=True))
    cloth_motion = difference(cloth(2), cloth(2.3))
    wheat_motion = difference(bank(2), bank(2.3))
    camera_only = difference(render(0, action=False), render(2.5, action=False))
    animation_bytes = (OUT / "opening-05.gif").stat().st_size
    raw_rgb_bytes = W * H * 3 * len(DELAYS)
    encoding_path = REVIEW / "encoding.json"
    if not encoding_path.is_file():
        raise RuntimeError("The shared encoder metrics are absent. Run a full build first.")
    encoding_metrics = json.loads(encoding_path.read_text())
    animation_hash = sha(OUT / "opening-05.gif")
    assert encoding_metrics["independent_decode"]["sha256"] == animation_hash
    review_note_path = REVIEW / "visual-review.json"
    review_notes = json.loads(review_note_path.read_text()) if review_note_path.is_file() else {}
    if review_notes.get("animation_sha256") != animation_hash:
        review_notes = {
            "status": "Final GIF contact sheet, full-size sample crops and loop boundary require image review after export.",
            "findings": "Pending final GIF image review. Source artwork and all scene motion remain unchanged.",
        }
    report = {
        "scene": "opening-05", "method": "Built-in imagegen still key art plus layered/code motion. No temporal video model.",
        "format": "GIF", "average_fps": len(DELAYS) * 1000 / sum(durations),
        "delivery_override": "GIF v5 replaces the WebP delivery named in the preserved source prompt.",
        "dimensions": [W, H], "decoded_frames": 300, "unique_decoded_frames": len(set(hashes)),
        "total_ms": sum(durations), "delay_pattern_ms": [30, 30, 40], "delay_counts_ms": dict(Counter(durations)),
        "loop": 0, "every_delay_matches_contract": durations == DELAYS,
        "sample_times_seconds": {str(i): float(TIMES[i]) for i in decoded},
        "decoded_sample_sha256": {str(i): hashes[i] for i in decoded},
        "animation": {"path": str((OUT / "opening-05.gif").relative_to(ROOT)), "bytes": (OUT / "opening-05.gif").stat().st_size,
                "sha256": animation_hash},
        "poster": {"path": str((OUT / "opening-05.poster.webp").relative_to(ROOT)), "time_seconds": 6.5,
                   "bytes": (OUT / "opening-05.poster.webp").stat().st_size, "sha256": sha(OUT / "opening-05.poster.webp"),
                   "source": "Independent original RGB render at 6.5 seconds; static WebP, quality 92, method 6."},
        "art": [{"path": str(p.relative_to(ROOT)), "sha256": sha(p),
                 **({"dimensions": list(Image.open(p).size), "mode": Image.open(p).mode} if p.suffix == ".png" else {})} for p in files],
        "prompts": [{"path": str(p.relative_to(ROOT)), "sha256": sha(p), "exact_prompt": p.read_text()} for p in prompts],
        "generation": {"tool": "Built-in tools.image_gen__imagegen", "model_version": "Not exposed by tool",
                       "assets_generated": 3, "transparent_background": {"main": False, "banner": True, "bank": True},
                       "reference_art": [{"path": str(p.relative_to(ROOT)), "sha256": sha(p)} for p in
                           [ROOT / "apps/web/public/battle/hearthvale-region.webp", ROOT / "apps/web/public/dungeons/stop-3.webp"]]},
        "renderer": {"path": str(Path(__file__).relative_to(ROOT)), "sha256": sha(Path(__file__)),
                     "python": platform.python_version(), "pillow": PIL_VERSION, "numpy": np.__version__,
                     "ffmpeg": subprocess.run(["rtk", "proxy", "ffmpeg", "-version"], capture_output=True, text=True).stdout.splitlines()[0]},
        "camera": {"design": "Closed elliptical lateral dolly and slight crane, row-dependent perspective. Maximum forward move at 5s; slow arc continues through 6-8s and returns to start without a cut.",
                   "near_banner_lateral_range_px": [-65, 65], "near_wheat_lateral_range_px": [-96, 96],
                   "camera_only_t0_t2_5": camera_only, "destination": "Small hat-roof hall, fixed on the road above the toll point."},
        "depth_layers": ["Generated landscape with row-depth perspective", "Masked refracted river currents", "Road-surface light and seeds", "Thin drifting river mist", "Generated pinned cloth/pole at near-left", "Generated wheat and wet stones at near-right"],
        "physical_action": {"banner": "Pinned pole and tied edge; three gust cycles and traveling deformations in the free cloth; real generated folds and weave, not a rigid translation.",
                            "wheat": "Flexible upper stems bend while root/rock region remains fixed.",
                            "water": "Masked refractive waves propagate left-to-right in open channels, avoiding large boulders.",
                            "journey": "One ground-following light pool starts at 1s, reaches hall near 8.1s. Ten sequential small ground responses; no route UI or floating circles.",
                            "cloth_locked_layer_difference_2s_2_3s": cloth_motion,
                            "wheat_locked_layer_difference_2s_2_3s": wheat_motion,
                            "all_action_camera_locked_2s_2_3s": subject_locked},
        "encoding": {"format": "gif", "source": "original RGB renders",
                     "encoder": "gif_delivery.encode_gif", "encoder_sha256": sha(HERE / "gif_delivery.py"),
                     "metrics": encoding_metrics,
                     "color": "indexed palette, at most 256 colors; RGB quantization is lossy",
                     "frame_memory": "Shared encoder streams frames; verification retains five samples only.",
                     "global_palette_entries": len(global_palette) // 3,
                     "global_palette_sha256": hashlib.sha256(global_palette).hexdigest(),
                     "raw_rgb_bytes": raw_rgb_bytes,
                     "compressed_bytes": animation_bytes,
                     "raw_rgb_to_gif_ratio": raw_rgb_bytes / animation_bytes,
                     "byte_reduction_from_raw_rgb_percent": 100 * (1 - animation_bytes / raw_rgb_bytes),
                     "palette_quality_vs_original_rgb_samples": palette_quality},
        "adjacent": {"rgb_mae_mean": float(np.mean([x["mean_absolute_rgb"] for x in adjacent])),
                     "rgb_mae_max": max(x["mean_absolute_rgb"] for x in adjacent),
                     "rgb_mae_min": min(x["mean_absolute_rgb"] for x in adjacent),
                     "changed_pixels_min": min(x["changed_pixels"] for x in adjacent),
                     "mean_by_interval_ms": {str(ms): float(np.mean([x["mean_absolute_rgb"] for j, x in enumerate(adjacent) if DELAYS[j] == ms])) for ms in [30,40]}},
        "loop_seam": {"last_to_first": seam, "analytical_0s_10s": analytical, "last_interval_ms": 40,
                      "seam_over_mean_adjacent": seam["mean_absolute_rgb"] / np.mean([x["mean_absolute_rgb"] for x in adjacent])},
        "sampled_differences": {f"{a}_to_{b}": difference(decoded[a], decoded[b]) for a, b in [(0,75),(75,150),(150,225),(225,299)]},
        "review": {"decoded_frames": [0,75,150,225,299], "contact_sheet": str((REVIEW / "decoded-strip.jpg").relative_to(ROOT)),
                   "cloth_sequence": str((REVIEW / "cloth-sequence.jpg").relative_to(ROOT)), "loop_boundary": str((REVIEW / "loop-boundary.jpg").relative_to(ROOT)),
                   "palette_detail_crops": str((REVIEW / "palette-detail-crops.png").relative_to(ROOT)),
                   **review_notes},
        "quality_limits": ["Generated base plate is 1672x941, resampled once to 1920x1080; near assets are generated RGBA.",
                           "This is 2.5D animation from three generated still assets, not full 3D reconstruction or generated temporal footage.",
                           "Ten road responses are staged in perspective; distant terrain hides some clearings, rather than presenting a flat literal ten-stop map.",
                           "GIF uses at most 256 palette colors. Quantization and dithering can add grain or bands to sky, mist, water and cloth gradients.",
                           "Continuous camera motion changes most pixels; lossless GIF index compression still produces a large download.",
                           "Background mill wheel, camp fire and far chimney smoke belong to the still plate; only the explicitly listed effects move."]
    }
    EVIDENCE.write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps({k: report[k] for k in ["dimensions", "decoded_frames", "unique_decoded_frames", "total_ms", "animation", "poster", "loop_seam"]}, indent=2), flush=True)
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", action="store_true")
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    REVIEW.mkdir(parents=True, exist_ok=True)
    prepare()
    if args.preview:
        review()
    elif args.verify:
        verify()
    else:
        review()
        write_gif()
        verify()
