import { nowIso } from '../lib/date';
import { loadLastActiveProject } from '../persistence/storage';
import { isProjectFile, normalizeProjectFile } from '../domain/validation';
import type { SlideScopeProjectFile } from '../domain/schema';

export const HISTORY_LIMIT = 60;

export function projectFilesDiffer(left: SlideScopeProjectFile, right: SlideScopeProjectFile) {
  return JSON.stringify(left) !== JSON.stringify(right);
}

export function loadInitialProjectFile(): SlideScopeProjectFile | null {
  const projectFile = loadLastActiveProject();
  if (!projectFile || !isProjectFile(projectFile)) {
    return null;
  }

  return normalizeProjectFile(projectFile);
}

export function prepareProjectFileForState(projectFile: SlideScopeProjectFile): SlideScopeProjectFile {
  const normalized = normalizeProjectFile(projectFile);
  return {
    ...normalized,
    project: {
      ...normalized.project,
      updatedAt: nowIso(),
    },
  };
}

export function buildUpdatedProjectState(
  current: SlideScopeProjectFile,
  updater: (projectFile: SlideScopeProjectFile) => SlideScopeProjectFile,
  options: { stampProjectUpdatedAt?: boolean } = {},
): { changed: boolean; nextState: SlideScopeProjectFile } {
  const updatedProjectFile = normalizeProjectFile(updater(current));
  const changed = projectFilesDiffer(current, updatedProjectFile);

  if (!changed) {
    return {
      changed: false,
      nextState: current,
    };
  }

  if (options.stampProjectUpdatedAt === false) {
    return {
      changed: true,
      nextState: updatedProjectFile,
    };
  }

  return {
    changed: true,
    nextState: {
      ...updatedProjectFile,
      project: {
        ...updatedProjectFile.project,
        updatedAt: nowIso(),
      },
    },
  };
}

export function buildUndoState(current: SlideScopeProjectFile, undoStack: SlideScopeProjectFile[]) {
  if (undoStack.length === 0) {
    return null;
  }

  const previousState = undoStack[undoStack.length - 1];
  return {
    previousState,
    remainingUndo: undoStack.slice(0, -1),
    nextRedoStack: (redoStack: SlideScopeProjectFile[]) => [...redoStack.slice(-(HISTORY_LIMIT - 1)), current],
  };
}

export function buildRedoState(current: SlideScopeProjectFile, redoStack: SlideScopeProjectFile[]) {
  if (redoStack.length === 0) {
    return null;
  }

  const nextState = redoStack[redoStack.length - 1];
  return {
    nextState,
    remainingRedo: redoStack.slice(0, -1),
    nextUndoStack: (undoStack: SlideScopeProjectFile[]) => [...undoStack.slice(-(HISTORY_LIMIT - 1)), current],
  };
}
