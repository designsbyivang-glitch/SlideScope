# Stage 2 Manual Audit

This file defines the live-review workflow for the Stage 2 hardening gate.

## Purpose

Stage 2 is only complete when the real editing workflow is trustworthy in the running app, not just when source-contract tests pass.

Use `npm run prepare:stage2-audit` to generate the current Stage 2 audit template, then review the running app against that template.

## Required live-review sections

### Slides edit transaction review

Confirm that:
- drag does not create visible save/undo churn during movement
- resize does not create visible save/undo churn during movement
- keyboard nudge batches into sane commit behavior
- inspector text fields use draft/commit behavior instead of committing on every keystroke

### Geometry save/reload review

Confirm that:
- text geometry survives save/reload
- image frame, crop, focal, radius, and opacity survive save/reload
- shape fill, stroke, radius, opacity, and shadow survive save/reload
- shell-aware snapping matches the rendered slide structure

### Ownership boundary review

Confirm that:
- shell-owned objects can be inspected in Slides
- shell-owned objects cannot be deleted, duplicated, grouped, or nudged from Slides
- mixed local/inherited selection states remain understandable
- shell/local counts and override reporting remain visible in the inspector

### Compare trustworthiness review

Confirm that:
- compare pair state stays stable across workspace changes
- compare does not silently compare the same slide on both sides when no real pair exists
- preferred sibling fallback feels reasonable
- incomplete compare state is honest and readable

### Export trustworthiness review

Confirm that:
- export object list matches the saved slide
- X/Y/W/H values match the saved slide
- token bindings report effective status honestly
- shell overrides are reported honestly
- export preview is readable enough to use as a rebuild reference

## Audit workflow

1. Run `npm run validate:stage2-gate`
2. Launch the app locally
3. Use the generated Stage 2 audit template
4. Record pass / fail / incomplete for each section
5. Log only real failures or trust gaps
6. Treat Stage 2 as complete only when the audit result is pass
