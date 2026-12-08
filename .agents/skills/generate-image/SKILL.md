---
name: generate-image
description: Generate a new painting or regenerate an existing one with Sol subagents in very high definition, review each result, and install the accepted files.
disable-model-invocation: true
argument-hint: "<what to paint, or the path of an existing image>"
---

# Generate image

You are the **reviewer**. Sol subagents make the images. You make no pixels and you edit no painting. You judge each result and you send it back until it passes.

[ADR-0022](../../../apps/web/docs/adr/0022-published-paintings-are-neural-upscaled-and-checked-at-100-percent.md) is the processing contract. Read it before step 1. The steps below give its sequence to the subagent (steps 3 to 7) and keep the classification, the review and the install for you.

## 1. Scope each image

Make one **job** for each image the user asks for. For each job, find:

- **Target:** the path under `apps/web/public/`. For a regeneration, the current file is the **baseline**.
- **Prompt:** the prompt source of the area (`bun <area>:prompts` in `package.json`, `apps/web/art/<area>/raw/prompts.md`, or the `prompt` field of the `.webp.json` file). For a new image with no prompt source, write the prompt from the user's request and from the style of the neighbor files in the same folder.
- **References:** the reference sheets and the layout files that the prompt attaches, and 2 neighbor paintings for the style.
- **Class and target size:** ADR-0022 steps 1 and 2. An out-of-scope file (an atlas, a small icon) goes back to the user with the reason.
- **Locked composition:** for a regeneration, find with `git grep` the code that reads positions on the painting (Stage Markers, clearings, a measured box). Write these positions in the job. A new generation that moves them breaks the screen.

**Done when:** each job has a target, a prompt, its references, a class, a target size, and its locked composition (or "none").

## 2. Dispatch Sol

Call `orchestrator_capabilities` once. Then send one `delegate_task` for each job, all in parallel:

- `target`: `{ providerInstanceId: "codex", model: "gpt-6.1-sol", options: { reasoningEffort: "high" } }`, `role`: `design`.
- The **brief** contains the job from step 1, the path of ADR-0022, and these instructions:
  - Generate the image at the largest size and the highest quality that the image tool gives. Match the style of the references.
  - Then process it with ADR-0022 steps 3 to 7 (self-check only): neural upscale to the target size, alpha and tile handling, WebP compression. Install the upscale tools outside the repository, as the ADR "Tools" section says.
  - Write all output to `apps/web/art/<area>/raw/generate-image/<job>/round-<n>/` (gitignored). Do not edit `apps/web/public/`.
  - Return: the generated original, the final WebP, its size and its byte count, the 100% crops (bicubic and result, 3 or 4 zones with objects in them), SSIM and PSNR, the prompt as sent, and the tool versions.

**Done when:** each job has a returned result, or a failure with its reason.

## 3. Review

Open every crop and the full image with `Read`. Compare each result with the bicubic crops, and for a regeneration also with the baseline. A result **passes** only when all of these are true:

- The edges and the textures are clearly finer than the bicubic enlargement at 100%. A high SSIM alone is not a pass.
- The prompt is followed: correct objects, no added or missing objects, no text or watermark.
- The locked composition is in the same position.
- The painted style matches the neighbor paintings: no photo grain, no plastic smoothing, no halos, no ringing, no blocks or banding.
- The size, the alpha edge (on dark and on light) and the tile seam meet ADR-0022.
- For a regeneration, the result is better than the baseline. A result that is only different is not a pass.

Write a verdict for each job: **pass**, or **reject** with each failed rule, the zone where you saw it, and what to change.

**Done when:** each job has a verdict that names a crop or a zone for each finding.

## 4. Send rejects back

For each rejected job, send a new `delegate_task` with the same settings, the original brief, the round number, and your reject findings. Then do step 3 again on the new round.

After 3 rejected rounds of one job, stop that job. Show the user the best round, your findings, and ask how to continue.

**Done when:** each job passes, or the user has the decision.

## 5. Install

For each passed job, do ADR-0022 steps 8 and 9: copy the file over the target with the same name, write the `.webp.json` provenance (the tool is Sol `gpt-6.1-sol` through Codex, the prompt as sent, and the upscale in "Hand changes"), run `bun run test:unit`, measure the First Load if the painting is in the Town, and open the screen once in a browser.

Report each job to the user: the target, the round that passed, the byte count before and after, and the crop paths. Commit only when the user asks.
