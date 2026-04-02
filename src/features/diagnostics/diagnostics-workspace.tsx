import { useEffect, useMemo } from 'react';
import { buildProjectDiagnostics, countDiagnosticsByFilter, DIAGNOSTIC_LABELS, filterDiagnostics, type DiagnosticFilter } from '../../domain/diagnostics';
import { formatTimestamp } from '../../lib/date';
import { useAppState } from '../../state/app-context';
import type { DiagnosticIssue } from '../../domain/schema';

function severityLabel(severity: DiagnosticIssue['severity']) {
  return severity === 'error' ? 'Error' : severity === 'warning' ? 'Warning' : 'Info';
}

function useDiagnosticsModel() {
  const { projectFile, uiPreferences } = useAppState();
  return useMemo(() => {
    if (!projectFile) return null;
    const issues = buildProjectDiagnostics(projectFile);
    const counts = countDiagnosticsByFilter(issues);
    const activeFilter = uiPreferences.diagnosticFilter ?? 'all';
    const filteredIssues = filterDiagnostics(issues, activeFilter);
    const activeIssue = filteredIssues.find((issue) => issue.id === uiPreferences.selectedDiagnosticIssueId) ?? filteredIssues[0] ?? issues[0] ?? null;
    return { issues, counts, activeFilter, filteredIssues, activeIssue };
  }, [projectFile, uiPreferences.diagnosticFilter, uiPreferences.selectedDiagnosticIssueId]);
}

function IssueMeta({ issue }: { issue: DiagnosticIssue }) {
  return (
    <div className="issue-meta">
      <span className={`issue-badge issue-badge--${issue.severity}`}>{severityLabel(issue.severity)}</span>
      <span>{DIAGNOSTIC_LABELS[(issue.type as DiagnosticFilter) ?? 'all'] ?? issue.type}</span>
    </div>
  );
}

export function DiagnosticsLeftPane() {
  const { uiPreferences, updateUiPreferences } = useAppState();
  const model = useDiagnosticsModel();
  if (!model) return null;
  const filters: DiagnosticFilter[] = ['all', 'outsideSafeRegion', 'overflowRisk', 'contrastRisk', 'tinyText', 'tokenDrift', 'shellDrift'];
  return (
    <div className="pane-stack">
      <div className="pane-section">
        <div className="pane-section__header-row">
          <h3>Diagnostic categories</h3>
          <span className="eyebrow-count">{model.counts.all}</span>
        </div>
        <div className="list-stack">
          {filters.map((filter) => (
            <button key={filter} type="button" className={`list-card ${uiPreferences.diagnosticFilter === filter ? 'list-card--active' : ''}`} onClick={() => updateUiPreferences({ diagnosticFilter: filter, selectedDiagnosticIssueId: null })}>
              <span className="list-card__eyebrow">Category</span>
              <strong>{DIAGNOSTIC_LABELS[filter]}</strong>
              <span>{model.counts[filter]} issue{model.counts[filter] === 1 ? '' : 's'}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DiagnosticsRightPane() {
  const { projectFile, setActiveWorkspace, setSelectedObjectIds, setSelectedSlideId, clearObjectSelection } = useAppState();
  const model = useDiagnosticsModel();
  if (!projectFile || !model) return null;
  const issue = model.activeIssue;
  if (!issue) {
    return <div className="pane-stack"><div className="pane-section" data-empty-state-id="diagnostics:no-active-issue"><h3>Issue details</h3><p>No diagnostics issues are active right now.</p></div></div>;
  }
  const slide = projectFile.slides[issue.slideId];
  const object = issue.objectId ? projectFile.objects[issue.objectId] : null;
  function jumpToIssue() {
    setSelectedSlideId(issue.slideId);
    if (issue.objectId) setSelectedObjectIds(issue.slideId, [issue.objectId]);
    else clearObjectSelection();
    setActiveWorkspace('slides');
  }
  return (
    <div className="pane-stack">
      <div className="pane-section">
        <div className="pane-section__header-row">
          <h3>Issue details</h3>
          <span className={`issue-badge issue-badge--${issue.severity}`}>{severityLabel(issue.severity)}</span>
        </div>
        <p className="issue-title">{issue.message}</p>
        <dl className="property-list">
          <div><dt>Category</dt><dd>{DIAGNOSTIC_LABELS[(issue.type as DiagnosticFilter) ?? 'all'] ?? issue.type}</dd></div>
          <div><dt>Slide</dt><dd>{slide?.name ?? issue.slideId}</dd></div>
          <div><dt>Object</dt><dd>{object?.name ?? 'Slide-level issue'}</dd></div>
          <div><dt>Generated</dt><dd>{formatTimestamp(issue.createdAt)}</dd></div>
        </dl>
      </div>
      <div className="pane-section"><h3>Why it matters</h3><p>{issue.details || 'This issue needs manual review in the slide workspace.'}</p></div>
      <div className="pane-section"><h3>Next action</h3><button type="button" className="button button--primary" onClick={jumpToIssue}>Jump to slide</button></div>
    </div>
  );
}

export function DiagnosticsWorkspace() {
  const { projectFile, uiPreferences, updateUiPreferences, setActiveWorkspace, setSelectedObjectIds, setSelectedSlideId, clearObjectSelection } = useAppState();
  const model = useDiagnosticsModel();
  useEffect(() => {
    if (!model) return;
    if (!model.activeIssue) {
      if (uiPreferences.selectedDiagnosticIssueId !== null) updateUiPreferences({ selectedDiagnosticIssueId: null });
      return;
    }
    if (uiPreferences.selectedDiagnosticIssueId !== model.activeIssue.id) {
      updateUiPreferences({ selectedDiagnosticIssueId: model.activeIssue.id });
    }
  }, [model, uiPreferences.selectedDiagnosticIssueId, updateUiPreferences]);
  if (!projectFile || !model) return null;
  function openIssue(issue: DiagnosticIssue) {
    updateUiPreferences({ selectedDiagnosticIssueId: issue.id });
  }
  function jumpToIssue(issue: DiagnosticIssue) {
    setSelectedSlideId(issue.slideId);
    if (issue.objectId) setSelectedObjectIds(issue.slideId, [issue.objectId]);
    else clearObjectSelection();
    setActiveWorkspace('slides');
  }
  return (
    <section className="workspace-surface workspace-surface--stacked diagnostics-workspace">
      <div className="workspace-header">
        <span className="section-eyebrow">Diagnostics workspace</span>
        <h1>Design issue review</h1>
        <p>Phase 10 turns saved slide geometry, token bindings, and shell override data into early warnings before Storyline rebuild work starts.</p>
      </div>
      <div className="summary-grid">
        <article className="summary-card"><span className="summary-card__label">All issues</span><strong>{model.counts.all}</strong><span>Derived from current saved project data</span></article>
        <article className="summary-card"><span className="summary-card__label">Errors</span><strong>{model.issues.filter((issue) => issue.severity === 'error').length}</strong><span>Highest-risk problems first</span></article>
        <article className="summary-card"><span className="summary-card__label">Warnings</span><strong>{model.issues.filter((issue) => issue.severity === 'warning').length}</strong><span>Likely rebuild or readability problems</span></article>
        <article className="summary-card"><span className="summary-card__label">Active filter</span><strong>{DIAGNOSTIC_LABELS[model.activeFilter]}</strong><span>{model.filteredIssues.length} shown</span></article>
      </div>
      {model.filteredIssues.length === 0 ? (
        <div className="empty-callout empty-callout--large" data-empty-state-id="diagnostics:no-issues-in-filter"><strong>No issues in this category</strong><span>The current diagnostic filter did not return any findings.</span></div>
      ) : (
        <div className="diagnostic-list">
          {model.filteredIssues.map((issue) => {
            const slide = projectFile.slides[issue.slideId];
            const object = issue.objectId ? projectFile.objects[issue.objectId] : null;
            const active = model.activeIssue?.id === issue.id;
            return (
              <article key={issue.id} className={`diagnostic-card ${active ? 'diagnostic-card--active' : ''}`}>
                <button type="button" className="diagnostic-card__body" onClick={() => openIssue(issue)}>
                  <IssueMeta issue={issue} />
                  <strong>{issue.message}</strong>
                  <span>{slide?.name ?? issue.slideId}{object ? ` · ${object.name}` : ''}</span>
                  <p>{issue.details}</p>
                </button>
                <div className="diagnostic-card__actions">
                  <button type="button" className="button button--secondary button--tiny" onClick={() => openIssue(issue)}>Inspect</button>
                  <button type="button" className="button button--primary button--tiny" onClick={() => jumpToIssue(issue)}>Jump to slide</button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
