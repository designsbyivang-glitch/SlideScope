import type { SelectionState, SlideScopeProjectFile } from '../domain/schema';

export function createEmptySelectionState(): SelectionState {
  return {
    selectedSlideId: null,
    selectedObjectIds: [],
    selectionType: 'none',
  };
}

export function createSlideSelectionState(slideId: string | null): SelectionState {
  return {
    selectedSlideId: slideId,
    selectedObjectIds: [],
    selectionType: slideId ? 'slide' : 'none',
  };
}

export function createObjectSelectionState(slideId: string, objectIds: string[]): SelectionState {
  return {
    selectedSlideId: slideId,
    selectedObjectIds: objectIds,
    selectionType: objectIds.length > 0 ? 'object' : 'slide',
  };
}

export function filterSelectedObjectIdsForSlide(
  projectFile: SlideScopeProjectFile,
  slideId: string,
  objectIds: string[],
): string[] {
  const slide = projectFile.slides[slideId];
  if (!slide || objectIds.length === 0) {
    return [];
  }

  return objectIds.filter((objectId) => slide.objectIds.includes(objectId));
}

export function filterShellSelectionIds(
  projectFile: SlideScopeProjectFile,
  shellId: string,
  objectIds: string[],
): string[] {
  const shell = projectFile.shells[shellId];
  if (!shell || objectIds.length === 0) {
    return [];
  }

  return objectIds.filter((objectId) => shell.objectIds.includes(objectId));
}
