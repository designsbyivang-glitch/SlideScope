import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { APP_VERSION, createProjectRecord, SLIDE_SIZE_PRESETS } from '../../domain/defaults';
import { isProjectFile } from '../../domain/validation';
import { formatTimestamp } from '../../lib/date';
import { useAppState } from '../../state/app-context';

export function HomeScreen() {
  const { openProjectFile, openProjectFromRecent, recents } = useAppState();
  const [projectName, setProjectName] = useState('New SlideScope Project');
  const [projectDescription, setProjectDescription] = useState('');
  const [slideSizeId, setSlideSizeId] = useState(SLIDE_SIZE_PRESETS[0]?.id ?? 'size_16_9_hd');
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedPreset = useMemo(
    () => SLIDE_SIZE_PRESETS.find((preset) => preset.id === slideSizeId) ?? SLIDE_SIZE_PRESETS[0],
    [slideSizeId],
  );

  function createProject() {
    const projectFile = createProjectRecord({
      name: projectName,
      description: projectDescription,
      slideSizeId,
    });
    openProjectFile(projectFile);
  }

  async function handleFileImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw) as unknown;
      if (!isProjectFile(parsed)) {
        throw new Error('That file is not a valid SlideScope project JSON.');
      }
      openProjectFile(parsed);
      setError(null);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Unable to open that project file.');
    } finally {
      event.target.value = '';
    }
  }

  return (
    <div className="start-screen" data-theme="light">
      <header className="start-screen__top-bar">
        <div className="top-bar__identity">
          <div className="brand-mark">S</div>
          <div>
            <strong>SlideScope</strong>
            <span>Phase 1 foundation · v{APP_VERSION}</span>
          </div>
        </div>
        <div className="start-screen__actions">
          <button type="button" className="top-bar__ghost" onClick={() => fileInputRef.current?.click()}>
            Open project JSON
          </button>
        </div>
      </header>

      <div className="start-screen__body">
        <section className="start-card start-card--primary">
          <div className="section-title-block">
            <span className="section-eyebrow">Project start</span>
            <h1>Start a local SlideScope project</h1>
            <p>
              Phase 1 establishes the workstation shell, project lifecycle, local persistence, recent projects, and
              workspace switching.
            </p>
          </div>

          <label className="form-field">
            <span>Project name</span>
            <input value={projectName} onChange={(event) => setProjectName(event.target.value)} />
          </label>

          <label className="form-field">
            <span>Description</span>
            <textarea
              rows={3}
              value={projectDescription}
              onChange={(event) => setProjectDescription(event.target.value)}
            />
          </label>

          <label className="form-field">
            <span>Slide size preset</span>
            <select value={slideSizeId} onChange={(event) => setSlideSizeId(event.target.value)}>
              {SLIDE_SIZE_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name} · {preset.width} × {preset.height}
                </option>
              ))}
            </select>
          </label>

          <div className="preset-card">
            <strong>{selectedPreset.name}</strong>
            <span>
              {selectedPreset.width} × {selectedPreset.height} · {selectedPreset.aspectRatio}
            </span>
          </div>

          <div className="button-row">
            <button type="button" className="button button--primary" onClick={createProject}>
              Create new project
            </button>
            <button type="button" className="button button--secondary" onClick={() => fileInputRef.current?.click()}>
              Open existing project
            </button>
          </div>

          {error ? <div className="inline-error">{error}</div> : null}
        </section>

        <section className="start-card">
          <div className="section-title-block">
            <span className="section-eyebrow">Recent projects</span>
            <h2>Resume local work</h2>
            <p>Recent entries are stored in local browser storage and reopen the saved project snapshot.</p>
          </div>

          {recents.length === 0 ? (
            <div className="empty-callout">
              <strong>No recent projects yet</strong>
              <span>Create a project or import a project JSON to populate this list.</span>
            </div>
          ) : (
            <div className="list-stack">
              {recents.map((entry) => (
                <button key={entry.id} type="button" className="list-card" onClick={() => openProjectFromRecent(entry.id)}>
                  <span className="list-card__eyebrow">{formatTimestamp(entry.updatedAt)}</span>
                  <strong>{entry.name}</strong>
                  <span>{entry.description || 'No description'}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      <input ref={fileInputRef} hidden type="file" accept="application/json" onChange={handleFileImport} />
    </div>
  );
}
