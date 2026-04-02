import { useEffect, useState } from 'react';
import { getActiveTheme, getTokenValueLabel, isTypographyTokenValue, TOKEN_GROUPS } from '../../domain/theme';
import type { TokenEntity } from '../../domain/schema';
import { useAppState } from '../../state/app-context';

function TextField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="inspector-field">
      <span>{label}</span>
      <input type="text" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const [draftValue, setDraftValue] = useState(() => String(Number.isFinite(value) ? value : 0));

  useEffect(() => {
    setDraftValue(String(Number.isFinite(value) ? value : 0));
  }, [value]);

  const commitDraft = () => {
    const nextValue = Number(draftValue);
    if (Number.isFinite(nextValue)) {
      onChange(nextValue);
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

function TokenValueEditor({ token }: { token: TokenEntity }) {
  const { projectFile, updateThemeToken } = useAppState();
  if (!projectFile) {
    return null;
  }

  const themeId = projectFile.project.activeThemeId;

  if ((token.group === 'color' || token.group === 'surface' || token.group === 'border') && typeof token.value === 'string') {
    return (
      <div className="inspector-grid inspector-grid--two-up">
        <label className="inspector-field">
          <span>Color</span>
          <div className="token-color-field">
            <span className="token-color-swatch" style={{ background: token.value }} aria-hidden="true" />
            <input type="color" value={token.value} onChange={(event) => updateThemeToken(themeId, token.id, (current) => ({ ...current, value: event.target.value }))} />
          </div>
        </label>
        <TextField label="Hex" value={token.value} onChange={(value) => updateThemeToken(themeId, token.id, (current) => ({ ...current, value }))} />
      </div>
    );
  }

  if ((token.group === 'spacing' || token.group === 'radius') && typeof token.value === 'number') {
    return <NumberField label="Value" value={token.value} onChange={(value) => updateThemeToken(themeId, token.id, (current) => ({ ...current, value }))} />;
  }

  if (token.group === 'shadow' && typeof token.value === 'string') {
    return <TextField label="Box shadow" value={token.value} onChange={(value) => updateThemeToken(themeId, token.id, (current) => ({ ...current, value }))} />;
  }

  if (token.group === 'typography' && isTypographyTokenValue(token.value)) {
    const typography = token.value;
    return (
      <div className="inspector-grid inspector-grid--two-up">
        <TextField
          label="Font family"
          value={typography.fontFamily}
          onChange={(value) => updateThemeToken(themeId, token.id, (current) => ({ ...current, value: { ...typography, fontFamily: value } }))}
        />
        <NumberField
          label="Font size"
          value={typography.fontSize}
          onChange={(value) => updateThemeToken(themeId, token.id, (current) => ({ ...current, value: { ...typography, fontSize: value } }))}
        />
        <NumberField
          label="Font weight"
          value={typography.fontWeight}
          onChange={(value) => updateThemeToken(themeId, token.id, (current) => ({ ...current, value: { ...typography, fontWeight: value } }))}
        />
        <NumberField
          label="Line height"
          value={typography.lineHeight}
          onChange={(value) => updateThemeToken(themeId, token.id, (current) => ({ ...current, value: { ...typography, lineHeight: value } }))}
        />
        <NumberField
          label="Letter spacing"
          value={typography.letterSpacing}
          onChange={(value) => updateThemeToken(themeId, token.id, (current) => ({ ...current, value: { ...typography, letterSpacing: value } }))}
        />
      </div>
    );
  }

  return <p className="muted-copy">Unsupported token value shape.</p>;
}

export function ThemeInspectorPane() {
  const { projectFile, uiPreferences, updateThemeToken } = useAppState();

  if (!projectFile) {
    return null;
  }

  const theme = getActiveTheme(projectFile);
  const group = uiPreferences.activeThemeTokenGroup;
  const selectedToken = theme.tokens[group].find((token) => token.id === uiPreferences.selectedThemeTokenId) ?? theme.tokens[group][0] ?? null;

  if (!selectedToken) {
    return (
      <div className="pane-stack">
        <div className="pane-section" data-empty-state-id="theme:no-token-selected">
          <h3>Token inspector</h3>
          <p>No token selected. Pick a token from the center workspace.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pane-stack">
      <div className="pane-section">
        <h3>Token details</h3>
        <div className="inspector-grid inspector-grid--two-up">
          <TextField label="Token name" value={selectedToken.name} onChange={(value) => updateThemeToken(theme.id, selectedToken.id, (current) => ({ ...current, name: value }))} />
          <label className="inspector-field">
            <span>Token id</span>
            <input type="text" value={selectedToken.id} disabled readOnly />
          </label>
          <label className="inspector-field">
            <span>Mode</span>
            <select
              value={selectedToken.mode ?? 'shared'}
              onChange={(event) =>
                updateThemeToken(theme.id, selectedToken.id, (current) => ({
                  ...current,
                  mode: event.target.value as TokenEntity['mode'],
                }))
              }
            >
              <option value="shared">Shared</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
          <label className="inspector-field">
            <span>Group</span>
            <select value={selectedToken.group} disabled>
              {TOKEN_GROUPS.map((tokenGroup) => (
                <option key={tokenGroup} value={tokenGroup}>
                  {tokenGroup}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="pane-section">
        <h3>Token value</h3>
        <TokenValueEditor token={selectedToken} />
      </div>

      <div className="pane-section">
        <h3>Preview summary</h3>
        <p>{getTokenValueLabel(selectedToken)}</p>
      </div>
    </div>
  );
}
