import { useMemo, useState } from 'react';
import { buildSlideExportPayload, formatSlideExportText, getSlideExportFileStem } from '../../domain/export';
import { formatTimestamp } from '../../lib/date';
import { useAppState } from '../../state/app-context';

function downloadBlob(content: string, filename: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function exportObjectLabel(type: string) {
  switch (type) {
    case 'text':
      return 'Text';
    case 'image':
      return 'Image';
    case 'shape':
      return 'Surface';
    default:
      return type;
  }
}

function summarizeBindingStatus(bindings: Array<{ status: 'applied' | 'localOverride' | 'unresolved' }>) {
  const counts = bindings.reduce(
    (acc, binding) => {
      acc[binding.status] += 1;
      return acc;
    },
    { applied: 0, localOverride: 0, unresolved: 0 },
  );

  const parts: string[] = [];
  if (counts.applied) parts.push(`${counts.applied} applied`);
  if (counts.localOverride) parts.push(`${counts.localOverride} local override`);
  if (counts.unresolved) parts.push(`${counts.unresolved} unresolved`);
  return parts.length ? parts.join(' · ') : '—';
}

function PreviewTabs({ active, onChange }: { active: 'summary' | 'objects' | 'json' | 'text'; onChange: (next: 'summary' | 'objects' | 'json' | 'text') => void }) {
  const tabs: Array<{ id: 'summary' | 'objects' | 'json' | 'text'; label: string }> = [
    { id: 'summary', label: 'Summary' },
    { id: 'objects', label: 'Object list' },
    { id: 'json', label: 'JSON payload' },
    { id: 'text', label: 'Readable text' },
  ];

  return (
    <div className="tab-row" role="tablist" aria-label="Export preview tabs">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={active === tab.id}
          className={`tab-chip ${active === tab.id ? 'tab-chip--active' : ''}`}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function ExportLeftPane() {
  const { projectFile, selection, setSelectedSlideId } = useAppState();
  if (!projectFile) {
    return null;
  }

  return (
    <div className="pane-stack">
      <div className="pane-section">
        <div className="pane-section__header-row">
          <h3>Export target</h3>
          <span className="eyebrow-count">{projectFile.project.slideOrder.length}</span>
        </div>
        <div className="list-stack">
          {projectFile.project.slideOrder.map((slideId, index) => {
            const slide = projectFile.slides[slideId];
            const active = selection.selectedSlideId === slide.id;
            const variantGroup = slide.variantGroupId ? projectFile.variantGroups[slide.variantGroupId] : null;
            return (
              <button
                key={slide.id}
                type="button"
                className={`list-card ${active ? 'list-card--active' : ''}`}
                onClick={() => setSelectedSlideId(slide.id)}
              >
                <span className="list-card__eyebrow">Slide {index + 1}</span>
                <strong>{slide.name}</strong>
                <span>
                  {slide.objectIds.length} local objects
                  {slide.shellId ? ' · shell assigned' : ''}
                  {variantGroup ? ' · variant' : ''}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="pane-section">
        <h3>Included sections</h3>
        <ul className="mini-list">
          <li>Slide summary</li>
          <li>Object geometry</li>
          <li>Shell assignment</li>
          <li>Theme bindings</li>
          <li>Shell override reporting</li>
          <li>Notes and tags</li>
        </ul>
      </div>
    </div>
  );
}

export function ExportRightPane() {
  const { projectFile, selection } = useAppState();
  if (!projectFile) {
    return null;
  }

  const selectedSlideId = selection.selectedSlideId ?? projectFile.project.slideOrder[0] ?? null;
  const payload = selectedSlideId ? buildSlideExportPayload(projectFile, selectedSlideId) : null;

  if (!payload) {
    return (
      <div className="pane-stack">
        <div className="pane-section">
          <h3>Export summary</h3>
          <p>Select a slide to generate a build-reference preview.</p>
        </div>
      </div>
    );
  }

  const tokenBindingCount = payload.objects.reduce((total, object) => total + object.tokenBindings.length, 0);
  const shellObjectCount = payload.objects.filter((object) => object.ownerType === 'shell').length;
  const localOverrideBindingCount = payload.objects.reduce((total, object) => total + object.tokenBindings.filter((binding) => binding.status === 'localOverride').length, 0);

  return (
    <div className="pane-stack">
      <div className="pane-section">
        <div className="pane-section__header-row">
          <h3>Export summary</h3>
          <span className="eyebrow-count">Ready</span>
        </div>
        <dl className="property-list">
          <div>
            <dt>Slide</dt>
            <dd>{payload.slide.name}</dd>
          </div>
          <div>
            <dt>Size</dt>
            <dd>{payload.slide.size.width} × {payload.slide.size.height}</dd>
          </div>
          <div>
            <dt>Theme</dt>
            <dd>{payload.theme.name}</dd>
          </div>
          <div>
            <dt>Shell</dt>
            <dd>{payload.shell?.name ?? 'None'}</dd>
          </div>
          <div>
            <dt>Objects</dt>
            <dd>{payload.objects.length}</dd>
          </div>
          <div>
            <dt>Shell-owned</dt>
            <dd>{shellObjectCount}</dd>
          </div>
          <div>
            <dt>Token bindings</dt>
            <dd>{tokenBindingCount}</dd>
          </div>
          <div>
            <dt>Local overrides</dt>
            <dd>{localOverrideBindingCount + payload.overrides.styleOverrideCount}</dd>
          </div>
          <div>
            <dt>Generated</dt>
            <dd>{formatTimestamp(payload.generatedAt)}</dd>
          </div>
        </dl>
      </div>

      <div className="pane-section">
        <h3>Overrides</h3>
        <dl className="property-list">
          <div>
            <dt>Hidden shell objects</dt>
            <dd>{payload.overrides.hiddenShellObjectCount}</dd>
          </div>
          <div>
            <dt>Style overrides</dt>
            <dd>{payload.overrides.styleOverrideCount}</dd>
          </div>
          <div>
            <dt>Background</dt>
            <dd>{payload.slide.background.value}</dd>
          </div>
        </dl>
      </div>

      <div className="pane-section">
        <h3>Notes</h3>
        <p>{payload.slide.notes || 'No slide notes yet.'}</p>
      </div>
    </div>
  );
}

export function ExportWorkspace() {
  const { projectFile, selection } = useAppState();
  const [previewMode, setPreviewMode] = useState<'summary' | 'objects' | 'json' | 'text'>('summary');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied'>('idle');

  const selectedSlideId = selection.selectedSlideId ?? projectFile?.project.slideOrder[0] ?? null;
  const payload = useMemo(() => {
    if (!projectFile || !selectedSlideId) {
      return null;
    }
    return buildSlideExportPayload(projectFile, selectedSlideId);
  }, [projectFile, selectedSlideId]);

  const jsonPreview = payload ? JSON.stringify(payload, null, 2) : '';
  const textPreview = payload ? formatSlideExportText(payload) : '';

  if (!projectFile || !payload) {
    return (
      <section className="workspace-surface workspace-surface--stacked" data-empty-state-id="export:no-slide-selected">
        <div className="workspace-header">
          <span className="section-eyebrow">Export workspace</span>
          <h1>No slide selected</h1>
          <p>Select a slide from the left pane to generate a build-reference preview.</p>
        </div>
      </section>
    );
  }

  const fileStem = getSlideExportFileStem(payload);

  async function copyPreview() {
    const content = previewMode === 'json' ? jsonPreview : previewMode === 'text' ? textPreview : jsonPreview;
    await navigator.clipboard.writeText(content);
    setCopyStatus('copied');
    window.setTimeout(() => setCopyStatus('idle'), 1800);
  }

  return (
    <section className="workspace-surface workspace-surface--stacked export-workspace">
      <div className="workspace-header">
        <span className="section-eyebrow">Export workspace</span>
        <h1>{payload.slide.name} build reference</h1>
        <p>Phase 9 turns saved slide structure into a trustworthy Storyline handoff reference: geometry, shell assignment, token bindings, override reporting, and notes in readable export formats.</p>
      </div>

      <div className="button-row button-row--wrap">
        <button type="button" className="button button--primary" onClick={() => downloadBlob(jsonPreview, `${fileStem}.json`, 'application/json')}>
          Download JSON
        </button>
        <button type="button" className="button button--secondary" onClick={() => downloadBlob(textPreview, `${fileStem}.txt`, 'text/plain')}>
          Download text
        </button>
        <button type="button" className="button button--secondary" onClick={copyPreview}>
          {copyStatus === 'copied' ? 'Copied' : 'Copy preview'}
        </button>
      </div>

      <PreviewTabs active={previewMode} onChange={setPreviewMode} />

      {previewMode === 'summary' ? (
        <div className="summary-grid">
          <article className="summary-card">
            <span className="summary-card__label">Slide</span>
            <strong>{payload.slide.name}</strong>
            <span>{payload.slide.size.name}</span>
          </article>
          <article className="summary-card">
            <span className="summary-card__label">Shell</span>
            <strong>{payload.shell?.name ?? 'No shell'}</strong>
            <span>{payload.shell ? `${payload.shell.regionCount} regions` : 'Local-only structure'}</span>
          </article>
          <article className="summary-card">
            <span className="summary-card__label">Theme</span>
            <strong>{payload.theme.name}</strong>
            <span>{payload.objects.reduce((total, object) => total + object.tokenBindings.length, 0)} token bindings</span>
          </article>
          <article className="summary-card">
            <span className="summary-card__label">Objects</span>
            <strong>{payload.objects.length}</strong>
            <span>{payload.objects.filter((object) => object.ownerType === 'shell').length} inherited from shell</span>
          </article>
          <article className="summary-card">
            <span className="summary-card__label">Overrides</span>
            <strong>{payload.overrides.hiddenShellObjectCount + payload.overrides.styleOverrideCount}</strong>
            <span>{payload.overrides.hiddenShellObjectCount} hidden · {payload.overrides.styleOverrideCount} style overrides</span>
          </article>
        </div>
      ) : null}

      {previewMode === 'objects' ? (
        <div className="pane-section">
          <h3>Export coverage</h3>
          <p>Includes rendered slide objects plus shell override reporting: {payload.overrides.hiddenShellObjectCount} hidden shell objects and {payload.overrides.styleOverrideCount} style overrides.</p>
        </div>
      ) : null}

      {previewMode === 'objects' ? (
        <div className="export-table-wrap">
          <table className="export-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Type</th>
                <th>Owner</th>
                <th>X</th>
                <th>Y</th>
                <th>W</th>
                <th>H</th>
                <th>Z</th>
                <th>Bindings</th>
                <th>Binding status</th>
              </tr>
            </thead>
            <tbody>
              {payload.objects.map((object) => (
                <tr key={object.id}>
                  <td>
                    <strong>{object.name}</strong>
                  </td>
                  <td>{exportObjectLabel(object.type)}</td>
                  <td>{object.ownerType}</td>
                  <td>{object.x}</td>
                  <td>{object.y}</td>
                  <td>{object.width}</td>
                  <td>{object.height}</td>
                  <td>{object.zIndex}</td>
                  <td>{object.tokenBindings.length ? object.tokenBindings.map((binding) => binding.tokenName).join(', ') : '—'}</td>
                  <td>{summarizeBindingStatus(object.tokenBindings)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {previewMode === 'json' ? <pre className="code-preview">{jsonPreview}</pre> : null}
      {previewMode === 'text' ? <pre className="code-preview">{textPreview}</pre> : null}
    </section>
  );
}
