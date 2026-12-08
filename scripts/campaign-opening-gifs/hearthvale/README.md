# Hearthvale cinematic opening

Five scenes show the burning age, the Accord, Hearthvale, the Baron, and the start of your road. Each scene is 1920 × 1080, with 300 frames over 10 seconds. Frame delays repeat 30, 30 and 40 ms for an average of 30 fps. The complete shot loops until the Player selects Continue.

The delivery of 2026-11-08 was five GIF files that totaled 2,512,339,027 bytes (2.51 GB). Those files were deleted on 2026-11-11. The game now shows the static poster of each scene. The shot prompts, the source art and the renderers stay, so a new export can be made.

## Scenes and prompts

| Scene | Shot direction |
| --- | --- |
| The burning age | [Poster](../../../apps/web/public/story/hearthvale/v5/opening-01.poster.webp) · [Prompt](prompts/cinematic/opening-01.txt) |
| The Accord | [Poster](../../../apps/web/public/story/hearthvale/v5/opening-02.poster.webp) · [Prompt](prompts/cinematic/opening-02.txt) |
| Hearthvale | [Poster](../../../apps/web/public/story/hearthvale/v5/opening-03.poster.webp) · [Prompt](prompts/cinematic/opening-03.txt) |
| The Baron | [Poster](../../../apps/web/public/story/hearthvale/v5/opening-04.poster.webp) · [Prompt](prompts/cinematic/opening-04.txt) |
| Your road | [Poster](../../../apps/web/public/story/hearthvale/v5/opening-05.poster.webp) · [Prompt](prompts/cinematic/opening-05.txt) |

The shot prompts specify composition, action, camera paths, materials, lighting, atmosphere and loop behavior. Their saved WebP encoding clauses describe the previous export. For this delivery, use the GIF contract below; keep all visual directions and exact art prompts. Exact image-generation prompts are beside them, with names such as `opening-05-art-main.txt`. Source art and masks are in `art/cinematic/opening-<number>/`.

Five Codex Sol 6.1 High subagents built the scenes. Five further subagents, with the same model and reasoning setting, converted one scene each to GIF. The built-in image-generation tool made new scene art and separate depth elements. The renderers animate these images with camera movement, parallax, material deformation and physical effects. This is layered 2.5D animation. It is not output from a temporal video model. The evidence files state which subjects move and which remain in the still art.

## Build

Run from the repository root. The existing environment is `out/story-scenes/venv`, with Pillow and NumPy. To make a separate environment:

```sh
rtk proxy python3 -m venv out/opening-scenes/venv
rtk proxy out/opening-scenes/venv/bin/pip install -r scripts/campaign-opening-gifs/hearthvale/requirements.txt
```

Run each renderer, then check the decoded delivery and write its manifest:

```sh
rtk proxy out/story-scenes/venv/bin/python scripts/campaign-opening-gifs/hearthvale/opening-01.py
rtk proxy out/story-scenes/venv/bin/python scripts/campaign-opening-gifs/hearthvale/opening-02.py
rtk proxy out/story-scenes/venv/bin/python scripts/campaign-opening-gifs/hearthvale/opening-03.py
rtk proxy out/story-scenes/venv/bin/python scripts/campaign-opening-gifs/hearthvale/opening-04.py
rtk proxy out/story-scenes/venv/bin/python scripts/campaign-opening-gifs/hearthvale/opening-05.py
rtk proxy out/story-scenes/venv/bin/python scripts/campaign-opening-gifs/hearthvale/verify.py
```

Use `out/opening-scenes/venv/bin/python` for the separate environment. The build uses saved art and needs no network access. The shared `gif_delivery.py` trains one 256-color palette from 21 small sampled renders per scene. It applies Floyd-Steinberg dithering and writes frames incrementally with Pillow. Lossless LZW compression and changed-frame rectangles preserve all quantized pixels. The encoder retains bounded frame state and validates staged output before atomic replacement. Delivery goes to `apps/web/public/story/hearthvale/v5/`. Static posters have the suffix `.poster.webp`. Temporary frames stay under the ignored `out/` folder.

The renderers write the five GIF files again. `verify.py` reads those files and writes the manifest. The current manifest describes the poster-only delivery, so a new export must also update the game code in `apps/web/src/features/campaign/story-scenes.ts` before the animation plays.

## Playback and review

The Player requests only the static poster of the current moment. A failed poster leaves the Region Map visible. Text and controls remain usable. Music and effects stay in `v2/audio/` and keep their separate Player settings. The fframes renderer for the Boss and ending scenes was deleted on 2026-11-11.

The opening has no animation file now. It shows the static poster of the current moment. The other scenes are static posters too; their MP4 clips were deleted on 2026-11-11.

GIF limits each scene to 256 colors. Dithering reduces bands in gradients but adds grain and temporal shimmer. Camera paths and subject motion remain unchanged. The encoder uses the original RGB renders, with no WebP transcode. Each `evidence/` report records timing, size, image sources, compression, camera movement, subject motion, loop checks and visual limits. The shared `verify.py` checks all 300 decoded frames, distinct images, every delay, 10-second duration, infinite loop and static poster dimensions.

## Delivery limits

The poster sizes and SHA-256 hashes are in the [delivery manifest](../../../apps/web/public/story/hearthvale/v5/manifest.json). The five static posters total 6,812,364 bytes (6.8 MB). The removed GIF delivery totaled 2,512,339,027 bytes (2.51 GB); each GIF was about 437–539 MB. The generated main plates are 1672 × 941 and are resampled to 1920 × 1080. Separate foreground art adds close detail. GIF palette limits reduce color detail, especially in sky, smoke and skin. The original generated art remains available for a new export.

## Integration checks

The [delivery check report](evidence/delivery-v5.json) records the commands and scope. On 2026-11-08, all 1,500 decoded GIF frames, five static posters, 13 story unit tests and eight Chromium scenarios passed. Web type checking and targeted lint also passed. The browser checks cover both Locales, desktop and landscape phone controls, reduced-motion network requests, reload, early Continue, Skip, failed media and the Boss conversation. These checks do not measure real-time frame cadence on other devices.

The previous public `v4/` WebP delivery and the fframes build outputs were moved to the Trash on 2026-11-11. The game uses the `v5/` opening folder.
