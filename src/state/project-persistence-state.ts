import {
  clearLastActiveProject,
  loadProjectFile,
  loadRecentProjects,
  saveProjectFile,
} from '../persistence/storage';
import { isProjectFile, normalizeProjectFile } from '../domain/validation';
import type { RecentProjectEntry, SlideScopeProjectFile } from '../domain/schema';

export function persistProjectFileAndLoadRecents(projectFile: SlideScopeProjectFile): RecentProjectEntry[] {
  saveProjectFile(projectFile);
  return loadRecentProjects();
}

export function loadProjectFileFromRecent(projectId: string): SlideScopeProjectFile | null {
  const projectFile = loadProjectFile(projectId);
  if (!projectFile || !isProjectFile(projectFile)) {
    return null;
  }

  return normalizeProjectFile(projectFile);
}

export function clearPersistedActiveProject() {
  clearLastActiveProject();
}
