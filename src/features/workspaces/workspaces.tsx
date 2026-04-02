import { formatTimestamp } from '../../lib/date';
import { useAppState } from '../../state/app-context';
import { SlideCanvas } from '../slides/slide-canvas';
import { ShellWorkspace } from '../shells/shell-workspace';
import { ExportWorkspace } from '../export/export-workspace';

function WorkspaceHeader({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <div className="workspace-header">
      <span className="section-eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
  );
}

export function OverviewWorkspace() {
  const { projectFile } = useAppState();
  if (!projectFile) return null;

  const theme = projectFile.themes[projectFile.project.activeThemeId];
  const objectCount = Object.keys(projectFile.objects).length;

  return (
    <section className="workspace-surface workspace-surface--stacked">
      <WorkspaceHeader
        eyebrow="Project overview"
        title={projectFile.project.name}
        description="The shell and local persistence are stable, and the project now carries a real object store feeding the canvas engine. That is the Phase 2 proof point."
      />

      <div className="summary-grid">
        <article className="summary-card">
          <span className="summary-card__label">Slides</span>
          <strong>{projectFile.project.slideOrder.length}</strong>
          <span>Fixed-size slide records loaded</span>
        </article>
        <article className="summary-card">
          <span className="summary-card__label">Objects</span>
          <strong>{objectCount}</strong>
          <span>Text, image, and shape data now render on the canvas</span>
        </article>
        <article className="summary-card">
          <span className="summary-card__label">Shells</span>
          <strong>{projectFile.project.shellOrder.length}</strong>
          <span>Blank shell scaffold still separated for later reuse work</span>
        </article>
        <article className="summary-card">
          <span className="summary-card__label">Theme</span>
          <strong>{theme.name}</strong>
          <span>{theme.tokens.color.length} color tokens</span>
        </article>
        <article className="summary-card">
          <span className="summary-card__label">Assets</span>
          <strong>{projectFile.project.assetOrder.length}</strong>
          <span>Project-backed asset records now support image rendering</span>
        </article>
        <article className="summary-card">
          <span className="summary-card__label">Updated</span>
          <strong>{formatTimestamp(projectFile.project.updatedAt)}</strong>
          <span>Persisted locally</span>
        </article>
      </div>
    </section>
  );
}

export function SlidesWorkspace() {
  const { projectFile, selection } = useAppState();
  if (!projectFile) return null;

  const selectedSlideId = selection.selectedSlideId ?? projectFile.project.slideOrder[0] ?? null;
  const selectedSlide = selectedSlideId ? projectFile.slides[selectedSlideId] : null;

  if (!selectedSlide) {
    return (
      <section className="workspace-surface workspace-surface--stacked" data-empty-state-id="slides:no-slide-selected">
        <WorkspaceHeader
          eyebrow="Slides workspace"
          title="No slide selected"
          description="Select a slide from the structure pane to load the fixed canvas surface."
        />
        <div className="empty-callout empty-callout--large">
          <strong>No slide record is active</strong>
          <span>The Phase 2 canvas engine needs a slide selection to render project-backed objects.</span>
        </div>
      </section>
    );
  }

  return <SlideCanvas projectFile={projectFile} slide={selectedSlide} />;
}

export function ShellsWorkspace() {
  return <ShellWorkspace />;
}


export { ExportWorkspace };
