import { DEFAULT_UI_PREFERENCES } from '../domain/defaults';
import { normalizeUiPreferences } from '../state/ui-preferences-state';
import { nowIso } from '../lib/date';
import type { RecentProjectEntry, SlideScopeProjectFile, UiPreferences } from '../domain/schema';

const STORAGE_PREFIX = 'slidescope.v1';
const UI_PREFS_KEY = `${STORAGE_PREFIX}.ui-preferences`;
const RECENTS_KEY = `${STORAGE_PREFIX}.recent-projects`;
const ACTIVE_PROJECT_KEY = `${STORAGE_PREFIX}.active-project-id`;

function projectKey(projectId: string): string {
  return `${STORAGE_PREFIX}.project.${projectId}`;
}

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return fallback;
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadUiPreferences(): UiPreferences {
  return normalizeUiPreferences({
    ...DEFAULT_UI_PREFERENCES,
    ...safeRead<Partial<UiPreferences>>(UI_PREFS_KEY, {}),
  });
}

export function saveUiPreferences(preferences: UiPreferences): void {
  window.localStorage.setItem(UI_PREFS_KEY, JSON.stringify(normalizeUiPreferences(preferences)));
}

export function loadRecentProjects(): RecentProjectEntry[] {
  return safeRead<RecentProjectEntry[]>(RECENTS_KEY, []);
}

export function saveRecentProjects(entries: RecentProjectEntry[]): void {
  window.localStorage.setItem(RECENTS_KEY, JSON.stringify(entries.slice(0, 10)));
}

export function saveProjectFile(projectFile: SlideScopeProjectFile): void {
  const normalized: SlideScopeProjectFile = {
    ...projectFile,
    project: {
      ...projectFile.project,
      updatedAt: nowIso(),
    },
  };

  window.localStorage.setItem(projectKey(normalized.project.id), JSON.stringify(normalized));
  window.localStorage.setItem(ACTIVE_PROJECT_KEY, normalized.project.id);

  const recents = loadRecentProjects();
  const nextEntry: RecentProjectEntry = {
    id: normalized.project.id,
    name: normalized.project.name,
    updatedAt: normalized.project.updatedAt,
    description: normalized.project.description,
  };

  const withoutExisting = recents.filter((entry) => entry.id !== nextEntry.id);
  saveRecentProjects([nextEntry, ...withoutExisting]);
}

export function loadProjectFile(projectId: string): SlideScopeProjectFile | null {
  return safeRead<SlideScopeProjectFile | null>(projectKey(projectId), null);
}

export function loadLastActiveProject(): SlideScopeProjectFile | null {
  const activeProjectId = window.localStorage.getItem(ACTIVE_PROJECT_KEY);
  if (!activeProjectId) {
    return null;
  }

  return loadProjectFile(activeProjectId);
}

export function clearLastActiveProject(): void {
  window.localStorage.removeItem(ACTIVE_PROJECT_KEY);
}

export function downloadProjectFile(projectFile: SlideScopeProjectFile): void {
  const serialized = JSON.stringify(projectFile, null, 2);
  const blob = new Blob([serialized], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${projectFile.project.name.replace(/\s+/g, '-').toLowerCase() || 'slidescope-project'}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
