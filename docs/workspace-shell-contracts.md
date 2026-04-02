# SlideScope Workspace Shell Contracts

This file defines the per-workspace shell contract that every shell-sensitive pass must preserve.

## Required contract fields

Each workspace must declare:

- left pane role
- center role
- right pane role
- empty-state expectation

## Contracts

| Workspace | Left pane role | Center role | Right pane role | Empty-state expectation |
| --- | --- | --- | --- | --- |
| overview | project summary and quick context | project overview surface | project details summary | overview:no-project-open |
| slides | slide list, variants, and object structure | fixed slide canvas and stage | slide and object inspector | slides:no-slide-selected |
| shells | shell list and shell object structure | shell editing stage | shell properties and region inspector | shells:no-shell-selected |
| theme | token category navigation | token editing preview surface | selected token details | theme:no-token-selected |
| compare | compare pair selection and slide context | side-by-side compare surfaces | compare details and preferred version summary | compare:no-slide-pair-selected |
| diagnostics | diagnostic category navigation | issue list and issue results surface | selected issue details and jump action | diagnostics:no-issues-in-filter |
| export | export target selection | export preview surface | export summary and notes | export:no-slide-selected |

## Validation expectations

A workspace contract hardening pass is not complete unless:

1. the contract source exists in `src/features/workspaces/workspace-contracts.ts`
2. `AppShell.tsx` binds the current workspace contract onto the shell panes
3. `npm run validate:workspace-contracts` passes
4. shell release gate validation still passes
5. live review confirms the workspace still behaves like the declared contract
