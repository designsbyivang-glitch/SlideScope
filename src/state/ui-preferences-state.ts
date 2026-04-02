import { DEFAULT_UI_PREFERENCES } from '../domain/defaults';
import type { SlideScopeProjectFile, UiPreferences, WorkspaceKey } from '../domain/schema';

export type PaneSide = 'left' | 'right';

const PANE_RULES = {
  left: {
    min: 220,
    max: 320,
    fallback: DEFAULT_UI_PREFERENCES.leftPaneWidth,
  },
  right: {
    min: 320,
    max: 420,
    fallback: DEFAULT_UI_PREFERENCES.rightPaneWidth,
  },
} as const;

export function clampPaneWidth(side: PaneSide, width: number | null | undefined): number {
  const { min, max, fallback } = PANE_RULES[side];
  const numericWidth = typeof width === 'number' && Number.isFinite(width) ? width : fallback;
  return Math.max(min, Math.min(max, numericWidth));
}

export function normalizeUiPreferences(preferences: UiPreferences): UiPreferences {
  return {
    ...preferences,
    leftPaneWidth: clampPaneWidth('left', preferences.leftPaneWidth),
    rightPaneWidth: clampPaneWidth('right', preferences.rightPaneWidth),
    leftPaneCollapsedByWorkspace: preferences.leftPaneCollapsedByWorkspace ?? {},
    rightPaneCollapsedByWorkspace: preferences.rightPaneCollapsedByWorkspace ?? {},
    recentColors: preferences.recentColors ?? [],
  };
}

export function mergeUiPreferences(current: UiPreferences, partial: Partial<UiPreferences>): UiPreferences {
  return normalizeUiPreferences({
    ...current,
    ...partial,
  });
}

export function setActiveWorkspacePreference(current: UiPreferences, workspace: WorkspaceKey): UiPreferences {
  return normalizeUiPreferences({
    ...current,
    activeWorkspace: workspace,
  });
}

export function setSelectedShellPreference(current: UiPreferences, shellId: string | null): UiPreferences {
  return normalizeUiPreferences({
    ...current,
    selectedShellId: shellId,
  });
}

export function resolveSelectedShellId(projectFile: SlideScopeProjectFile, uiPreferences: UiPreferences): string | null {
  return uiPreferences.selectedShellId ?? projectFile.project.defaultShellId ?? projectFile.project.shellOrder[0] ?? null;
}

export function resolveSelectedThemeTokenId(projectFile: SlideScopeProjectFile, uiPreferences: UiPreferences): string | null {
  return (
    projectFile.themes[projectFile.project.activeThemeId]?.tokens[uiPreferences.activeThemeTokenGroup][0]?.id ??
    uiPreferences.selectedThemeTokenId
  );
}

export function syncUiPreferencesWithOpenedProject(
  current: UiPreferences,
  projectFile: SlideScopeProjectFile,
): UiPreferences {
  return normalizeUiPreferences({
    ...current,
    lastOpenedProjectId: projectFile.project.id,
    activeWorkspace: current.activeWorkspace ?? DEFAULT_UI_PREFERENCES.activeWorkspace,
    selectedThemeTokenId: resolveSelectedThemeTokenId(projectFile, current),
    selectedShellId: projectFile.project.defaultShellId ?? projectFile.project.shellOrder[0] ?? current.selectedShellId,
  });
}

export function getWorkspacePaneCollapsedState(
  preferences: UiPreferences,
  side: PaneSide,
  workspace: WorkspaceKey,
): boolean {
  const collapsedByWorkspace = side === 'left'
    ? preferences.leftPaneCollapsedByWorkspace ?? {}
    : preferences.rightPaneCollapsedByWorkspace ?? {};
  const globalCollapsed = side === 'left' ? preferences.leftPaneCollapsed : preferences.rightPaneCollapsed;
  return collapsedByWorkspace[workspace] ?? globalCollapsed;
}

export function getSafePaneWidth(preferences: UiPreferences, side: PaneSide): number {
  return clampPaneWidth(side, side === 'left' ? preferences.leftPaneWidth : preferences.rightPaneWidth);
}

export function buildPaneResizePreferences(
  preferences: UiPreferences,
  side: PaneSide,
  workspace: WorkspaceKey,
  width: number,
): Partial<UiPreferences> {
  const safeWidth = clampPaneWidth(side, width);

  if (side === 'left') {
    return {
      leftPaneWidth: safeWidth,
      leftPaneCollapsed: false,
      leftPaneCollapsedByWorkspace: {
        ...(preferences.leftPaneCollapsedByWorkspace ?? {}),
        [workspace]: false,
      },
    };
  }

  return {
    rightPaneWidth: safeWidth,
    rightPaneCollapsed: false,
    rightPaneCollapsedByWorkspace: {
      ...(preferences.rightPaneCollapsedByWorkspace ?? {}),
      [workspace]: false,
    },
  };
}

export function buildPaneCollapsePreferences(
  preferences: UiPreferences,
  side: PaneSide,
  workspace: WorkspaceKey,
  nextCollapsed: boolean,
): Partial<UiPreferences> {
  const safeWidth = getSafePaneWidth(preferences, side);

  if (side === 'left') {
    return {
      leftPaneCollapsed: nextCollapsed,
      leftPaneWidth: safeWidth,
      leftPaneCollapsedByWorkspace: {
        ...(preferences.leftPaneCollapsedByWorkspace ?? {}),
        [workspace]: nextCollapsed,
      },
    };
  }

  return {
    rightPaneCollapsed: nextCollapsed,
    rightPaneWidth: safeWidth,
    rightPaneCollapsedByWorkspace: {
      ...(preferences.rightPaneCollapsedByWorkspace ?? {}),
      [workspace]: nextCollapsed,
    },
  };
}
