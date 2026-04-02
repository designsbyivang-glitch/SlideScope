import { TOKEN_GROUPS, getActiveTheme } from '../../domain/theme';
import { useAppState } from '../../state/app-context';

export function ThemeLeftPane() {
  const { projectFile, setActiveTheme, setThemeEditorGroup, uiPreferences } = useAppState();
  if (!projectFile) {
    return null;
  }

  const activeTheme = getActiveTheme(projectFile);

  return (
    <div className="pane-stack">
      <div className="pane-section">
        <div className="pane-section__header-row">
          <h3>Themes</h3>
          <span className="eyebrow-count">{Object.keys(projectFile.themes).length}</span>
        </div>
        <div className="list-stack">
          {Object.values(projectFile.themes).map((theme) => {
            const active = theme.id === activeTheme.id;
            return (
              <button
                key={theme.id}
                type="button"
                className={`list-card ${active ? 'list-card--active' : ''}`}
                onClick={() => setActiveTheme(theme.id)}
              >
                <span className="list-card__eyebrow">{active ? 'Active theme' : 'Project theme'}</span>
                <strong>{theme.name}</strong>
                <span>{theme.tokens.color.length + theme.tokens.typography.length} major tokens</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="pane-section">
        <div className="pane-section__header-row">
          <h3>Token groups</h3>
          <span className="eyebrow-count">{TOKEN_GROUPS.length}</span>
        </div>
        <div className="list-stack">
          {TOKEN_GROUPS.map((group) => {
            const active = group === uiPreferences.activeThemeTokenGroup;
            return (
              <button
                key={group}
                type="button"
                className={`list-card ${active ? 'list-card--active' : ''}`}
                onClick={() => setThemeEditorGroup(group)}
              >
                <span className="list-card__eyebrow">Token group</span>
                <strong>{group}</strong>
                <span>{activeTheme.tokens[group].length} tokens</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
