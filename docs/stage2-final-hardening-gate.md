# SlideScope Stage 2 Final Hardening Gate

This file turns the Stage 2 workflow work into a repeatable pass/fail gate.

## Purpose

Stage 2 is only considered complete when:

1. the Stage 2 automated validation passes
2. the shell gate still passes
3. `npm run prepare:stage2-audit` generates the current audit template
4. the Stage 2 manual audit does not reveal editing, ownership, compare, export, or save/reload trust gaps

A pass is **not** complete just because the app still builds.

## Automated gate

These checks must pass before Stage 2 is considered complete:

1. `npm run test:stage2`
   - transaction boundary coverage
   - selection and geometry coverage
   - text/image/shape editing source contracts
   - ownership source contracts
   - compare and export source contracts
2. `npm run validate:shell-gate`
   - shell baseline still passes
   - workspace contracts still pass
   - shell audit support still passes
3. `npm run prepare:stage2-audit`
   - current manual audit template is generated from the Stage 2 workflow contract
4. `npm run validate:stage2-gate`
   - Stage 2 gate document exists
   - package scripts expose the Stage 2 gate workflow
   - generated Stage 2 audit template includes the required review sections
   - shell gate remains part of the Stage 2 gate

## Manual gate

These checks still require live review in the running app. Use the generated Stage 2 audit template to record the result:

1. Slides edit transaction review
2. Geometry save/reload review
3. Ownership boundary review
4. Compare trustworthiness review
5. Export trustworthiness review

## Failing conditions

A Stage 2 completion pass fails if any of these are true:

- automated Stage 2 validation fails
- shell validation fails
- save/reload fidelity is not trustworthy in live use
- shell/local ownership still feels ambiguous in Slides
- compare still presents misleading pair state
- export still hides effective override or token state
- the manual audit result is fail or incomplete

## Exit rule

Stage 2 is complete only when:

- `npm run test:stage2` passes
- `npm run validate:shell-gate` passes
- `npm run prepare:stage2-audit` succeeds and refreshes the manual audit template
- build and dev still run
- the Stage 2 manual audit is reviewed against the running app
- the Stage 2 manual audit result is pass
