# Stage 2 — Phase 1 Slides Workspace Reliability Audit

## Baseline audited
- Repo base: `SlideScope_shell_accessibility_final_hardening_phase10_v29`
- Audit scope: Slides workspace reliability only
- Audit date: 2026-04-02

## Validation completed
- `npm install`
- `npm run build`

## What already looks solid
- The hardened shell baseline builds cleanly and the shell contract is intact.
- Numeric geometry fields already use draft-state commit behavior instead of committing on every keypress (`src/features/slides/slide-inspector.tsx:16-60`).
- Slide object insertion, duplication, z-order operations, and shell separation are implemented through centralized state actions rather than scattered inline mutations.

## Ranked findings

### 1. Confirmed high-risk issue — edit actions flood history and persistence
**Severity:** Critical  
**Why it matters:** The current edit path pushes a full project state update for every drag step, resize step, nudge, and many inspector changes. The app also persists the full project automatically whenever `projectFile` changes.

**Evidence**
- Every project update pushes the current state onto undo and sets the new state immediately (`src/state/app-context.tsx:485-500`).
- Project changes auto-persist through the save effect (`src/state/app-context.tsx:438-454`).
- Local storage writes are synchronous full-project JSON writes (`src/persistence/storage.ts:46-68`).
- Drag updates call `updateProjectFile` on every pointer move (`src/features/slides/slide-canvas.tsx:720-759`).
- Resize updates call `updateObject` on every pointer move, which delegates into `updateProjectFile` (`src/features/slides/slide-canvas.tsx:767-835`, `src/state/app-context.tsx:1049-1068`).
- Keyboard nudges also call `updateProjectFile` per keypress (`src/features/slides/slide-canvas.tsx:845-929`).

**Risk**
- Undo stack churn
- Save thrash
- Local storage churn on continuous interactions
- Perceived lag on larger projects
- Hard-to-control history granularity

**Assessment**
This is the biggest Stage 2 reliability risk in the repo right now.

---

### 2. Confirmed high-risk issue — text and freeform inspector fields still commit on every keystroke
**Severity:** High  
**Why it matters:** Numeric fields were fixed, but text-style fields were not. Slide/object names, text content, fill values, alt text, and several style fields still mutate project state on every character.

**Evidence**
- `TextField` commits directly on `onChange` (`src/features/slides/slide-inspector.tsx:63-78`).
- `TextAreaField` commits directly on `onChange` (`src/features/slides/slide-inspector.tsx:80-96`).
- These components are used for slide names, text content, image alt text, shape fill/stroke values, and gradient colors (`src/features/slides/slide-inspector.tsx:213-520`, `src/features/slides/slide-inspector.tsx:590-720`).

**Risk**
- Excessive undo entries while typing
- Excessive autosave writes while typing
- Inspector/canvas update noise during normal editing
- Harder recovery when the user only wants one final committed text change

**Assessment**
This is a confirmed workflow problem, not a theoretical optimization concern.

---

### 3. Confirmed medium-high issue — snapping ignores visible shell-owned objects
**Severity:** Medium-High  
**Why it matters:** In Slides workspace, local content can visually sit on top of shell content, but snapping candidates only come from slide-local objects and slide edges.

**Evidence**
- Snap candidates are built from `slide.objectIds` only (`src/features/slides/slide-canvas.tsx:279-312`).
- Shell objects are merged for rendering in `sortObjects`, but that merged render list is not used for snapping (`src/features/slides/slide-canvas.tsx:75-109`, `src/features/slides/slide-canvas.tsx:611`).

**Risk**
- Local content will not align naturally to visible shell structure
- Users working with shells may experience “why didn’t that snap?” behavior
- Makes shell-based layout work less trustworthy than it should be

**Assessment**
This is highly relevant to SlideScope’s core promise and should not stay parked for long.

---

### 4. Likely medium issue — align/distribute behavior can be misleading when locked objects are selected
**Severity:** Medium  
**Why it matters:** Locked objects are still included in the selection bounds and sort calculations, but they are skipped during mutation. That means they influence the result without moving.

**Evidence**
- Alignment bounds are calculated from all selected ids (`src/features/slides/slide-canvas.tsx:1074-1103`).
- Locked objects are skipped during the mutation loop (`src/features/slides/slide-canvas.tsx:1085-1099`).
- Distribution sorts all selected objects, then skips locked objects while updating (`src/features/slides/slide-canvas.tsx:1105-1140`).

**Risk**
- Non-obvious alignment/distribution outcomes
- User confusion about why spacing looks “wrong” after alignment
- Harder to trust productivity tools when mixed locked/unlocked selections exist

**Assessment**
Likely real under mixed-structure slide work.

---

### 5. Likely medium issue — object keyboard focus does not currently provide equivalent selection interaction
**Severity:** Medium  
**Why it matters:** Canvas objects are focusable and given button semantics, but there is no keyboard activation/select path attached to the object layer itself.

**Evidence**
- Objects render with `role="button"` and `tabIndex={0}` (`src/features/slides/slide-canvas.tsx:455-458`).
- The object layer does not implement `onKeyDown` for selection/activation behavior.

**Risk**
- Keyboard access looks more complete than it actually is
- Accessibility inconsistency inside the editing surface
- Selection workflow is still mouse-dominant

**Assessment**
Not the first Stage 2 fix, but real enough to keep on the list.

---

### 6. Friction point — no Stage 2 editing regression harness exists yet
**Severity:** Medium  
**Why it matters:** Shell regressions now have guardrails. Core slide editing does not. The repo has shell tests, shell smoke, and shell gate validation, but nothing equivalent for selection, drag, resize, geometry fidelity, or save/reload object integrity.

**Evidence**
- Current test scripts are shell-focused in `package.json`.
- No tests currently cover slide editing transaction behavior, geometry fidelity, or save/reload object integrity.

**Risk**
- Stage 2 fixes may land without reliable editing guardrails
- Core editing regressions are likely to slip past build-only validation

**Assessment**
This is a structural risk, not an immediate app bug.

## Ranked target order for Stage 2 Phase 2+

### Highest-priority fix target
1. **Edit transaction boundaries**
   - drag/resize/nudge should not create an undo/save event on every micro-step
   - typing should not commit on every keystroke for freeform text fields

### Next targets
2. **Geometry integrity path**
   - inspector/canvas sync
   - save/reload fidelity
   - transaction-safe drag/resize commit behavior

3. **Snapping against shell-visible structure**
   - include visible shell-owned objects or approved shell geometry in snap candidates

4. **Alignment/distribution correctness with mixed locked selections**

5. **Slides editing regression harness groundwork**

## Recommended next phase
Stage 2 — Phase 2 should focus on:
- **selection and geometry integrity**, with the first sub-slice being **edit transaction boundaries**
- no visual redesign
- no shell work except regression fixes
- no broad tool expansion

## Phase 1 exit gate decision
**Exit gate met:** Yes

Why:
- the audit is now evidence-based
- the findings are ranked
- the next fix target is clear
- this phase did not mix audit and repair work
