---
status: accepted
---

# Published paintings are neural upscaled and checked at 100%

A painting from ChatGPT is soft at 1536 px. To make a painting sharper, we upscale it with a super-resolution model, and a reviewer checks the crops at 100%. A plain enlargement with sharpening is not allowed, because it looks the same as a bicubic enlargement. On 2026-11-14, 5 Region Maps were redone this way, and the first attempt of each map (Lanczos and sharpening, SSIM 0.98 to 0.99) was rejected by the reviewer.

## The sequence

Use this sequence for every new or regenerated painting.

1. **Classify the file.** Do this before any pixel work.
   - A sprite sheet or an atlas, where code reads pixel cells (`battle/fx-atlas.webp`), is out of scope. A resize breaks the cells.
   - A small icon (the Town Bar icons, 128 × 128) is out of scope.
   - A painting with an alpha channel (`yuva` in `ffprobe`) needs the alpha steps below.
   - A repeating texture (`dungeons/shaft-rock.webp`, `heynspire/tower-stone.webp`) must stay seamless.
   - A layer that stacks on other layers (the Heynspire tower) must keep its joins.
   - Check with `git grep` that no code reads the pixel size of the file. Code that fits a painting by its aspect ratio (`FittedPainting`, `mapFrame`, the Battle Painting cover) is safe.
2. **Choose the target size.**
   - A Region Map is exactly 3840 × 2160. The code places the Stage Markers in a 1600 × 900 box (ADR-0007), so the shape must be exact 16:9. A source that is not exact 16:9 (Hearthvale was 1672 × 941) is scaled to 16:9 without a visible stretch.
   - Any other painting is exactly 2x the source in width and height, with the same aspect ratio. A 4K image uses a lot of decoded memory on a phone, so 2x is the default for them.
3. **Upscale with a neural model.**
   - Real-ESRGAN x4plus (the `realesrgan-ncnn-vulkan` macOS release, v0.2.0): 4x inference, then a Lanczos downscale to the target size, then a correction of the color and the brightness to the source, so that the tones do not shift. A blend with the source is allowed (for example, 85% model and 15% source), to keep the lines of an object.
   - EDSR (OpenCV `dnn_superres`) is the second choice. It makes cleaner edges and adds less texture. Thornwood used 70% Real-ESRGAN and 30% EDSR.
   - The painted look must stay: no photo grain, no plastic smoothing, no halos, no ringing. Remove WebP blocking and banding. The model must not add, remove, move or restyle an object.
4. **Handle alpha and tiles.**
   - Upscale the alpha channel separately and keep its shape. Test the edge on a dark and on a light background. Save with `cwebp -alpha_q 100`.
   - For a repeating texture, wrap-pad 32 px on each side before the model, crop after it, and check the seam in a 2 × 2 tile.
5. **Compress.** Save as WebP, lossy, quality 82 to 90, method 6. Pick the smallest file with no visible artifact. A Region Map is about 1.0 to 1.3 MB. A file up to about 2.5x the size of the source is fine if the added detail is real.
6. **Write to a scratch folder, not to `public/`.** The agent that makes the image never edits `apps/web/public`.
7. **Self-check, then an independent review.**
   - The agent crops 3 or 4 zones at 100%, from the source enlarged with bicubic and from the result, and reports SSIM and PSNR after a downscale to the source size.
   - A reviewer who did not make the image opens the same crops. The result passes only if the edges and the textures are clearly finer than the bicubic enlargement and the objects are the same. If the crops look the same, the result is rejected and the agent redoes it with a real model.
8. **Install.** Copy the accepted file over the old one with the same name. Do not change code paths. Update `.webp.json` provenance, if the file has one, with the upscale in "Hand changes".
9. **Check.** Run the unit tests (`bun run test:unit`). If the painting is in the First Load (the Town), also run the First Load measurement of ADR-0014. Open the screen once in a browser. Commit the image in the same change.

## Tools

The tools are open source and run on the machine. They are not a part of the repository.

- Install them in a scratch folder (a Python virtual environment, or the downloaded binary and its models). Do not install them globally. Do not put them, their models or their work files in the repository.
- The versions that made the 2026-11-14 and 2026-11-16 results: Python 3.11, PyTorch 2.15.0 on MPS (FP16), torchvision 0.29.2, BasicSR 1.4.2 (RRDBNet), Real-ESRGAN 0.3.0, the official `RealESRGAN_x4plus.pth` weights from release v0.1.0, Pillow 13.0.0 and cwebp 1.6.0. The default blend is 85% model and 15% source, and the default WebP quality is 82. The `realesrgan-ncnn-vulkan` macOS release has no model files in its zip, so use the Python route above.
- A reviewer must choose crop zones that have objects in them (a banner, a rope, leaves, stone joints). A crop of a flat wall or a curtain cannot show a difference.
- `ffmpeg` and `cwebp` are the only system tools that this needs. `ffmpeg` resizes, crops and measures SSIM and PSNR.
- An agent can do this work. The agent that makes the image and the reviewer are different, as in step 7.

## Considered Options

- **Lanczos or bicubic enlargement with sharpening.** Rejected. It was tested on all 5 Region Maps. At 100% it looks the same as a bicubic enlargement of the soft source, even with a high SSIM (0.98 to 0.99). The SSIM only says that the result is close to the source. It does not say that the result has more detail.
- **A generative image tool with the painting as input, in tiles.** Not chosen. It can change an object, and the tiles need blending. It stays an option for one painting that a model cannot repair, if each tile is compared with the model result and a changed tile is rejected.
- **Regenerate the painting in ChatGPT at a higher size.** Not chosen. The tool gives 1536 px at most, and a new generation changes the painting, which also moves the clearings that the code measured on the old one.
- **4K for every painting.** Not chosen. The decoded memory of a 4K image is about 33 MB, and a screen can hold several. A Region Map is the one image that fills the whole screen with fine detail, so it is the only one at 4K.

## Consequences

- The model invents the fine texture. The reviewer cannot confirm that every small mark is the same as in the source. A reviewer must look for a changed object, not for a changed mark.
- Real-ESRGAN makes the blocks that exist in the source clearer, as well as the detail. The water of Hollow Marches still has faint rectangular patches, as the source had. A source with severe artifacts needs a repair or a new generation first.
- A published painting is 2 to 4 times larger on disk (a Region Map went from 0.26 – 0.35 MB to 0.96 – 1.3 MB). This costs load time on a slow network. A Region Map loads on the Campaign screen, not in the First Load. The Town painting is part of the First Load, so measure it against ADR-0014 before you publish a larger one. The Town painting (`town/town.webp`) is 1.5x, not 2x, at WebP quality 68 (549 KB, from 393 KB). On 2026-11-16 the median cold tap time was 4116.7 ms with the new file and 4137.8 ms with the old file, on the same working tree. The painting did not add time before the first tap. Both runs fail the 3000 ms gate for other reasons (the JavaScript bundle).
- The tool versions and the blend values are written here, so that a new painting gets a similar quality. A new model can replace them. Then this ADR must change, and the 5 Region Maps are the quality reference.
