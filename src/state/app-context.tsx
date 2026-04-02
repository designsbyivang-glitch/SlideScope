import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { DEFAULT_UI_PREFERENCES } from '../domain/defaults';
import {
  createEmptySelectionState,
  createObjectSelectionState,
  createSlideSelectionState,
  filterSelectedObjectIdsForSlide,
  filterShellSelectionIds,
} from './selection-state';
import {
  mergeUiPreferences,
  resolveSelectedShellId,
  setActiveWorkspacePreference,
  setSelectedShellPreference,
  syncUiPreferencesWithOpenedProject,
} from './ui-preferences-state';
import {
  HISTORY_LIMIT,
  buildRedoState,
  buildUndoState,
  buildUpdatedProjectState,
  loadInitialProjectFile,
  prepareProjectFileForState,
  projectFilesDiffer,
} from './project-history-state';
import {
  clearPersistedActiveProject,
  loadProjectFileFromRecent,
  persistProjectFileAndLoadRecents,
} from './project-persistence-state';
import {
  createAssetEntity,
  createImageObject,
  createShapeObject,
  type ShapeInsertKind,
  createTextObject,
  duplicateObject,
  getNextObjectZIndex,
  getNextSlideZIndex,
} from '../domain/object-factories';
import { collapseInvalidGroups, getObjectGroupId, setObjectGroupId } from '../domain/object-groups';
import { applyTokenBindingToObject, createTokenDraft, getActiveTheme } from '../domain/theme';
import { isProjectFile } from '../domain/validation';
import { nowIso } from '../lib/date';
import { createStableId } from '../lib/id';
import { loadRecentProjects, loadUiPreferences, saveUiPreferences } from '../persistence/storage';
import type {
  RecentProjectEntry,
  SceneObject,
  SelectionState,
  SlideEntity,
  SlideScopeProjectFile,
  TokenEntity,
  TokenGroupKey,
  UiPreferences,
  VariantGroupEntity,
  WorkspaceKey,
} from '../domain/schema';

interface AppContextValue {
  projectFile: SlideScopeProjectFile | null;
  uiPreferences: UiPreferences;
  canUndo: boolean;
  canRedo: boolean;
  recents: RecentProjectEntry[];
  selection: SelectionState;
  saveState: 'idle' | 'saving' | 'saved' | 'error';
  saveNow: () => void;
  undo: () => void;
  redo: () => void;
  setProjectFile: (projectFile: SlideScopeProjectFile | null) => void;
  updateProjectFile: (updater: (projectFile: SlideScopeProjectFile) => SlideScopeProjectFile) => void;
  updateProjectFileTransient: (updater: (projectFile: SlideScopeProjectFile) => SlideScopeProjectFile) => void;
  commitProjectFileTransaction: () => void;
  openProjectFile: (projectFile: SlideScopeProjectFile) => void;
  openProjectFromRecent: (projectId: string) => void;
  updateUiPreferences: (partial: Partial<UiPreferences>) => void;
  setActiveWorkspace: (workspace: WorkspaceKey) => void;
  setSelectedSlideId: (slideId: string | null) => void;
  createSlide: () => void;
  renameSlide: (slideId: string, name: string) => void;
  moveSlide: (slideId: string, direction: 'up' | 'down') => void;
  deleteSlide: (slideId: string) => void;
  duplicateSlide: (slideId: string) => void;
  duplicateSlideAsVariant: (slideId: string) => void;
  setPreferredVariant: (variantGroupId: string, slideId: string) => void;
  setSelectedObjectIds: (slideId: string, objectIds: string[]) => void;
  clearObjectSelection: () => void;
  setSelectedShellId: (shellId: string | null) => void;
  shellSelectionIds: string[];
  setSelectedShellObjectIds: (objectIds: string[]) => void;
  clearShellObjectSelection: () => void;
  addTextObject: (slideId: string) => void;
  addShapeObject: (slideId: string, kind?: ShapeInsertKind) => void;
  addImageObject: (
    slideId: string,
    input: { name: string; dataUrl: string; width: number; height: number; fileSize: number },
  ) => void;
  addShellTextObject: (shellId: string) => void;
  addShellShapeObject: (shellId: string) => void;
  addShellImageObject: (
    shellId: string,
    input: { name: string; dataUrl: string; width: number; height: number; fileSize: number },
  ) => void;
  updateObject: (objectId: string, updater: (object: SceneObject) => SceneObject) => void;
  updateObjectTransient: (objectId: string, updater: (object: SceneObject) => SceneObject) => void;
  deleteSelectedObjects: () => void;
  duplicateSelectedObjects: () => void;
  moveObjectInStack: (objectId: string, direction: 'forward' | 'backward' | 'front' | 'back') => void;
  deleteSelectedShellObjects: () => void;
  duplicateSelectedShellObjects: () => void;
  moveShellObjectInStack: (objectId: string, direction: 'forward' | 'backward' | 'front' | 'back') => void;
  toggleObjectLock: (objectId: string) => void;
  createShell: () => void;
  duplicateShell: (shellId: string) => void;
  renameShell: (shellId: string, name: string) => void;
  deleteShell: (shellId: string) => void;
  applyShellToSlide: (slideId: string, shellId: string | null) => void;
  addShellRegion: (shellId: string) => void;
  updateShellRegion: (shellId: string, regionId: string, updater: (region: any) => any) => void;
  deleteShellRegion: (shellId: string, regionId: string) => void;
  toggleShellObjectHiddenOnSlide: (slideId: string, shellId: string, objectId: string) => void;
  setThemeEditorGroup: (group: TokenGroupKey) => void;
  setSelectedThemeTokenId: (tokenId: string | null) => void;
  updateThemeToken: (themeId: string, tokenId: string, updater: (token: TokenEntity) => TokenEntity) => void;
  addThemeToken: (themeId: string, group: TokenGroupKey) => void;
  setActiveTheme: (themeId: string) => void;
  duplicateActiveTheme: () => void;
  renameTheme: (themeId: string, name: string) => void;
  bindTokenToObject: (objectId: string, binding: string, tokenId: string | null) => void;
  setSlideBackgroundToken: (slideId: string, tokenId: string) => void;
  closeProject: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function rebalanceSlideZOrder(projectFile: SlideScopeProjectFile, slideId: string): SlideScopeProjectFile {
  const slide = projectFile.slides[slideId];
  if (!slide) {
    return projectFile;
  }

  const sortedIds = [...slide.objectIds].sort((leftId, rightId) => {
    const left = projectFile.objects[leftId];
    const right = projectFile.objects[rightId];
    return (left?.zIndex ?? 0) - (right?.zIndex ?? 0);
  });

  const nextObjects = { ...projectFile.objects };
  sortedIds.forEach((objectId, index) => {
    const object = nextObjects[objectId];
    if (!object) {
      return;
    }
    nextObjects[objectId] = {
      ...object,
      zIndex: index + 1,
      updatedAt: nowIso(),
    };
  });

  return {
    ...projectFile,
    objects: nextObjects,
    slides: {
      ...projectFile.slides,
      [slideId]: {
        ...slide,
        objectIds: sortedIds,
        updatedAt: nowIso(),
      },
    },
  };
}

function rebalanceShellZOrder(projectFile: SlideScopeProjectFile, shellId: string): SlideScopeProjectFile {
  const shell = projectFile.shells[shellId];
  if (!shell) {
    return projectFile;
  }

  const sortedIds = [...shell.objectIds].sort((leftId, rightId) => {
    const left = projectFile.objects[leftId];
    const right = projectFile.objects[rightId];
    return (left?.zIndex ?? 0) - (right?.zIndex ?? 0);
  });

  const nextObjects = { ...projectFile.objects };
  sortedIds.forEach((objectId, index) => {
    const object = nextObjects[objectId];
    if (!object) {
      return;
    }
    nextObjects[objectId] = {
      ...object,
      zIndex: index + 1,
      updatedAt: nowIso(),
    };
  });

  return {
    ...projectFile,
    objects: nextObjects,
    shells: {
      ...projectFile.shells,
      [shellId]: {
        ...shell,
        objectIds: sortedIds,
        updatedAt: nowIso(),
      },
    },
  };
}

function reindexSlides(projectFile: SlideScopeProjectFile): SlideScopeProjectFile {
  const nextSlides = { ...projectFile.slides };
  projectFile.project.slideOrder.forEach((slideId, index) => {
    const slide = nextSlides[slideId];
    if (!slide) {
      return;
    }
    nextSlides[slideId] = {
      ...slide,
      index: index + 1,
      updatedAt: nowIso(),
    };
  });

  return {
    ...projectFile,
    slides: nextSlides,
  };
}

function createBlankSlideEntity(slideSizeId: string, name: string): SlideEntity {
  const timestamp = nowIso();
  return {
    id: createStableId('slide_'),
    name,
    index: 1,
    slideSizeId,
    shellId: null,
    background: {
      mode: 'token',
      surfaceToken: 'surface.canvas',
    },
    objectIds: [],
    localOverrides: {},
    variantGroupId: null,
    metadata: {
      notes: '',
      tags: [],
    },
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function buildVariantGroupName(slideName: string): string {
  return `${slideName} Variants`;
}

function duplicateSlideObjects(
  sourceSlide: SlideEntity,
  objects: Record<string, SceneObject>,
  nextSlideId: string,
): { nextObjects: Record<string, SceneObject>; nextObjectIds: string[] } {
  const nextObjects = { ...objects };
  const nextObjectIds = sourceSlide.objectIds
    .map((objectId) => objects[objectId])
    .filter((object): object is SceneObject => Boolean(object))
    .sort((left, right) => left.zIndex - right.zIndex)
    .map((object) => {
      const duplicate = duplicateObject(object, {
        offsetX: 0,
        offsetY: 0,
        ownerId: nextSlideId,
        ownerType: 'slide',
        preserveName: true,
        locked: object.locked,
        zIndex: object.zIndex,
      });
      nextObjects[duplicate.id] = duplicate;
      return duplicate.id;
    });

  return { nextObjects, nextObjectIds };
}

function cleanupVariantGroupAfterSlideRemoval(
  slides: Record<string, SlideEntity>,
  variantGroups: Record<string, VariantGroupEntity>,
  variantGroupOrder: string[],
  removedSlide: SlideEntity,
): {
  nextSlides: Record<string, SlideEntity>;
  nextVariantGroups: Record<string, VariantGroupEntity>;
  nextVariantGroupOrder: string[];
} {
  if (!removedSlide.variantGroupId || !variantGroups[removedSlide.variantGroupId]) {
    return {
      nextSlides: slides,
      nextVariantGroups: variantGroups,
      nextVariantGroupOrder: variantGroupOrder,
    };
  }

  const groupId = removedSlide.variantGroupId;
  const group = variantGroups[groupId];
  const remainingSlideIds = group.slideIds.filter((slideId) => slideId !== removedSlide.id);
  const nextSlides = { ...slides };
  const nextVariantGroups = { ...variantGroups };
  let nextVariantGroupOrder = [...variantGroupOrder];

  if (remainingSlideIds.length <= 1) {
    delete nextVariantGroups[groupId];
    nextVariantGroupOrder = nextVariantGroupOrder.filter((candidateId) => candidateId !== groupId);
    remainingSlideIds.forEach((slideId) => {
      const slide = nextSlides[slideId];
      if (!slide) {
        return;
      }
      nextSlides[slideId] = {
        ...slide,
        variantGroupId: null,
        updatedAt: nowIso(),
      };
    });
  } else {
    nextVariantGroups[groupId] = {
      ...group,
      slideIds: remainingSlideIds,
      preferredSlideId: group.preferredSlideId === removedSlide.id ? remainingSlideIds[0] : group.preferredSlideId,
      updatedAt: nowIso(),
    };
  }

  return {
    nextSlides,
    nextVariantGroups,
    nextVariantGroupOrder,
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [uiPreferences, setUiPreferences] = useState<UiPreferences>(() => loadUiPreferences());
  const [projectFile, setProjectFileState] = useState<SlideScopeProjectFile | null>(() => loadInitialProjectFile());
  const [recents, setRecents] = useState<RecentProjectEntry[]>(() => loadRecentProjects());
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [autosaveRevision, setAutosaveRevision] = useState(0);
  const [undoStack, setUndoStack] = useState<SlideScopeProjectFile[]>([]);
  const [redoStack, setRedoStack] = useState<SlideScopeProjectFile[]>([]);
  const [selection, setSelection] = useState<SelectionState>(() => createEmptySelectionState());
  const [shellSelectionIds, setShellSelectionIdsState] = useState<string[]>([]);

  const projectFileRef = useRef<SlideScopeProjectFile | null>(projectFile);
  const transientProjectBaseRef = useRef<SlideScopeProjectFile | null>(null);

  useEffect(() => {
    if (!projectFile) {
      return;
    }

    const activeSlideId = selection.selectedSlideId;
    const hasActiveSlide = Boolean(activeSlideId && projectFile.slides[activeSlideId]);

    if (!hasActiveSlide) {
      const firstSlideId = projectFile.project.slideOrder[0] ?? null;
      setSelection(createSlideSelectionState(firstSlideId));
      return;
    }

    if (selection.selectedObjectIds.length > 0) {
      const filteredObjectIds = filterSelectedObjectIdsForSlide(projectFile, activeSlideId!, selection.selectedObjectIds);
      if (filteredObjectIds.length !== selection.selectedObjectIds.length) {
        setSelection(createObjectSelectionState(activeSlideId!, filteredObjectIds));
      }
    }

    const activeShellId = resolveSelectedShellId(projectFile, uiPreferences);
    if (activeShellId && !projectFile.shells[activeShellId]) {
      setUiPreferences((current) => ({ ...current, selectedShellId: projectFile.project.shellOrder[0] ?? null }));
    }
    if (activeShellId && shellSelectionIds.length > 0) {
      const filteredShellObjectIds = filterShellSelectionIds(projectFile, activeShellId, shellSelectionIds);
      if (filteredShellObjectIds.length !== shellSelectionIds.length) {
        setShellSelectionIdsState(filteredShellObjectIds);
      }
    }

    const activeTheme = projectFile.themes[projectFile.project.activeThemeId];
    const activeGroup = uiPreferences.activeThemeTokenGroup;
    const activeTokenId = uiPreferences.selectedThemeTokenId;
    if (activeTheme && activeTokenId) {
      const exists = activeTheme.tokens[activeGroup].some((token) => token.id === activeTokenId);
      if (!exists) {
        setUiPreferences((current) => ({
          ...current,
          selectedThemeTokenId: activeTheme.tokens[current.activeThemeTokenGroup][0]?.id ?? null,
        }));
      }
    }
  }, [
    projectFile,
    selection.selectedObjectIds,
    selection.selectedSlideId,
    shellSelectionIds,
    uiPreferences.activeThemeTokenGroup,
    uiPreferences.selectedThemeTokenId,
    uiPreferences.selectedShellId,
  ]);

  useEffect(() => {
    projectFileRef.current = projectFile;
  }, [projectFile]);

  useEffect(() => {
    saveUiPreferences(uiPreferences);
  }, [uiPreferences]);

  useEffect(() => {
    if (saveState !== 'saved') {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setSaveState('idle');
    }, 1600);

    return () => window.clearTimeout(timeoutId);
  }, [saveState]);

  useEffect(() => {
    if (autosaveRevision === 0) {
      return;
    }

    setSaveState('saving');
    const timeoutId = window.setTimeout(() => {
      const currentProjectFile = projectFileRef.current;
      if (!currentProjectFile) {
        setSaveState('idle');
        return;
      }

      try {
        setRecents(persistProjectFileAndLoadRecents(currentProjectFile));
        setSaveState('saved');
      } catch {
        setSaveState('error');
      }
    }, 240);

    return () => window.clearTimeout(timeoutId);
  }, [autosaveRevision]);

  const saveNow = useCallback(() => {
    if (!projectFile) {
      return;
    }

    try {
      setSaveState('saving');
      setRecents(persistProjectFileAndLoadRecents(projectFile));
      setSaveState('saved');
    } catch {
      setSaveState('error');
    }
  }, [projectFile]);

  const setProjectFile = useCallback((nextProjectFile: SlideScopeProjectFile | null) => {
    transientProjectBaseRef.current = null;
    setAutosaveRevision(0);
    setUndoStack([]);
    setRedoStack([]);

    if (!nextProjectFile) {
      projectFileRef.current = null;
      setProjectFileState(null);
      return;
    }

    const nextState = prepareProjectFileForState(nextProjectFile);
    projectFileRef.current = nextState;
    setProjectFileState(nextState);
  }, []);

  const updateProjectFile = useCallback((updater: (projectFile: SlideScopeProjectFile) => SlideScopeProjectFile) => {
    const current = projectFileRef.current;
    if (!current) {
      return;
    }

    const pendingBaseState = transientProjectBaseRef.current;
    const { changed, nextState } = buildUpdatedProjectState(current, updater);
    if (!changed) {
      return;
    }

    const undoBaseState = pendingBaseState ?? current;
    transientProjectBaseRef.current = null;
    projectFileRef.current = nextState;
    setUndoStack((previous) => [...previous.slice(-(HISTORY_LIMIT - 1)), undoBaseState]);
    setRedoStack([]);
    setProjectFileState(nextState);
    setAutosaveRevision((revision) => revision + 1);
  }, []);

  const updateProjectFileTransient = useCallback((updater: (projectFile: SlideScopeProjectFile) => SlideScopeProjectFile) => {
    const current = projectFileRef.current;
    if (!current) {
      return;
    }

    const { changed, nextState } = buildUpdatedProjectState(current, updater, { stampProjectUpdatedAt: false });
    if (!changed) {
      return;
    }

    if (!transientProjectBaseRef.current) {
      transientProjectBaseRef.current = current;
      setRedoStack([]);
    }

    projectFileRef.current = nextState;
    setProjectFileState(nextState);
    setSaveState('idle');
  }, []);

  const commitProjectFileTransaction = useCallback(() => {
    const baseState = transientProjectBaseRef.current;
    const current = projectFileRef.current;
    transientProjectBaseRef.current = null;

    if (!baseState || !current || !projectFilesDiffer(baseState, current)) {
      return;
    }

    const committedState = {
      ...current,
      project: {
        ...current.project,
        updatedAt: nowIso(),
      },
    };

    projectFileRef.current = committedState;
    setUndoStack((previous) => [...previous.slice(-(HISTORY_LIMIT - 1)), baseState]);
    setRedoStack([]);
    setProjectFileState(committedState);
    setAutosaveRevision((revision) => revision + 1);
  }, []);

  const undo = useCallback(() => {
    const current = projectFileRef.current;
    if (!current) {
      return;
    }

    const nextUndoState = buildUndoState(current, undoStack);
    if (!nextUndoState) {
      return;
    }

    transientProjectBaseRef.current = null;
    projectFileRef.current = nextUndoState.previousState;
    setUndoStack(nextUndoState.remainingUndo);
    setRedoStack(nextUndoState.nextRedoStack);
    setProjectFileState(nextUndoState.previousState);
    setAutosaveRevision((revision) => revision + 1);
  }, [undoStack]);

  const redo = useCallback(() => {
    const current = projectFileRef.current;
    if (!current) {
      return;
    }

    const nextRedoState = buildRedoState(current, redoStack);
    if (!nextRedoState) {
      return;
    }

    transientProjectBaseRef.current = null;
    projectFileRef.current = nextRedoState.nextState;
    setRedoStack(nextRedoState.remainingRedo);
    setUndoStack(nextRedoState.nextUndoStack);
    setProjectFileState(nextRedoState.nextState);
    setAutosaveRevision((revision) => revision + 1);
  }, [redoStack]);

  const openProjectFile = useCallback((nextProjectFile: SlideScopeProjectFile) => {
    if (!isProjectFile(nextProjectFile)) {
      throw new Error('Invalid project file.');
    }

    const normalized = prepareProjectFileForState(nextProjectFile);

    transientProjectBaseRef.current = null;
    setAutosaveRevision(0);
    setUndoStack([]);
    setRedoStack([]);
    projectFileRef.current = normalized;
    setProjectFileState(normalized);
    setRecents(persistProjectFileAndLoadRecents(normalized));
    setUiPreferences((current) => syncUiPreferencesWithOpenedProject(current, normalized));
    const firstSlideId = normalized.project.slideOrder[0] ?? null;
    setShellSelectionIdsState([]);
    setSelection(createSlideSelectionState(firstSlideId));
    setSaveState('saved');
  }, []);

  const openProjectFromRecent = useCallback(
    (projectId: string) => {
      const nextProjectFile = loadProjectFileFromRecent(projectId);
      if (!nextProjectFile) {
        return;
      }

      openProjectFile(nextProjectFile);
    },
    [openProjectFile],
  );

  const updateUiPreferences = useCallback((partial: Partial<UiPreferences>) => {
    setUiPreferences((current) => mergeUiPreferences(current, partial));
  }, []);

  const setActiveWorkspace = useCallback((workspace: WorkspaceKey) => {
    setUiPreferences((current) => setActiveWorkspacePreference(current, workspace));
  }, []);

  const setSelectedSlideId = useCallback((slideId: string | null) => {
    setSelection(createSlideSelectionState(slideId));
  }, []);

  const createSlide = useCallback(() => {
    let nextSlideId: string | null = null;
    updateProjectFile((current) => {
      const selectedSlideId = selection.selectedSlideId ?? current.project.slideOrder[current.project.slideOrder.length - 1] ?? null;
      const insertAfterIndex = selectedSlideId ? current.project.slideOrder.indexOf(selectedSlideId) : current.project.slideOrder.length - 1;
      const nextSlide = createBlankSlideEntity(current.project.defaultSlideSizeId, `Slide ${current.project.slideOrder.length + 1}`);
      nextSlideId = nextSlide.id;
      const nextSlideOrder = [...current.project.slideOrder];
      nextSlideOrder.splice(insertAfterIndex + 1, 0, nextSlide.id);

      return reindexSlides({
        ...current,
        project: {
          ...current.project,
          slideOrder: nextSlideOrder,
          updatedAt: nowIso(),
        },
        slides: {
          ...current.slides,
          [nextSlide.id]: nextSlide,
        },
      });
    });

    if (nextSlideId) {
      setSelectedSlideId(nextSlideId);
    }
  }, [selection.selectedSlideId, setSelectedSlideId, updateProjectFile]);

  const renameSlide = useCallback((slideId: string, name: string) => {
    updateProjectFile((current) => {
      const slide = current.slides[slideId];
      if (!slide) {
        return current;
      }
      const nextName = name.trim() || slide.name;
      return {
        ...current,
        slides: {
          ...current.slides,
          [slideId]: {
            ...slide,
            name: nextName,
            updatedAt: nowIso(),
          },
        },
      };
    });
  }, [updateProjectFile]);

  const moveSlide = useCallback((slideId: string, direction: 'up' | 'down') => {
    updateProjectFile((current) => {
      const currentIndex = current.project.slideOrder.indexOf(slideId);
      if (currentIndex === -1) {
        return current;
      }
      const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
      if (targetIndex < 0 || targetIndex >= current.project.slideOrder.length) {
        return current;
      }
      const nextSlideOrder = [...current.project.slideOrder];
      const [movedSlideId] = nextSlideOrder.splice(currentIndex, 1);
      nextSlideOrder.splice(targetIndex, 0, movedSlideId);

      return reindexSlides({
        ...current,
        project: {
          ...current.project,
          slideOrder: nextSlideOrder,
          updatedAt: nowIso(),
        },
      });
    });
  }, [updateProjectFile]);

  const duplicateSlideInternal = useCallback((slideId: string, asVariant: boolean) => {
    let nextSlideId: string | null = null;

    updateProjectFile((current) => {
      const sourceSlide = current.slides[slideId];
      if (!sourceSlide) {
        return current;
      }

      const duplicatedSlideId = createStableId('slide_');
      const { nextObjects, nextObjectIds } = duplicateSlideObjects(sourceSlide, current.objects, duplicatedSlideId);
      const nextSlides = { ...current.slides };
      const nextVariantGroups = { ...current.variantGroups };
      let nextVariantGroupOrder = [...current.project.variantGroupOrder];

      let nextVariantGroupId: string | null = null;
      let duplicateName = `${sourceSlide.name} Copy`;

      if (asVariant) {
        if (sourceSlide.variantGroupId && nextVariantGroups[sourceSlide.variantGroupId]) {
          const group = nextVariantGroups[sourceSlide.variantGroupId];
          nextVariantGroupId = group.id;
          duplicateName = `${sourceSlide.name} Variant ${group.slideIds.length + 1}`;
          nextVariantGroups[group.id] = {
            ...group,
            slideIds: [...group.slideIds, duplicatedSlideId],
            updatedAt: nowIso(),
          };
        } else {
          const nextGroupId = createStableId('variant_group_');
          const timestamp = nowIso();
          nextVariantGroupId = nextGroupId;
          duplicateName = `${sourceSlide.name} Variant 2`;
          nextVariantGroups[nextGroupId] = {
            id: nextGroupId,
            name: buildVariantGroupName(sourceSlide.name),
            slideIds: [sourceSlide.id, duplicatedSlideId],
            preferredSlideId: sourceSlide.id,
            createdAt: timestamp,
            updatedAt: timestamp,
          };
          nextVariantGroupOrder = [...nextVariantGroupOrder, nextGroupId];
          nextSlides[sourceSlide.id] = {
            ...sourceSlide,
            variantGroupId: nextGroupId,
            updatedAt: nowIso(),
          };
        }
      }

      const duplicatedSlide: SlideEntity = {
        ...sourceSlide,
        id: duplicatedSlideId,
        name: duplicateName,
        objectIds: nextObjectIds,
        localOverrides: JSON.parse(JSON.stringify(sourceSlide.localOverrides ?? {})),
        variantGroupId: nextVariantGroupId,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };

      nextSlides[duplicatedSlideId] = duplicatedSlide;
      const sourceIndex = current.project.slideOrder.indexOf(sourceSlide.id);
      const nextSlideOrder = [...current.project.slideOrder];
      nextSlideOrder.splice(sourceIndex + 1, 0, duplicatedSlideId);
      nextSlideId = duplicatedSlideId;

      return reindexSlides({
        ...current,
        project: {
          ...current.project,
          slideOrder: nextSlideOrder,
          variantGroupOrder: nextVariantGroupOrder,
          updatedAt: nowIso(),
        },
        slides: nextSlides,
        objects: nextObjects,
        variantGroups: nextVariantGroups,
      });
    });

    if (nextSlideId) {
      setSelectedSlideId(nextSlideId);
    }
  }, [setSelectedSlideId, updateProjectFile]);

  const duplicateSlide = useCallback((slideId: string) => {
    duplicateSlideInternal(slideId, false);
  }, [duplicateSlideInternal]);

  const duplicateSlideAsVariant = useCallback((slideId: string) => {
    duplicateSlideInternal(slideId, true);
  }, [duplicateSlideInternal]);

  const deleteSlide = useCallback((slideId: string) => {
    if (projectFile && projectFile.project.slideOrder.length <= 1) {
      return;
    }

    let nextSelectedSlideId: string | null = null;

    updateProjectFile((current) => {
      if (current.project.slideOrder.length <= 1) {
        return current;
      }
      const slide = current.slides[slideId];
      if (!slide) {
        return current;
      }

      const currentIndex = current.project.slideOrder.indexOf(slideId);
      const nextSlideOrder = current.project.slideOrder.filter((candidateId) => candidateId !== slideId);
      const fallbackIndex = Math.max(0, Math.min(currentIndex, nextSlideOrder.length - 1));
      nextSelectedSlideId = nextSlideOrder[fallbackIndex] ?? null;

      const nextObjects = { ...current.objects };
      slide.objectIds.forEach((objectId) => {
        delete nextObjects[objectId];
      });

      const nextSlides = { ...current.slides };
      delete nextSlides[slideId];

      const { nextSlides: cleanedSlides, nextVariantGroups, nextVariantGroupOrder } = cleanupVariantGroupAfterSlideRemoval(
        nextSlides,
        current.variantGroups,
        current.project.variantGroupOrder,
        slide,
      );

      return reindexSlides({
        ...current,
        project: {
          ...current.project,
          slideOrder: nextSlideOrder,
          variantGroupOrder: nextVariantGroupOrder,
          updatedAt: nowIso(),
        },
        slides: cleanedSlides,
        objects: nextObjects,
        variantGroups: nextVariantGroups,
      });
    });

    setSelectedSlideId(nextSelectedSlideId);
  }, [projectFile, setSelectedSlideId, updateProjectFile]);

  const setPreferredVariant = useCallback((variantGroupId: string, slideId: string) => {
    updateProjectFile((current) => {
      const group = current.variantGroups[variantGroupId];
      if (!group || !group.slideIds.includes(slideId)) {
        return current;
      }
      return {
        ...current,
        variantGroups: {
          ...current.variantGroups,
          [variantGroupId]: {
            ...group,
            preferredSlideId: slideId,
            updatedAt: nowIso(),
          },
        },
      };
    });
  }, [updateProjectFile]);

  const setSelectedObjectIds = useCallback((slideId: string, objectIds: string[]) => {
    setSelection(createObjectSelectionState(slideId, objectIds));
  }, []);

  const clearObjectSelection = useCallback(() => {
    setSelection((current) => createSlideSelectionState(current.selectedSlideId));
  }, []);

  const setSelectedShellId = useCallback((shellId: string | null) => {
    setUiPreferences((current) => setSelectedShellPreference(current, shellId));
    setShellSelectionIdsState([]);
  }, []);

  const setSelectedShellObjectIds = useCallback((objectIds: string[]) => {
    setShellSelectionIdsState(objectIds);
  }, []);

  const clearShellObjectSelection = useCallback(() => {
    setShellSelectionIdsState([]);
  }, []);

  const addTextObject = useCallback((slideId: string) => {
    let nextObjectId: string | null = null;
    updateProjectFile((current) => {
      const slide = current.slides[slideId];
      if (!slide) {
        return current;
      }
      const object = createTextObject(slideId, getNextSlideZIndex(slide, current.objects));
      nextObjectId = object.id;
      return {
        ...current,
        objects: {
          ...current.objects,
          [object.id]: object,
        },
        slides: {
          ...current.slides,
          [slideId]: {
            ...slide,
            objectIds: [...slide.objectIds, object.id],
            updatedAt: nowIso(),
          },
        },
      };
    });
    if (nextObjectId) {
      setSelectedObjectIds(slideId, [nextObjectId]);
    }
  }, [setSelectedObjectIds, updateProjectFile]);

  const addShapeObject = useCallback((slideId: string, kind: ShapeInsertKind = 'surface') => {
    let nextObjectId: string | null = null;
    updateProjectFile((current) => {
      const slide = current.slides[slideId];
      if (!slide) {
        return current;
      }
      const object = createShapeObject(slideId, getNextSlideZIndex(slide, current.objects), 'slide', kind);
      nextObjectId = object.id;
      return {
        ...current,
        objects: {
          ...current.objects,
          [object.id]: object,
        },
        slides: {
          ...current.slides,
          [slideId]: {
            ...slide,
            objectIds: [...slide.objectIds, object.id],
            updatedAt: nowIso(),
          },
        },
      };
    });
    if (nextObjectId) {
      setSelectedObjectIds(slideId, [nextObjectId]);
    }
  }, [setSelectedObjectIds, updateProjectFile]);

  const addImageObject = useCallback(
    (slideId: string, input: { name: string; dataUrl: string; width: number; height: number; fileSize: number }) => {
      let nextObjectId: string | null = null;
      updateProjectFile((current) => {
        const slide = current.slides[slideId];
        if (!slide) {
          return current;
        }
        const asset = createAssetEntity(input);
        const object = createImageObject(slideId, asset.id, getNextSlideZIndex(slide, current.objects));
        nextObjectId = object.id;
        return {
          ...current,
          assets: {
            ...current.assets,
            [asset.id]: asset,
          },
          objects: {
            ...current.objects,
            [object.id]: object,
          },
          project: {
            ...current.project,
            assetOrder: [...current.project.assetOrder, asset.id],
            updatedAt: nowIso(),
          },
          slides: {
            ...current.slides,
            [slideId]: {
              ...slide,
              objectIds: [...slide.objectIds, object.id],
              updatedAt: nowIso(),
            },
          },
        };
      });
      if (nextObjectId) {
        setSelectedObjectIds(slideId, [nextObjectId]);
      }
    },
    [setSelectedObjectIds, updateProjectFile],
  );

  const addShellTextObject = useCallback((shellId: string) => {
    let nextObjectId: string | null = null;
    updateProjectFile((current) => {
      const shell = current.shells[shellId];
      if (!shell) {
        return current;
      }
      const object = createTextObject(shellId, getNextObjectZIndex(shell.objectIds, current.objects), 'shell');
      nextObjectId = object.id;
      return {
        ...current,
        objects: {
          ...current.objects,
          [object.id]: object,
        },
        shells: {
          ...current.shells,
          [shellId]: {
            ...shell,
            objectIds: [...shell.objectIds, object.id],
            updatedAt: nowIso(),
          },
        },
      };
    });
    if (nextObjectId) {
      setShellSelectionIdsState([nextObjectId]);
    }
  }, [updateProjectFile]);

  const addShellShapeObject = useCallback((shellId: string) => {
    let nextObjectId: string | null = null;
    updateProjectFile((current) => {
      const shell = current.shells[shellId];
      if (!shell) {
        return current;
      }
      const object = createShapeObject(shellId, getNextObjectZIndex(shell.objectIds, current.objects), 'shell');
      nextObjectId = object.id;
      return {
        ...current,
        objects: {
          ...current.objects,
          [object.id]: object,
        },
        shells: {
          ...current.shells,
          [shellId]: {
            ...shell,
            objectIds: [...shell.objectIds, object.id],
            updatedAt: nowIso(),
          },
        },
      };
    });
    if (nextObjectId) {
      setShellSelectionIdsState([nextObjectId]);
    }
  }, [updateProjectFile]);

  const addShellImageObject = useCallback(
    (shellId: string, input: { name: string; dataUrl: string; width: number; height: number; fileSize: number }) => {
      let nextObjectId: string | null = null;
      updateProjectFile((current) => {
        const shell = current.shells[shellId];
        if (!shell) {
          return current;
        }
        const asset = createAssetEntity(input);
        const object = createImageObject(shellId, asset.id, getNextObjectZIndex(shell.objectIds, current.objects), 'shell');
        nextObjectId = object.id;
        return {
          ...current,
          assets: {
            ...current.assets,
            [asset.id]: asset,
          },
          objects: {
            ...current.objects,
            [object.id]: object,
          },
          project: {
            ...current.project,
            assetOrder: [...current.project.assetOrder, asset.id],
            updatedAt: nowIso(),
          },
          shells: {
            ...current.shells,
            [shellId]: {
              ...shell,
              objectIds: [...shell.objectIds, object.id],
              updatedAt: nowIso(),
            },
          },
        };
      });
      if (nextObjectId) {
        setShellSelectionIdsState([nextObjectId]);
      }
    },
    [updateProjectFile],
  );

  const updateObject = useCallback(
    (objectId: string, updater: (object: SceneObject) => SceneObject) => {
      updateProjectFile((current) => {
        const object = current.objects[objectId];
        if (!object) {
          return current;
        }
        const updatedObject = updater(object);
        if (JSON.stringify(updatedObject) === JSON.stringify(object)) {
          return current;
        }
        const nextObject = {
          ...updatedObject,
          updatedAt: nowIso(),
        };
        return {
          ...current,
          objects: {
            ...current.objects,
            [objectId]: nextObject,
          },
        };
      });
    },
    [updateProjectFile],
  );

  const updateObjectTransient = useCallback(
    (objectId: string, updater: (object: SceneObject) => SceneObject) => {
      updateProjectFileTransient((current) => {
        const object = current.objects[objectId];
        if (!object) {
          return current;
        }
        const updatedObject = updater(object);
        if (JSON.stringify(updatedObject) === JSON.stringify(object)) {
          return current;
        }
        return {
          ...current,
          objects: {
            ...current.objects,
            [objectId]: updatedObject,
          },
        };
      });
    },
    [updateProjectFileTransient],
  );

  const deleteSelectedObjects = useCallback(() => {
    if (!selection.selectedSlideId || selection.selectedObjectIds.length === 0) {
      return;
    }

    const slideId = selection.selectedSlideId;
    let deletedIds: string[] = [];
    updateProjectFile((current) => {
      const slide = current.slides[slideId];
      if (!slide) {
        return current;
      }
      const selectedIds = selection.selectedObjectIds.filter((objectId) => {
        const object = current.objects[objectId];
        return Boolean(object && object.ownerType === 'slide' && object.ownerId === slideId);
      });
      if (selectedIds.length === 0) {
        return current;
      }
      deletedIds = selectedIds;
      const nextObjects = { ...current.objects };
      selectedIds.forEach((objectId) => {
        delete nextObjects[objectId];
      });
      const normalizedObjects = collapseInvalidGroups(slide, nextObjects);
      return rebalanceSlideZOrder(
        {
          ...current,
          objects: normalizedObjects,
          slides: {
            ...current.slides,
            [slideId]: {
              ...slide,
              objectIds: slide.objectIds.filter((objectId) => !selectedIds.includes(objectId)),
              updatedAt: nowIso(),
            },
          },
        },
        slideId,
      );
    });
    if (deletedIds.length > 0) {
      setSelectedObjectIds(slideId, selection.selectedObjectIds.filter((objectId) => !deletedIds.includes(objectId)));
    }
  }, [selection.selectedObjectIds, selection.selectedSlideId, setSelectedObjectIds, updateProjectFile]);

  const duplicateSelectedObjects = useCallback(() => {
    if (!selection.selectedSlideId || selection.selectedObjectIds.length === 0) {
      return;
    }

    const slideId = selection.selectedSlideId;
    let duplicatedIds: string[] = [];
    updateProjectFile((current) => {
      const slide = current.slides[slideId];
      if (!slide) {
        return current;
      }
      const localSelectedIds = selection.selectedObjectIds.filter((objectId) => {
        const object = current.objects[objectId];
        return Boolean(object && object.ownerType === 'slide' && object.ownerId === slideId);
      });
      if (localSelectedIds.length === 0) {
        return current;
      }
      let nextZ = getNextSlideZIndex(slide, current.objects);
      const nextGroupIds = new Map<string, string>();
      const duplicates = localSelectedIds
        .map((objectId) => current.objects[objectId])
        .filter((object): object is SceneObject => Boolean(object))
        .map((object) => {
          const duplicate = duplicateObject(object);
          const sourceGroupId = getObjectGroupId(object);
          if (sourceGroupId) {
            if (!nextGroupIds.has(sourceGroupId)) {
              nextGroupIds.set(sourceGroupId, `group_${duplicate.id}`);
            }
            const mappedGroupId = nextGroupIds.get(sourceGroupId) ?? null;
            Object.assign(duplicate, setObjectGroupId(duplicate, mappedGroupId));
          }
          duplicate.zIndex = nextZ;
          nextZ += 1;
          return duplicate;
        });

      duplicatedIds = duplicates.map((object) => object.id);
      const nextObjects = { ...current.objects };
      duplicates.forEach((object) => {
        nextObjects[object.id] = object;
      });

      return rebalanceSlideZOrder(
        {
          ...current,
          objects: nextObjects,
          slides: {
            ...current.slides,
            [slideId]: {
              ...slide,
              objectIds: [...slide.objectIds, ...duplicatedIds],
              updatedAt: nowIso(),
            },
          },
        },
        slideId,
      );
    });

    if (duplicatedIds.length > 0) {
      setSelectedObjectIds(slideId, duplicatedIds);
    }
  }, [selection.selectedObjectIds, selection.selectedSlideId, setSelectedObjectIds, updateProjectFile]);

  const moveObjectInStack = useCallback(
    (objectId: string, direction: 'forward' | 'backward' | 'front' | 'back') => {
      const slideId = selection.selectedSlideId;
      if (!slideId) {
        return;
      }

      updateProjectFile((current) => {
        const slide = current.slides[slideId];
        if (!slide) {
          return current;
        }

        const ids = [...slide.objectIds].sort((leftId, rightId) => {
          const left = current.objects[leftId];
          const right = current.objects[rightId];
          return (left?.zIndex ?? 0) - (right?.zIndex ?? 0);
        });
        const index = ids.indexOf(objectId);
        if (index < 0) {
          return current;
        }

        const nextIds = [...ids];
        if (direction === 'forward' && index < nextIds.length - 1) {
          [nextIds[index], nextIds[index + 1]] = [nextIds[index + 1], nextIds[index]];
        } else if (direction === 'backward' && index > 0) {
          [nextIds[index - 1], nextIds[index]] = [nextIds[index], nextIds[index - 1]];
        } else if (direction === 'front') {
          const [item] = nextIds.splice(index, 1);
          nextIds.push(item);
        } else if (direction === 'back') {
          const [item] = nextIds.splice(index, 1);
          nextIds.unshift(item);
        }

        return rebalanceSlideZOrder(
          {
            ...current,
            slides: {
              ...current.slides,
              [slideId]: {
                ...slide,
                objectIds: nextIds,
                updatedAt: nowIso(),
              },
            },
          },
          slideId,
        );
      });
    },
    [selection.selectedSlideId, updateProjectFile],
  );


  const deleteSelectedShellObjects = useCallback(() => {
    const shellId = uiPreferences.selectedShellId;
    if (!shellId || shellSelectionIds.length === 0) {
      return;
    }

    const selectedIds = [...shellSelectionIds];
    updateProjectFile((current) => {
      const shell = current.shells[shellId];
      if (!shell) {
        return current;
      }
      const nextObjects = { ...current.objects };
      selectedIds.forEach((objectId) => {
        delete nextObjects[objectId];
      });
      return rebalanceShellZOrder(
        {
          ...current,
          objects: nextObjects,
          shells: {
            ...current.shells,
            [shellId]: {
              ...shell,
              objectIds: shell.objectIds.filter((objectId) => !selectedIds.includes(objectId)),
              updatedAt: nowIso(),
            },
          },
        },
        shellId,
      );
    });
    setShellSelectionIdsState([]);
  }, [shellSelectionIds, uiPreferences.selectedShellId, updateProjectFile]);

  const duplicateSelectedShellObjects = useCallback(() => {
    const shellId = uiPreferences.selectedShellId;
    if (!shellId || shellSelectionIds.length === 0) {
      return;
    }

    let duplicatedIds: string[] = [];
    updateProjectFile((current) => {
      const shell = current.shells[shellId];
      if (!shell) {
        return current;
      }
      let nextZ = getNextObjectZIndex(shell.objectIds, current.objects);
      const duplicates = shellSelectionIds
        .map((objectId) => current.objects[objectId])
        .filter((object): object is SceneObject => Boolean(object))
        .map((object) => {
          const duplicate = duplicateObject(object);
          duplicate.ownerType = 'shell';
          duplicate.ownerId = shellId;
          duplicate.zIndex = nextZ;
          nextZ += 1;
          return duplicate;
        });
      duplicatedIds = duplicates.map((object) => object.id);
      const nextObjects = { ...current.objects };
      duplicates.forEach((object) => {
        nextObjects[object.id] = object;
      });
      return rebalanceShellZOrder(
        {
          ...current,
          objects: nextObjects,
          shells: {
            ...current.shells,
            [shellId]: {
              ...shell,
              objectIds: [...shell.objectIds, ...duplicatedIds],
              updatedAt: nowIso(),
            },
          },
        },
        shellId,
      );
    });
    if (duplicatedIds.length > 0) {
      setShellSelectionIdsState(duplicatedIds);
    }
  }, [shellSelectionIds, uiPreferences.selectedShellId, updateProjectFile]);

  const moveShellObjectInStack = useCallback(
    (objectId: string, direction: 'forward' | 'backward' | 'front' | 'back') => {
      const shellId = uiPreferences.selectedShellId;
      if (!shellId) {
        return;
      }
      updateProjectFile((current) => {
        const shell = current.shells[shellId];
        if (!shell) {
          return current;
        }
        const ids = [...shell.objectIds].sort((leftId, rightId) => {
          const left = current.objects[leftId];
          const right = current.objects[rightId];
          return (left?.zIndex ?? 0) - (right?.zIndex ?? 0);
        });
        const index = ids.indexOf(objectId);
        if (index < 0) {
          return current;
        }
        const nextIds = [...ids];
        if (direction === 'forward' && index < nextIds.length - 1) {
          [nextIds[index], nextIds[index + 1]] = [nextIds[index + 1], nextIds[index]];
        } else if (direction === 'backward' && index > 0) {
          [nextIds[index - 1], nextIds[index]] = [nextIds[index], nextIds[index - 1]];
        } else if (direction === 'front') {
          const [item] = nextIds.splice(index, 1);
          nextIds.push(item);
        } else if (direction === 'back') {
          const [item] = nextIds.splice(index, 1);
          nextIds.unshift(item);
        }
        return rebalanceShellZOrder(
          {
            ...current,
            shells: {
              ...current.shells,
              [shellId]: {
                ...shell,
                objectIds: nextIds,
                updatedAt: nowIso(),
              },
            },
          },
          shellId,
        );
      });
    },
    [uiPreferences.selectedShellId, updateProjectFile],
  );

  const createShell = useCallback(() => {
    let nextShellId: string | null = null;
    updateProjectFile((current) => {
      const slideSizeId = current.project.defaultSlideSizeId;
      const timestamp = nowIso();
      const shellId = createStableId('shell_');
      nextShellId = shellId;
      const shell = {
        id: shellId,
        name: `Shell ${current.project.shellOrder.length + 1}`,
        slideSizeId,
        objectIds: [],
        regions: [
          {
            id: createStableId('region_'),
            name: 'Main Content',
            x: 96,
            y: 88,
            width: 1088,
            height: 544,
            role: 'content',
            acceptsObjectTypes: ['text', 'image', 'shape'],
            locked: false,
          },
        ],
        rules: {
          allowLocalOverrides: true,
          allowHideShellObjects: true,
        },
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      return {
        ...current,
        project: {
          ...current.project,
          shellOrder: [...current.project.shellOrder, shellId],
          defaultShellId: current.project.defaultShellId ?? shellId,
          updatedAt: nowIso(),
        },
        shells: {
          ...current.shells,
          [shellId]: shell,
        },
      };
    });
    if (nextShellId) {
      setUiPreferences((current) => ({ ...current, selectedShellId: nextShellId, activeWorkspace: 'shells' }));
      setShellSelectionIdsState([]);
    }
  }, [updateProjectFile]);

  const duplicateShell = useCallback((shellId: string) => {
    let nextShellId: string | null = null;
    updateProjectFile((current) => {
      const shell = current.shells[shellId];
      if (!shell) {
        return current;
      }
      const duplicatedShellId = createStableId('shell_');
      nextShellId = duplicatedShellId;
      const duplicatedObjectIds: string[] = [];
      const nextObjects = { ...current.objects };
      shell.objectIds.forEach((objectId) => {
        const object = current.objects[objectId];
        if (!object) {
          return;
        }
        const duplicate = duplicateObject(object);
        duplicate.ownerType = 'shell';
        duplicate.ownerId = duplicatedShellId;
        duplicatedObjectIds.push(duplicate.id);
        nextObjects[duplicate.id] = duplicate;
      });
      const duplicatedShell = {
        ...shell,
        id: duplicatedShellId,
        name: `${shell.name} Copy`,
        objectIds: duplicatedObjectIds,
        regions: shell.regions.map((region) => ({ ...region, id: createStableId('region_') })),
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      return {
        ...current,
        objects: nextObjects,
        project: {
          ...current.project,
          shellOrder: [...current.project.shellOrder, duplicatedShellId],
          updatedAt: nowIso(),
        },
        shells: {
          ...current.shells,
          [duplicatedShellId]: duplicatedShell,
        },
      };
    });
    if (nextShellId) {
      setUiPreferences((current) => ({ ...current, selectedShellId: nextShellId }));
      setShellSelectionIdsState([]);
    }
  }, [updateProjectFile]);

  const renameShell = useCallback((shellId: string, name: string) => {
    updateProjectFile((current) => {
      const shell = current.shells[shellId];
      if (!shell) {
        return current;
      }
      return {
        ...current,
        shells: {
          ...current.shells,
          [shellId]: {
            ...shell,
            name,
            updatedAt: nowIso(),
          },
        },
      };
    });
  }, [updateProjectFile]);

  const deleteShell = useCallback((shellId: string) => {
    updateProjectFile((current) => {
      const shell = current.shells[shellId];
      if (!shell || current.project.shellOrder.length <= 1) {
        return current;
      }
      const nextShells = { ...current.shells };
      delete nextShells[shellId];
      const nextObjects = { ...current.objects };
      shell.objectIds.forEach((objectId) => {
        delete nextObjects[objectId];
      });
      const fallbackShellId = current.project.shellOrder.find((id) => id !== shellId) ?? null;
      const nextSlides = Object.fromEntries(Object.entries(current.slides).map(([slideId, slide]) => [slideId, {
        ...slide,
        shellId: slide.shellId === shellId ? fallbackShellId : slide.shellId,
        localOverrides: Object.fromEntries(Object.entries(slide.localOverrides ?? {}).filter(([key]) => key !== shellId)),
      }]));
      return {
        ...current,
        objects: nextObjects,
        slides: nextSlides,
        shells: nextShells,
        project: {
          ...current.project,
          shellOrder: current.project.shellOrder.filter((id) => id !== shellId),
          defaultShellId: current.project.defaultShellId === shellId ? (fallbackShellId ?? undefined) : current.project.defaultShellId,
          updatedAt: nowIso(),
        },
      };
    });
    setUiPreferences((current) => ({
      ...current,
      selectedShellId: current.selectedShellId === shellId ? null : current.selectedShellId,
    }));
    setShellSelectionIdsState([]);
  }, [updateProjectFile]);

  const applyShellToSlide = useCallback((slideId: string, shellId: string | null) => {
    updateProjectFile((current) => {
      const slide = current.slides[slideId];
      if (!slide) {
        return current;
      }
      return {
        ...current,
        slides: {
          ...current.slides,
          [slideId]: {
            ...slide,
            shellId,
            updatedAt: nowIso(),
          },
        },
      };
    });
  }, [updateProjectFile]);

  const addShellRegion = useCallback((shellId: string) => {
    updateProjectFile((current) => {
      const shell = current.shells[shellId];
      if (!shell) {
        return current;
      }
      return {
        ...current,
        shells: {
          ...current.shells,
          [shellId]: {
            ...shell,
            regions: [
              ...shell.regions,
              {
                id: createStableId('region_'),
                name: `Region ${shell.regions.length + 1}`,
                x: 120,
                y: 120,
                width: 320,
                height: 180,
                role: 'content',
                acceptsObjectTypes: ['text', 'image', 'shape'],
                locked: false,
              },
            ],
            updatedAt: nowIso(),
          },
        },
      };
    });
  }, [updateProjectFile]);

  const updateShellRegion = useCallback((shellId: string, regionId: string, updater: (region: any) => any) => {
    updateProjectFile((current) => {
      const shell = current.shells[shellId];
      if (!shell) {
        return current;
      }
      return {
        ...current,
        shells: {
          ...current.shells,
          [shellId]: {
            ...shell,
            regions: shell.regions.map((region) => (region.id === regionId ? updater(region) : region)),
            updatedAt: nowIso(),
          },
        },
      };
    });
  }, [updateProjectFile]);

  const deleteShellRegion = useCallback((shellId: string, regionId: string) => {
    updateProjectFile((current) => {
      const shell = current.shells[shellId];
      if (!shell || shell.regions.length <= 1) {
        return current;
      }
      return {
        ...current,
        shells: {
          ...current.shells,
          [shellId]: {
            ...shell,
            regions: shell.regions.filter((region) => region.id !== regionId),
            updatedAt: nowIso(),
          },
        },
      };
    });
  }, [updateProjectFile]);

  const toggleShellObjectHiddenOnSlide = useCallback((slideId: string, shellId: string, objectId: string) => {
    updateProjectFile((current) => {
      const slide = current.slides[slideId];
      const shell = current.shells[shellId];
      if (!slide || !shell) {
        return current;
      }
      const overrideBucket = (slide.localOverrides?.[shellId] as { hiddenObjectIds?: string[]; styleOverrides?: Array<Record<string, unknown>> } | undefined) ?? { hiddenObjectIds: [], styleOverrides: [] };
      const hiddenIds = new Set(overrideBucket.hiddenObjectIds ?? []);
      if (hiddenIds.has(objectId)) {
        hiddenIds.delete(objectId);
      } else {
        hiddenIds.add(objectId);
      }
      return {
        ...current,
        slides: {
          ...current.slides,
          [slideId]: {
            ...slide,
            localOverrides: {
              ...slide.localOverrides,
              [shellId]: {
                ...overrideBucket,
                hiddenObjectIds: Array.from(hiddenIds),
              },
            },
            updatedAt: nowIso(),
          },
        },
      };
    });
  }, [updateProjectFile]);

  const toggleObjectLock = useCallback(
    (objectId: string) => {
      updateObject(objectId, (object) => ({
        ...object,
        locked: !object.locked,
      }));
    },
    [updateObject],
  );

  const setThemeEditorGroup = useCallback((group: TokenGroupKey) => {
    setUiPreferences((current) => ({
      ...current,
      activeThemeTokenGroup: group,
      selectedThemeTokenId: projectFile?.themes[projectFile.project.activeThemeId]?.tokens[group][0]?.id ?? current.selectedThemeTokenId,
    }));
  }, [projectFile]);

  const setSelectedThemeTokenId = useCallback((tokenId: string | null) => {
    setUiPreferences((current) => ({
      ...current,
      selectedThemeTokenId: tokenId,
    }));
  }, []);

  const updateThemeToken = useCallback((themeId: string, tokenId: string, updater: (token: TokenEntity) => TokenEntity) => {
    updateProjectFile((current) => {
      const theme = current.themes[themeId];
      if (!theme) {
        return current;
      }

      const nextTokens = Object.fromEntries(
        Object.entries(theme.tokens).map(([group, tokens]) => [
          group,
          tokens.map((token) => (token.id === tokenId ? { ...updater(token), id: token.id, group: token.group } : token)),
        ]),
      ) as typeof theme.tokens;

      return {
        ...current,
        themes: {
          ...current.themes,
          [themeId]: {
            ...theme,
            tokens: nextTokens,
            updatedAt: nowIso(),
          },
        },
      };
    });
  }, [updateProjectFile]);

  const addThemeToken = useCallback((themeId: string, group: TokenGroupKey) => {
    let createdTokenId: string | null = null;
    updateProjectFile((current) => {
      const theme = current.themes[themeId];
      if (!theme) {
        return current;
      }
      const nextToken = createTokenDraft(group, theme.tokens[group].length + 1);
      createdTokenId = nextToken.id;
      return {
        ...current,
        themes: {
          ...current.themes,
          [themeId]: {
            ...theme,
            tokens: {
              ...theme.tokens,
              [group]: [...theme.tokens[group], nextToken],
            },
            updatedAt: nowIso(),
          },
        },
      };
    });
    if (createdTokenId) {
      setUiPreferences((current) => ({
        ...current,
        activeThemeTokenGroup: group,
        selectedThemeTokenId: createdTokenId,
      }));
    }
  }, [updateProjectFile]);

  const setActiveTheme = useCallback((themeId: string) => {
    updateProjectFile((current) => {
      if (!current.themes[themeId]) {
        return current;
      }
      return {
        ...current,
        project: {
          ...current.project,
          activeThemeId: themeId,
          updatedAt: nowIso(),
        },
      };
    });
    setUiPreferences((current) => ({
      ...current,
      selectedThemeTokenId: projectFile?.themes[themeId]?.tokens[current.activeThemeTokenGroup][0]?.id ?? current.selectedThemeTokenId,
    }));
  }, [projectFile, updateProjectFile]);

  const duplicateActiveTheme = useCallback(() => {
    updateProjectFile((current) => {
      const activeTheme = current.themes[current.project.activeThemeId];
      if (!activeTheme) {
        return current;
      }
      const nextThemeId = createStableId('theme_');
      const duplicatedTheme = {
        ...activeTheme,
        id: nextThemeId,
        name: `${activeTheme.name} Copy`,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      return {
        ...current,
        project: {
          ...current.project,
          activeThemeId: duplicatedTheme.id,
          updatedAt: nowIso(),
        },
        themes: {
          ...current.themes,
          [duplicatedTheme.id]: duplicatedTheme,
        },
      };
    });
  }, [updateProjectFile]);

  const renameTheme = useCallback((themeId: string, name: string) => {
    updateProjectFile((current) => {
      const theme = current.themes[themeId];
      if (!theme) {
        return current;
      }
      return {
        ...current,
        themes: {
          ...current.themes,
          [themeId]: {
            ...theme,
            name,
            updatedAt: nowIso(),
          },
        },
      };
    });
  }, [updateProjectFile]);

  const bindTokenToObject = useCallback((objectId: string, binding: string, tokenId: string | null) => {
    updateProjectFile((current) => {
      const object = current.objects[objectId];
      if (!object) {
        return current;
      }
      const theme = getActiveTheme(current);
      return {
        ...current,
        objects: {
          ...current.objects,
          [objectId]: {
            ...applyTokenBindingToObject(object, theme, binding, tokenId),
            updatedAt: nowIso(),
          },
        },
      };
    });
  }, [updateProjectFile]);

  const setSlideBackgroundToken = useCallback((slideId: string, tokenId: string) => {
    updateProjectFile((current) => {
      const slide = current.slides[slideId];
      if (!slide) {
        return current;
      }
      return {
        ...current,
        slides: {
          ...current.slides,
          [slideId]: {
            ...slide,
            background: {
              mode: 'token',
              surfaceToken: tokenId,
            },
            updatedAt: nowIso(),
          },
        },
      };
    });
  }, [updateProjectFile]);

  const closeProject = useCallback(() => {
    projectFileRef.current = null;
    transientProjectBaseRef.current = null;
    setAutosaveRevision(0);
    setUndoStack([]);
    setRedoStack([]);
    setProjectFileState(null);
    setSelection(createEmptySelectionState());
    setShellSelectionIdsState([]);
    clearPersistedActiveProject();
  }, []);

  const canUndo = undoStack.length > 0;
  const canRedo = redoStack.length > 0;

  const value = useMemo<AppContextValue>(
    () => ({
      projectFile,
      uiPreferences,
      canUndo,
      canRedo,
      recents,
      selection,
      saveState,
      saveNow,
      undo,
      redo,
      setProjectFile,
      updateProjectFile,
      updateProjectFileTransient,
      commitProjectFileTransaction,
      openProjectFile,
      openProjectFromRecent,
      updateUiPreferences,
      setActiveWorkspace,
      setSelectedSlideId,
      createSlide,
      renameSlide,
      moveSlide,
      deleteSlide,
      duplicateSlide,
      duplicateSlideAsVariant,
      setPreferredVariant,
      setSelectedObjectIds,
      clearObjectSelection,
      setSelectedShellId,
      shellSelectionIds,
      setSelectedShellObjectIds,
      clearShellObjectSelection,
      addTextObject,
      addShapeObject,
      addImageObject,
      addShellTextObject,
      addShellShapeObject,
      addShellImageObject,
      updateObject,
      updateObjectTransient,
      deleteSelectedObjects,
      duplicateSelectedObjects,
      moveObjectInStack,
      deleteSelectedShellObjects,
      duplicateSelectedShellObjects,
      moveShellObjectInStack,
      toggleObjectLock,
      createShell,
      duplicateShell,
      renameShell,
      deleteShell,
      applyShellToSlide,
      addShellRegion,
      updateShellRegion,
      deleteShellRegion,
      toggleShellObjectHiddenOnSlide,
      setThemeEditorGroup,
      setSelectedThemeTokenId,
      updateThemeToken,
      addThemeToken,
      setActiveTheme,
      duplicateActiveTheme,
      renameTheme,
      bindTokenToObject,
      setSlideBackgroundToken,
      closeProject,
    }),
    [
      addImageObject,
      addShapeObject,
      addTextObject,
      addShellImageObject,
      addShellShapeObject,
      addShellTextObject,
      addThemeToken,
      applyShellToSlide,
      bindTokenToObject,
      clearObjectSelection,
      clearShellObjectSelection,
      closeProject,
      createSlide,
      createShell,
      deleteSelectedObjects,
      deleteSlide,
      deleteSelectedShellObjects,
      deleteShell,
      duplicateActiveTheme,
      duplicateSelectedObjects,
      duplicateSelectedShellObjects,
      duplicateSlide,
      duplicateSlideAsVariant,
      duplicateShell,
      moveObjectInStack,
      moveSlide,
      moveShellObjectInStack,
      openProjectFile,
      openProjectFromRecent,
      projectFile,
      recents,
      renameShell,
      renameSlide,
      renameTheme,
      saveNow,
      saveState,
      canUndo,
      canRedo,
      selection,
      setActiveTheme,
      setPreferredVariant,
      setActiveWorkspace,
      setProjectFile,
      updateProjectFileTransient,
      commitProjectFileTransaction,
      setSelectedObjectIds,
      setSelectedShellId,
      setSelectedShellObjectIds,
      setSelectedSlideId,
      setSelectedThemeTokenId,
      setSlideBackgroundToken,
      setThemeEditorGroup,
      shellSelectionIds,
      toggleObjectLock,
      toggleShellObjectHiddenOnSlide,
      uiPreferences,
      updateObject,
      updateObjectTransient,
      updateProjectFile,
      updateShellRegion,
      updateThemeToken,
      updateUiPreferences,
      addShellRegion,
      deleteShellRegion,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppState() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useAppState must be used inside AppProvider.');
  }
  return context;
}
