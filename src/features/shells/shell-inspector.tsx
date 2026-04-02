import { useEffect, useState } from 'react';
import type { ShellRegion } from '../../domain/schema';
import { useAppState } from '../../state/app-context';

function NumberField({ label, value, onCommit }: { label: string; value: number; onCommit: (value: number) => void }) {
  const [draftValue, setDraftValue] = useState(() => String(Number.isFinite(value) ? value : 0));

  useEffect(() => {
    setDraftValue(String(Number.isFinite(value) ? value : 0));
  }, [value]);

  const commitDraft = () => {
    const nextValue = Number(draftValue);
    if (Number.isFinite(nextValue)) {
      onCommit(nextValue);
      setDraftValue(String(nextValue));
      return;
    }
    setDraftValue(String(Number.isFinite(value) ? value : 0));
  };

  return (
    <label className="inspector-field">
      <span>{label}</span>
      <input
        type="number"
        value={draftValue}
        onChange={(event) => setDraftValue(event.target.value)}
        onBlur={commitDraft}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            commitDraft();
          }
          if (event.key === 'Escape') {
            setDraftValue(String(Number.isFinite(value) ? value : 0));
            event.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}

function TextField({ label, value, onCommit }: { label: string; value: string; onCommit: (value: string) => void }) {
  return (
    <label className="inspector-field">
      <span>{label}</span>
      <input type="text" value={value} onChange={(event) => onCommit(event.target.value)} />
    </label>
  );
}

function RegionEditor({ shellId, region }: { shellId: string; region: ShellRegion }) {
  const { updateShellRegion, deleteShellRegion } = useAppState();
  return (
    <div className="region-editor-card">
      <div className="pane-section__header-row">
        <strong>{region.name}</strong>
        <button type="button" className="button button--danger button--tiny" onClick={() => deleteShellRegion(shellId, region.id)}>
          Delete
        </button>
      </div>
      <div className="inspector-grid inspector-grid--two-up">
        <TextField label="Name" value={region.name} onCommit={(value) => updateShellRegion(shellId, region.id, (current: ShellRegion) => ({ ...current, name: value }))} />
        <TextField label="Role" value={region.role} onCommit={(value) => updateShellRegion(shellId, region.id, (current: ShellRegion) => ({ ...current, role: value }))} />
        <NumberField label="X" value={region.x} onCommit={(value) => updateShellRegion(shellId, region.id, (current: ShellRegion) => ({ ...current, x: Math.round(value) }))} />
        <NumberField label="Y" value={region.y} onCommit={(value) => updateShellRegion(shellId, region.id, (current: ShellRegion) => ({ ...current, y: Math.round(value) }))} />
        <NumberField label="W" value={region.width} onCommit={(value) => updateShellRegion(shellId, region.id, (current: ShellRegion) => ({ ...current, width: Math.max(40, Math.round(value)) }))} />
        <NumberField label="H" value={region.height} onCommit={(value) => updateShellRegion(shellId, region.id, (current: ShellRegion) => ({ ...current, height: Math.max(40, Math.round(value)) }))} />
      </div>
    </div>
  );
}

export function ShellInspectorPane() {
  const {
    projectFile,
    uiPreferences,
    shellSelectionIds,
    updateObject,
    moveShellObjectInStack,
    duplicateSelectedShellObjects,
    deleteSelectedShellObjects,
    toggleObjectLock,
    renameShell,
    addShellRegion,
  } = useAppState();

  if (!projectFile) return null;
  const shellId = uiPreferences.selectedShellId ?? projectFile.project.defaultShellId ?? projectFile.project.shellOrder[0] ?? null;
  if (!shellId) return null;
  const shell = projectFile.shells[shellId];
  if (!shell) return null;
  const selectedObject = shellSelectionIds[0] ? projectFile.objects[shellSelectionIds[0]] : null;

  if (selectedObject) {
    return (
      <div className="pane-stack">
        <div className="pane-section">
          <div className="pane-section__header-row">
            <h3>Shell object</h3>
            <span className="eyebrow-count">{selectedObject.type}</span>
          </div>
          <div className="inspector-grid inspector-grid--two-up">
            <TextField label="Name" value={selectedObject.name} onCommit={(value) => updateObject(selectedObject.id, (current) => ({ ...current, name: value }))} />
            <label className="inspector-field inspector-field--toggle">
              <span>Locked</span>
              <input type="checkbox" checked={selectedObject.locked} onChange={() => toggleObjectLock(selectedObject.id)} />
            </label>
            <NumberField label="X" value={selectedObject.x} onCommit={(value) => updateObject(selectedObject.id, (current) => ({ ...current, x: Math.round(value) }))} />
            <NumberField label="Y" value={selectedObject.y} onCommit={(value) => updateObject(selectedObject.id, (current) => ({ ...current, y: Math.round(value) }))} />
            <NumberField label="W" value={selectedObject.width} onCommit={(value) => updateObject(selectedObject.id, (current) => ({ ...current, width: Math.max(24, Math.round(value)) }))} />
            <NumberField label="H" value={selectedObject.height} onCommit={(value) => updateObject(selectedObject.id, (current) => ({ ...current, height: Math.max(24, Math.round(value)) }))} />
          </div>
          {selectedObject.type === 'text' ? (
            <label className="inspector-field inspector-field--stacked">
              <span>Content</span>
              <textarea rows={4} value={selectedObject.content} onChange={(event) => updateObject(selectedObject.id, (current) => current.type === 'text' ? ({ ...current, content: event.target.value }) : current)} />
            </label>
          ) : null}
          <div className="button-row button-row--wrap">
            <button type="button" className="button button--secondary button--tiny" onClick={() => moveShellObjectInStack(selectedObject.id, 'front')}>Bring front</button>
            <button type="button" className="button button--secondary button--tiny" onClick={() => moveShellObjectInStack(selectedObject.id, 'forward')}>Forward</button>
            <button type="button" className="button button--secondary button--tiny" onClick={() => moveShellObjectInStack(selectedObject.id, 'backward')}>Backward</button>
            <button type="button" className="button button--secondary button--tiny" onClick={() => moveShellObjectInStack(selectedObject.id, 'back')}>Send back</button>
          </div>
          <div className="button-row button-row--wrap">
            <button type="button" className="button button--secondary button--tiny" onClick={duplicateSelectedShellObjects}>Duplicate</button>
            <button type="button" className="button button--danger button--tiny" onClick={deleteSelectedShellObjects}>Delete</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pane-stack">
      <div className="pane-section">
        <div className="pane-section__header-row">
          <h3>Shell settings</h3>
          <span className="eyebrow-count">{shell.objectIds.length} objects</span>
        </div>
        <TextField label="Shell name" value={shell.name} onCommit={(value) => renameShell(shell.id, value)} />
        <dl className="property-list">
          <div>
            <dt>Slide size</dt>
            <dd>{projectFile.slideSizes[shell.slideSizeId]?.name}</dd>
          </div>
          <div>
            <dt>Regions</dt>
            <dd>{shell.regions.length}</dd>
          </div>
          <div>
            <dt>Local overrides</dt>
            <dd>{shell.rules.allowLocalOverrides ? 'Allowed' : 'Blocked'}</dd>
          </div>
        </dl>
        <button type="button" className="button button--secondary button--tiny" onClick={() => addShellRegion(shell.id)}>
          Add region
        </button>
      </div>

      <div className="pane-section">
        <div className="pane-section__header-row">
          <h3>Shell regions</h3>
          <span className="eyebrow-count">{shell.regions.length}</span>
        </div>
        <div className="pane-stack pane-stack--tight">
          {shell.regions.map((region) => (
            <RegionEditor key={region.id} shellId={shell.id} region={region} />
          ))}
        </div>
      </div>
    </div>
  );
}
