# SlideScope

Phase 1 implementation foundation for the SlideScope workstation.

## What this checkpoint includes

- persistent desktop shell
- project start / open flow
- local project save/load via browser storage
- recent projects list
- workspace switching framework
- resizable / collapsible context and inspector panes
- UI preference persistence
- phase-scaffolded workspaces for Overview, Slides, Shells, Theme, Compare, Diagnostics, and Export

## Local run

```bash
npm install
npm run dev
```

## Current scope

This checkpoint intentionally stops before the real canvas engine and direct editing layer. Those begin in later phases.

## Project file behavior

- Projects autosave to browser local storage after project changes.
- You can also download the current project as JSON from the top bar.
- You can reopen a downloaded project from the start screen.
