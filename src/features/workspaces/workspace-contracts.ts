import type { WorkspaceKey } from '../../domain/schema';

export type WorkspacePanePresence = 'required' | 'optional' | 'light';

export interface WorkspacePaneContract {
  presence: WorkspacePanePresence;
  role: string;
}

export interface WorkspaceShellContract {
  leftPane: WorkspacePaneContract;
  center: WorkspacePaneContract;
  rightPane: WorkspacePaneContract;
  emptyStateExpectation: string;
}

export const WORKSPACE_SHELL_CONTRACTS: Record<WorkspaceKey, WorkspaceShellContract> = {
  overview: {
    leftPane: { presence: 'light', role: 'project summary and quick context' },
    center: { presence: 'required', role: 'project overview surface' },
    rightPane: { presence: 'light', role: 'project details summary' },
    emptyStateExpectation: 'overview:no-project-open',
  },
  slides: {
    leftPane: { presence: 'required', role: 'slide list, variants, and object structure' },
    center: { presence: 'required', role: 'fixed slide canvas and stage' },
    rightPane: { presence: 'required', role: 'slide and object inspector' },
    emptyStateExpectation: 'slides:no-slide-selected',
  },
  shells: {
    leftPane: { presence: 'required', role: 'shell list and shell object structure' },
    center: { presence: 'required', role: 'shell editing stage' },
    rightPane: { presence: 'required', role: 'shell properties and region inspector' },
    emptyStateExpectation: 'shells:no-shell-selected',
  },
  theme: {
    leftPane: { presence: 'required', role: 'token category navigation' },
    center: { presence: 'required', role: 'token editing preview surface' },
    rightPane: { presence: 'light', role: 'selected token details' },
    emptyStateExpectation: 'theme:no-token-selected',
  },
  compare: {
    leftPane: { presence: 'light', role: 'compare pair selection and slide context' },
    center: { presence: 'required', role: 'side-by-side compare surfaces' },
    rightPane: { presence: 'light', role: 'compare details and preferred version summary' },
    emptyStateExpectation: 'compare:no-slide-pair-selected',
  },
  diagnostics: {
    leftPane: { presence: 'required', role: 'diagnostic category navigation' },
    center: { presence: 'required', role: 'issue list and issue results surface' },
    rightPane: { presence: 'light', role: 'selected issue details and jump action' },
    emptyStateExpectation: 'diagnostics:no-issues-in-filter',
  },
  export: {
    leftPane: { presence: 'light', role: 'export target selection' },
    center: { presence: 'required', role: 'export preview surface' },
    rightPane: { presence: 'light', role: 'export summary and notes' },
    emptyStateExpectation: 'export:no-slide-selected',
  },
};
