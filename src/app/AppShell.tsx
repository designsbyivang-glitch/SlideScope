import { useEffect, useMemo, useRef, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { WORKSPACE_LABELS } from '../domain/defaults';
import { getGroupMemberIds, getObjectGroupId } from '../domain/object-groups';
import { formatTimestamp } from '../lib/date';
import { SlidesInspectorPane } from '../features/slides/slide-inspector';
import { ThemeInspectorPane } from '../features/theme/theme-inspector';
import { ThemeWorkspace } from '../features/theme/theme-workspace';
import { ThemeLeftPane } from '../features/theme/theme-left-pane';
import { ShellInspectorPane } from '../features/shells/shell-inspector';
import { CompareLeftPane, CompareRightPane } from '../features/compare/compare-workspace';
import { ExportLeftPane, ExportRightPane } from '../features/export/export-workspace';
import { DiagnosticsLeftPane, DiagnosticsRightPane, DiagnosticsWorkspace } from '../features/diagnostics/diagnostics-workspace';
import { downloadProjectFile } from '../persistence/storage';
import { useAppState } from '../state/app-context';
import {
  buildPaneCollapsePreferences,
  buildPaneResizePreferences,
  getSafePaneWidth,
  getWorkspacePaneCollapsedState,
} from '../state/ui-preferences-state';
import type { SceneObject, WorkspaceKey } from '../domain/schema';
import {
  ExportWorkspace,
  OverviewWorkspace,
  ShellsWorkspace,
  SlidesWorkspace,
} from '../features/workspaces/workspaces';
import { CompareWorkspace } from '../features/compare/compare-workspace';
import { WORKSPACE_SHELL_CONTRACTS } from '../features/workspaces/workspace-contracts';

const WORKSPACE_ORDER: WorkspaceKey[] = [
  'overview',
  'slides',
  'shells',
  'theme',
  'compare',
  'diagnostics',
  'export',
];


const RAIL_LABELS: Record<WorkspaceKey, string> = {
  overview: 'Home',
  slides: 'Slides',
  shells: 'Shells',
  theme: 'Theme',
  compare: 'Compare',
  diagnostics: 'Checks',
  export: 'Export',
};

function PaneResizer({ side, controlsId }: { side: 'left' | 'right'; controlsId: string }) {
  const { uiPreferences, updateUiPreferences } = useAppState();
  const draggingRef = useRef(false);
  const min = side === 'left' ? 220 : 320;
  const max = side === 'left' ? 320 : 420;
  const currentWidth = getSafePaneWidth(uiPreferences, side);

  function applyWidth(nextWidth: number) {
    updateUiPreferences(buildPaneResizePreferences(uiPreferences, side, uiPreferences.activeWorkspace, nextWidth));
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    draggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);

    const startX = event.clientX;
    const startWidth = currentWidth;

    const handlePointerMove = (moveEvent: PointerEvent) => {
      if (!draggingRef.current) {
        return;
      }

      const delta = moveEvent.clientX - startX;
      const raw = side === 'left' ? startWidth + delta : startWidth - delta;
      const width = Math.max(min, Math.min(max, raw));

      applyWidth(width);
    };

    const handlePointerUp = () => {
      draggingRef.current = false;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    let nextWidth: number | null = null;

    switch (event.key) {
      case 'ArrowLeft':
        nextWidth = currentWidth + (side === 'left' ? -16 : 16);
        break;
      case 'ArrowRight':
        nextWidth = currentWidth + (side === 'left' ? 16 : -16);
        break;
      case 'PageDown':
        nextWidth = currentWidth - 32;
        break;
      case 'PageUp':
        nextWidth = currentWidth + 32;
        break;
      case 'Home':
        nextWidth = min;
        break;
      case 'End':
        nextWidth = max;
        break;
      default:
        return;
    }

    event.preventDefault();
    applyWidth(Math.max(min, Math.min(max, nextWidth)));
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-controls={controlsId}
      aria-label={`Resize ${side} pane`}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={currentWidth}
      aria-valuetext={`${side === 'left' ? 'Left' : 'Right'} pane width ${currentWidth} pixels`}
      className={`pane-resizer pane-resizer--${side}`}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      tabIndex={0}
      title={`Resize ${side} pane`}
    />
  );
}

function describeObject(object: SceneObject): string {
  if (object.type === 'text') {
    return `${object.width} × ${object.height} text box`;
  }
  if (object.type === 'image') {
    return `${object.width} × ${object.height} image frame`;
  }
  const groupLabel = getObjectGroupId(object) ? ' · grouped' : '';
  return `${object.width} × ${object.height} surface${groupLabel}`;
}

function LeftPaneContent() {
  const { projectFile, uiPreferences, selection, setSelectedObjectIds, setSelectedSlideId, createSlide, moveSlide, deleteSlide, duplicateSlide, duplicateSlideAsVariant, setPreferredVariant, setSelectedShellId, shellSelectionIds, setSelectedShellObjectIds, createShell, duplicateShell, deleteShell } = useAppState();
  const workspace = uiPreferences.activeWorkspace;
  if (!projectFile) {
    return null;
  }

  const selectedSlide = selection.selectedSlideId ? projectFile.slides[selection.selectedSlideId] : null;

  switch (workspace) {
    case 'overview':
      return (
        <div className="pane-stack">
          <div className="pane-section">
            <h3>Project summary</h3>
            <p>{projectFile.project.description || 'No project description yet.'}</p>
          </div>
        </div>
      );
    case 'slides': {
      const selectedVariantGroup = selectedSlide?.variantGroupId ? projectFile.variantGroups[selectedSlide.variantGroupId] : null;
      return (
        <div className="pane-stack">
          <div className="pane-section">
            <div className="pane-section__header-row">
              <h3>Slides</h3>
              <span className="eyebrow-count">{projectFile.project.slideOrder.length}</span>
            </div>
            <div className="button-row button-row--wrap">
              <button type="button" className="button button--secondary button--tiny" onClick={createSlide}>New slide</button>
              {selectedSlide ? <button type="button" className="button button--secondary button--tiny" onClick={() => duplicateSlide(selectedSlide.id)}>Duplicate</button> : null}
              {selectedSlide ? <button type="button" className="button button--secondary button--tiny" onClick={() => duplicateSlideAsVariant(selectedSlide.id)}>As variant</button> : null}
              {selectedSlide ? <button type="button" className="button button--secondary button--tiny" onClick={() => moveSlide(selectedSlide.id, 'up')}>Move up</button> : null}
              {selectedSlide ? <button type="button" className="button button--secondary button--tiny" onClick={() => moveSlide(selectedSlide.id, 'down')}>Move down</button> : null}
              {selectedSlide ? <button type="button" className="button button--danger button--tiny" onClick={() => deleteSlide(selectedSlide.id)} disabled={projectFile.project.slideOrder.length <= 1}>Delete</button> : null}
            </div>
            <div className="list-stack">
              {projectFile.project.slideOrder.map((slideId, index) => {
                const slide = projectFile.slides[slideId];
                const active = selection.selectedSlideId === slideId;
                const variantGroup = slide.variantGroupId ? projectFile.variantGroups[slide.variantGroupId] : null;
                const isPreferred = Boolean(variantGroup?.preferredSlideId === slide.id);
                return (
                  <button
                    key={slide.id}
                    className={`list-card ${active ? 'list-card--active' : ''}`}
                    onClick={() => setSelectedSlideId(slide.id)}
                    type="button"
                  >
                    <span className="list-card__eyebrow">Slide {index + 1}</span>
                    <strong>{slide.name}</strong>
                    <span>
                      {slide.objectIds.length} local objects
                      {variantGroup ? ` · ${variantGroup.slideIds.length} variants` : ''}
                      {isPreferred ? ' · preferred' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pane-section">
            <div className="pane-section__header-row">
              <h3>Objects</h3>
              <span className="eyebrow-count">{selectedSlide?.objectIds.length ?? 0}</span>
            </div>
            {selectedSlide ? (
              <div className="list-stack">
                {selectedSlide.objectIds.map((objectId) => {
                  const object = projectFile.objects[objectId];
                  if (!object) {
                    return null;
                  }
                  const active = selection.selectedObjectIds.includes(object.id);
                  return (
                    <button
                      key={object.id}
                      className={`list-card ${active ? 'list-card--active' : ''}`}
                      onClick={() => setSelectedObjectIds(selectedSlide.id, getGroupMemberIds(selectedSlide, projectFile.objects, object.id))}
                      type="button"
                    >
                      <span className="list-card__eyebrow">{object.type}</span>
                      <strong>{object.name}</strong>
                      <span>{describeObject(object)}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p>No slide selected.</p>
            )}
          </div>

          <div className="pane-section">
            <div className="pane-section__header-row">
              <h3>Variant groups</h3>
              <span className="eyebrow-count">{projectFile.project.variantGroupOrder.length}</span>
            </div>
            {projectFile.project.variantGroupOrder.length > 0 ? (
              <div className="list-stack">
                {projectFile.project.variantGroupOrder.map((groupId) => {
                  const group = projectFile.variantGroups[groupId];
                  if (!group) {
                    return null;
                  }
                  return (
                    <div key={group.id} className={`list-card list-card--group ${selectedVariantGroup?.id === group.id ? 'list-card--active' : ''}`}>
                      <span className="list-card__eyebrow">Variant group</span>
                      <strong>{group.name}</strong>
                      <span>{group.slideIds.length} slides</span>
                      <div className="variant-list">
                        {group.slideIds.map((slideId) => {
                          const groupedSlide = projectFile.slides[slideId];
                          if (!groupedSlide) {
                            return null;
                          }
                          const preferred = group.preferredSlideId === groupedSlide.id;
                          return (
                            <div key={groupedSlide.id} className="variant-list__row">
                              <button type="button" className={`variant-list__slide ${selection.selectedSlideId === groupedSlide.id ? 'variant-list__slide--active' : ''}`} onClick={() => setSelectedSlideId(groupedSlide.id)}>
                                <span>{groupedSlide.name}</span>
                                {preferred ? <strong>Preferred</strong> : null}
                              </button>
                              {!preferred ? (
                                <button type="button" className="button button--secondary button--tiny" onClick={() => setPreferredVariant(group.id, groupedSlide.id)}>
                                  Make preferred
                                </button>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p>No variant groups yet. Duplicate a slide as a variant to start structured comparison.</p>
            )}
          </div>
        </div>
      );
    }
    case 'shells': {
      const selectedShellId = uiPreferences.selectedShellId ?? projectFile.project.defaultShellId ?? projectFile.project.shellOrder[0] ?? null;
      const selectedShell = selectedShellId ? projectFile.shells[selectedShellId] : null;
      return (
        <div className="pane-stack">
          <div className="pane-section">
            <div className="pane-section__header-row">
              <h3>Shells</h3>
              <span className="eyebrow-count">{projectFile.project.shellOrder.length}</span>
            </div>
            <div className="button-row button-row--wrap">
              <button type="button" className="button button--secondary button--tiny" onClick={createShell}>New shell</button>
              {selectedShell ? <button type="button" className="button button--secondary button--tiny" onClick={() => duplicateShell(selectedShell.id)}>Duplicate</button> : null}
              {selectedShell ? <button type="button" className="button button--danger button--tiny" onClick={() => deleteShell(selectedShell.id)}>Delete</button> : null}
            </div>
            <div className="list-stack">
              {projectFile.project.shellOrder.map((shellId) => {
                const shell = projectFile.shells[shellId];
                const active = selectedShellId === shell.id;
                return (
                  <button key={shell.id} className={`list-card ${active ? 'list-card--active' : ''}`} onClick={() => setSelectedShellId(shell.id)} type="button">
                    <span className="list-card__eyebrow">Reusable structure</span>
                    <strong>{shell.name}</strong>
                    <span>{shell.objectIds.length} objects · {shell.regions.length} regions</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="pane-section">
            <div className="pane-section__header-row">
              <h3>Shell objects</h3>
              <span className="eyebrow-count">{selectedShell?.objectIds.length ?? 0}</span>
            </div>
            {selectedShell ? (
              <div className="list-stack">
                {selectedShell.objectIds.map((objectId) => {
                  const object = projectFile.objects[objectId];
                  if (!object) return null;
                  const active = shellSelectionIds.includes(object.id);
                  return (
                    <button key={object.id} className={`list-card ${active ? 'list-card--active' : ''}`} onClick={() => setSelectedShellObjectIds([object.id])} type="button">
                      <span className="list-card__eyebrow">{object.type}</span>
                      <strong>{object.name}</strong>
                      <span>{describeObject(object)}</span>
                    </button>
                  );
                })}
              </div>
            ) : <p>No shell selected.</p>}
          </div>
        </div>
      );
    }
    case 'theme':
      return <ThemeLeftPane />;
    case 'diagnostics':
      return <DiagnosticsLeftPane />;
    case 'export':
      return <ExportLeftPane />;
    case 'compare':
      return <CompareLeftPane />;
    default:
      return null;
  }
}

function RightPaneContent() {
  const { projectFile, selection, uiPreferences } = useAppState();
  const workspace = uiPreferences.activeWorkspace;
  if (!projectFile) {
    return null;
  }

  const selectedSlide = selection.selectedSlideId ? projectFile.slides[selection.selectedSlideId] : null;
  const slideSize = selectedSlide ? projectFile.slideSizes[selectedSlide.slideSizeId] : null;
  const selectedObject = selection.selectedObjectIds[0] ? projectFile.objects[selection.selectedObjectIds[0]] : null;

  switch (workspace) {
    case 'slides':
      return <SlidesInspectorPane />;
    case 'shells':
      return <ShellInspectorPane />;
    case 'theme':
      return <ThemeInspectorPane />;
    case 'compare':
      return <CompareRightPane />;
    case 'diagnostics':
      return <DiagnosticsRightPane />;
    case 'export':
      return <ExportRightPane />;
    case 'overview':
    default:
      return (
        <div className="pane-stack">
          <div className="pane-section">
            <h3>Project details</h3>
            <dl className="property-list">
              <div>
                <dt>Created</dt>
                <dd>{formatTimestamp(projectFile.project.createdAt)}</dd>
              </div>
              <div>
                <dt>Updated</dt>
                <dd>{formatTimestamp(projectFile.project.updatedAt)}</dd>
              </div>
              <div>
                <dt>Version</dt>
                <dd>{projectFile.project.appVersion}</dd>
              </div>
            </dl>
          </div>
        </div>
      );
  }
}

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
}

function WorkspaceSurface() {
  const { uiPreferences } = useAppState();

  switch (uiPreferences.activeWorkspace) {
    case 'overview':
      return <OverviewWorkspace />;
    case 'slides':
      return <SlidesWorkspace />;
    case 'shells':
      return <ShellsWorkspace />;
    case 'theme':
      return <ThemeWorkspace />;
    case 'compare':
      return <CompareWorkspace />;
    case 'diagnostics':
      return <DiagnosticsWorkspace />;
    case 'export':
      return <ExportWorkspace />;
    default:
      return null;
  }
}

export function AppShell() {
  const {
    canRedo,
    canUndo,
    clearObjectSelection,
    closeProject,
    projectFile,
    redo,
    saveNow,
    saveState,
    selection,
    setActiveWorkspace,
    uiPreferences,
    undo,
    updateUiPreferences,
  } = useAppState();

  const isLeftPaneCollapsed = getWorkspacePaneCollapsedState(uiPreferences, 'left', uiPreferences.activeWorkspace);
  const isRightPaneCollapsed = getWorkspacePaneCollapsedState(uiPreferences, 'right', uiPreferences.activeWorkspace);
  const safeLeftPaneWidth = getSafePaneWidth(uiPreferences, 'left');
  const safeRightPaneWidth = getSafePaneWidth(uiPreferences, 'right');

  const shellStyle = useMemo(
    () =>
      ({
        '--left-pane-width': `${isLeftPaneCollapsed ? 56 : safeLeftPaneWidth}px`,
        '--right-pane-width': `${isRightPaneCollapsed ? 56 : safeRightPaneWidth}px`,
      }) as CSSProperties,
    [isLeftPaneCollapsed, isRightPaneCollapsed, safeLeftPaneWidth, safeRightPaneWidth],
  );

  const workspaceContract = WORKSPACE_SHELL_CONTRACTS[uiPreferences.activeWorkspace];
  const themeToggleLabel = uiPreferences.themeMode === 'light' ? 'Shell dark mode' : 'Shell light mode';
  const selectedCount = selection.selectedObjectIds.length;
  const contextPaneId = 'app-context-pane';
  const inspectorPaneId = 'app-inspector-pane';
  const centerWorkspaceId = 'app-center-workspace';
  const selectedSlide = projectFile && selection.selectedSlideId ? projectFile.slides[selection.selectedSlideId] : null;
  const selectionSummary = selectedCount > 0
    ? `${selectedCount} object${selectedCount === 1 ? '' : 's'} selected`
    : selectedSlide
      ? `${selectedSlide.name}`
      : 'No active slide';


  const toggleLeftPane = useMemo(
    () => () => {
      const nextCollapsed = !isLeftPaneCollapsed;
      updateUiPreferences(buildPaneCollapsePreferences(uiPreferences, 'left', uiPreferences.activeWorkspace, nextCollapsed));
    },
    [isLeftPaneCollapsed, uiPreferences, updateUiPreferences],
  );

  const toggleRightPane = useMemo(
    () => () => {
      const nextCollapsed = !isRightPaneCollapsed;
      updateUiPreferences(buildPaneCollapsePreferences(uiPreferences, 'right', uiPreferences.activeWorkspace, nextCollapsed));
    },
    [isRightPaneCollapsed, uiPreferences, updateUiPreferences],
  );

  useEffect(() => {
    if (uiPreferences.leftPaneWidth !== safeLeftPaneWidth || uiPreferences.rightPaneWidth !== safeRightPaneWidth) {
      updateUiPreferences({
        leftPaneWidth: safeLeftPaneWidth,
        rightPaneWidth: safeRightPaneWidth,
      });
    }
  }, [safeLeftPaneWidth, safeRightPaneWidth, uiPreferences.leftPaneWidth, uiPreferences.rightPaneWidth, updateUiPreferences]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) {
        return;
      }

      const isPrimaryModifier = event.metaKey || event.ctrlKey;
      if (isPrimaryModifier && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          redo();
        } else {
          undo();
        }
        return;
      }

      if (isPrimaryModifier && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
        return;
      }

      if (event.key === 'Escape' && selection.selectedObjectIds.length > 0) {
        event.preventDefault();
        clearObjectSelection();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [clearObjectSelection, redo, selection.selectedObjectIds.length, undo]);

  if (!projectFile) {
    return null;
  }

  return (
    <div className="app-shell" data-theme={uiPreferences.themeMode} style={shellStyle}>
      <a className="skip-link" href={`#${centerWorkspaceId}`}>
        Skip to workspace
      </a>
      <header className="top-bar">
        <div className="top-bar__identity">
          <div className="brand-mark">S</div>
          <div>
            <strong>SlideScope</strong>
            <span>{projectFile.project.name}</span>
          </div>
        </div>

        <div className="top-bar__center">
          <button type="button" className="top-bar__ghost" onClick={undo} disabled={!canUndo} title="Undo (Ctrl/Cmd+Z)">
            Undo
          </button>
          <button type="button" className="top-bar__ghost" onClick={redo} disabled={!canRedo} title="Redo (Ctrl/Cmd+Shift+Z / Ctrl+Y)">
            Redo
          </button>
          <span className={`save-pill save-pill--${saveState}`}>{saveState === 'saved' ? 'Saved locally' : saveState === 'idle' ? 'Working locally' : saveState}</span>
          <span className="selection-chip" title={selectionSummary}>{selectionSummary}</span>
          {selectedCount > 0 ? (
            <button type="button" className="top-bar__ghost" onClick={clearObjectSelection} title="Clear selection (Esc)">
              Clear selection
            </button>
          ) : null}
        </div>

        <div className="top-bar__actions">
          <button type="button" className="top-bar__ghost" onClick={saveNow}>
            {saveState === 'error' ? 'Retry save' : 'Save'}
          </button>
          <button type="button" className="top-bar__ghost" onClick={() => downloadProjectFile(projectFile)}>
            Download JSON
          </button>
          <button
            type="button"
            className="top-bar__ghost"
            onClick={() => updateUiPreferences({ themeMode: uiPreferences.themeMode === 'light' ? 'dark' : 'light' })}
            title="Toggles workstation chrome only. Slide content stays theme-bound."
          >
            {themeToggleLabel}
          </button>
          <button type="button" className="top-bar__ghost" onClick={() => setActiveWorkspace('export')}>
            Export
          </button>
          <button type="button" className="top-bar__danger" onClick={closeProject}>
            Close project
          </button>
        </div>
      </header>

      <div className="shell-body" data-workspace={uiPreferences.activeWorkspace}>
        <nav className="left-rail" aria-label="Primary workspaces">
          {WORKSPACE_ORDER.map((workspace) => (
            <button
              key={workspace}
              type="button"
              className={`rail-button ${workspace === uiPreferences.activeWorkspace ? 'rail-button--active' : ''}`}
              onClick={() => setActiveWorkspace(workspace)}
              title={WORKSPACE_LABELS[workspace]}
              aria-current={workspace === uiPreferences.activeWorkspace ? 'page' : undefined}
            >
              <span className="rail-button__icon">{WORKSPACE_LABELS[workspace].slice(0, 1)}</span>
              <span className="rail-button__label">{RAIL_LABELS[workspace]}</span>
            </button>
          ))}
        </nav>

        <aside id={contextPaneId} aria-labelledby="app-context-pane-title" className={`context-pane ${isLeftPaneCollapsed ? 'context-pane--collapsed' : ''}`} data-pane-role={workspaceContract.leftPane.role} data-pane-presence={workspaceContract.leftPane.presence} data-empty-state-expectation={workspaceContract.emptyStateExpectation}>
          <div className={`pane-header ${isLeftPaneCollapsed ? 'pane-header--collapsed' : ''}`}>
            {!isLeftPaneCollapsed ? (
              <div>
                <strong id="app-context-pane-title">{WORKSPACE_LABELS[uiPreferences.activeWorkspace]}</strong>
                <span>Context</span>
              </div>
            ) : null}
            <button
              type="button"
              className="pane-header__toggle"
              onClick={toggleLeftPane}
              title={isLeftPaneCollapsed ? `Open ${WORKSPACE_LABELS[uiPreferences.activeWorkspace]} pane` : `Hide ${WORKSPACE_LABELS[uiPreferences.activeWorkspace]} pane`}
              aria-controls={contextPaneId}
              aria-expanded={!isLeftPaneCollapsed}
            >
              {isLeftPaneCollapsed ? '❯' : 'Hide'}
            </button>
          </div>
          {!isLeftPaneCollapsed ? <LeftPaneContent /> : null}
        </aside>

        {!isLeftPaneCollapsed ? <PaneResizer side="left" controlsId={contextPaneId} /> : null}
        {isLeftPaneCollapsed ? (
          <button
            type="button"
            className="pane-reopen-handle pane-reopen-handle--left"
            onClick={toggleLeftPane}
            title={`Open ${WORKSPACE_LABELS[uiPreferences.activeWorkspace]} pane`}
            aria-label={`Open ${WORKSPACE_LABELS[uiPreferences.activeWorkspace]} pane`}
            aria-controls={contextPaneId}
            aria-expanded={false}
          >
            ❯
          </button>
        ) : null}

        <main id={centerWorkspaceId} className="center-workspace" data-pane-role={workspaceContract.center.role} data-pane-presence={workspaceContract.center.presence} data-empty-state-expectation={workspaceContract.emptyStateExpectation} tabIndex={-1}>
          <WorkspaceSurface />
        </main>

        {!isRightPaneCollapsed ? <PaneResizer side="right" controlsId={inspectorPaneId} /> : null}
        {isRightPaneCollapsed ? (
          <button
            type="button"
            className="pane-reopen-handle pane-reopen-handle--right"
            onClick={toggleRightPane}
            title="Open inspector pane"
            aria-label="Open inspector pane"
            aria-controls={inspectorPaneId}
            aria-expanded={false}
          >
            ❮
          </button>
        ) : null}

        <aside id={inspectorPaneId} aria-labelledby="app-inspector-pane-title" className={`inspector-pane ${isRightPaneCollapsed ? 'inspector-pane--collapsed' : ''}`} data-pane-role={workspaceContract.rightPane.role} data-pane-presence={workspaceContract.rightPane.presence} data-empty-state-expectation={workspaceContract.emptyStateExpectation}>
          <div className={`pane-header ${isRightPaneCollapsed ? 'pane-header--collapsed' : ''}`}>
            {!isRightPaneCollapsed ? (
              <div>
                <strong id="app-inspector-pane-title">Inspector</strong>
                <span>Contextual controls</span>
              </div>
            ) : null}
            <button
              type="button"
              className="pane-header__toggle"
              onClick={toggleRightPane}
              title={isRightPaneCollapsed ? 'Open inspector pane' : 'Hide inspector pane'}
              aria-controls={inspectorPaneId}
              aria-expanded={!isRightPaneCollapsed}
            >
              {isRightPaneCollapsed ? '❮' : 'Hide'}
            </button>
          </div>
          {!isRightPaneCollapsed ? <RightPaneContent /> : null}
        </aside>
      </div>
    </div>
  );
}
