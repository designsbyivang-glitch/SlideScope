# SlideScope Shell Manual Audit

This file defines the live-review checklist that must be used for shell-sensitive passes.

It exists to make manual shell review repeatable, auditable, and aligned to the workspace contract.

## When to use this audit

Run this audit after any pass that touches:

- shell layout
- pane collapse or restore behavior
- pane widths or resize behavior
- workspace chrome
- shell styling boundaries
- compare shell behavior
- workspace empty states
- center workspace sizing or overflow behavior

## Audit execution rule

A shell-sensitive pass is not complete until:

1. automated shell validation passes
2. `npm run prepare:shell-audit` generates the current audit template
3. the generated audit template is reviewed against the running app
4. each checklist section is marked pass, fail, or not reviewed
5. failures are documented before another shell-sensitive change is attempted

## Core shell audit checklist

### 1. Center dominance review

- center workspace remains dominant in each major workspace
- side panes support the task without visually crushing the center
- shell chrome remains quieter than the primary task surface

### 2. Pane collapse and restore review

- left contextual pane collapses and restores correctly
- left contextual pane restores the prior width where expected
- right inspector collapses and restores correctly
- right inspector restores the prior width where expected
- pane toggles do not reset workspace context or selection unexpectedly

### 3. Shell overflow review

- no shell-level horizontal overflow at normal desktop widths
- top bar remains one row
- long labels truncate or wrap intentionally instead of blowing out panes
- the center workspace does not become unusable before panes collapse

### 4. Compare shell consistency review

- Compare still feels like the same product shell
- Compare does not invent a different app-level layout language
- compare surfaces stay center-dominant

### 5. Workspace empty-state review

- each workspace still exposes the expected empty-state experience
- empty states guide the next action without becoming billboard clutter
- empty-state ids still map to the declared workspace contract

### 6. Shell accessibility and keyboard review

- skip-to-workspace link moves focus to the center workspace
- active workspace remains announced through navigation state
- pane toggles expose expanded and controlled-region state clearly
- pane resizers are keyboard reachable and adjust widths predictably
- shell focus states remain visible in light and dark shell modes

## Audit evidence expectations

Each audit run should record:

- build artifact or zip reviewed
- date reviewed
- viewport size(s) checked
- theme(s) checked
- checklist result by section
- notes for any failed or incomplete review item

## Exit rule

A shell-sensitive pass fails manual audit support if:

- the audit doc is missing
- the audit template cannot be generated
- the generated template no longer reflects the workspace contract
- the shell release gate no longer references the audit workflow
