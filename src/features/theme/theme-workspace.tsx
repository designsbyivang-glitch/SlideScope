import { TOKEN_GROUPS, getActiveTheme, getTokenValueLabel, isTypographyTokenValue, resolveColorToken } from '../../domain/theme';
import type { TokenEntity, TokenGroupKey, TypographyTokenValue } from '../../domain/schema';
import { useAppState } from '../../state/app-context';

function ThemePreviewCard() {
  const { projectFile } = useAppState();
  if (!projectFile) {
    return null;
  }

  const theme = getActiveTheme(projectFile);
  const panelSurface = resolveColorToken(theme, 'surface.panel', '#FFFFFF');
  const subtleSurface = resolveColorToken(theme, 'surface.subtle', '#F8FAFC');
  const background = resolveColorToken(theme, 'background.canvas', '#F4F6FB');
  const textPrimary = resolveColorToken(theme, 'text.primary', '#111827');
  const textSecondary = resolveColorToken(theme, 'text.secondary', '#4B5563');
  const accent = resolveColorToken(theme, 'accent.primary', '#2563EB');
  const border = resolveColorToken(theme, 'border.subtle', '#D7DEEA');
  const radius = theme.tokens.radius[2]?.value;
  const previewRadius = typeof radius === 'number' ? radius : 14;
  const display = theme.tokens.typography.find((token) => token.id === 'type.display')?.value;
  const body = theme.tokens.typography.find((token) => token.id === 'type.body')?.value;

  return (
    <article className="theme-preview" style={{ background }}>
      <div className="theme-preview__card" style={{ background: panelSurface, borderColor: border, borderRadius: previewRadius }}>
        <div className="theme-preview__eyebrow" style={{ color: accent }}>
          Slide preview
        </div>
        <h2
          style={{
            color: textPrimary,
            fontFamily: isTypographyTokenValue(display) ? display.fontFamily : 'Inter, system-ui, sans-serif',
            fontSize: isTypographyTokenValue(display) ? display.fontSize : 32,
            fontWeight: isTypographyTokenValue(display) ? display.fontWeight : 700,
            lineHeight: isTypographyTokenValue(display) ? display.lineHeight : 1.2,
            letterSpacing: isTypographyTokenValue(display) ? display.letterSpacing : 0,
          }}
        >
          Theme-bound preview surface
        </h2>
        <p
          style={{
            color: textSecondary,
            fontFamily: isTypographyTokenValue(body) ? body.fontFamily : 'Inter, system-ui, sans-serif',
            fontSize: isTypographyTokenValue(body) ? body.fontSize : 16,
            fontWeight: isTypographyTokenValue(body) ? body.fontWeight : 400,
            lineHeight: isTypographyTokenValue(body) ? body.lineHeight : 1.5,
            letterSpacing: isTypographyTokenValue(body) ? body.letterSpacing : 0,
          }}
        >
          Active token changes should be visible here immediately, and on bound canvas objects without manually restyling every object.
        </p>
        <div className="theme-preview__chips">
          <span className="theme-chip" style={{ background: subtleSurface, color: textPrimary, borderColor: border }}>
            Surface token
          </span>
          <span className="theme-chip" style={{ background: accent, color: '#FFFFFF', borderColor: accent }}>
            Accent token
          </span>
        </div>
      </div>
    </article>
  );
}

function TokenCard({ token, active, onSelect }: { token: TokenEntity; active: boolean; onSelect: () => void }) {
  const hasColorPreview = typeof token.value === 'string' && token.group !== 'shadow' && token.group !== 'typography';
  const swatchStyle = hasColorPreview ? { background: token.value as string } : undefined;
  const isTypography = token.group === 'typography' && isTypographyTokenValue(token.value);
  const typographyValue: TypographyTokenValue | null = isTypography ? (token.value as TypographyTokenValue) : null;

  return (
    <button type="button" className={`token-card ${active ? 'token-card--active' : ''}`} onClick={onSelect}>
      <div className="token-card__header">
        <div>
          <span className="token-card__eyebrow">{token.group}</span>
          <strong>{token.name}</strong>
        </div>
        {swatchStyle ? <span className="token-card__swatch token-card__swatch--lg" style={swatchStyle} /> : null}
      </div>
      {hasColorPreview ? (
        <div className="token-card__preview token-card__preview--color">
          <span className="token-card__preview-chip" style={{ background: token.value as string }} />
          <span className="token-card__preview-label">Live swatch preview</span>
        </div>
      ) : null}
      {isTypography ? (
        <div
          className="token-card__preview token-card__preview--type"
          style={{
            fontFamily: typographyValue?.fontFamily,
            fontSize: Math.max(12, Math.min(20, typographyValue?.fontSize ?? 16)),
            fontWeight: typographyValue?.fontWeight,
            lineHeight: typographyValue?.lineHeight,
            letterSpacing: typographyValue?.letterSpacing,
          }}
        >
          Aa Preview text
        </div>
      ) : null}
      <span className="token-card__value">{getTokenValueLabel(token)}</span>
      <span className="token-card__id">{token.id}</span>
      {active ? <span className="token-card__selected">Selected token</span> : null}
    </button>
  );
}

export function ThemeWorkspace() {
  const { projectFile, uiPreferences, addThemeToken, duplicateActiveTheme, renameTheme, setSelectedThemeTokenId } = useAppState();

  if (!projectFile) {
    return null;
  }

  const activeTheme = getActiveTheme(projectFile);
  const activeGroup: TokenGroupKey = uiPreferences.activeThemeTokenGroup;
  const tokens = activeTheme.tokens[activeGroup];
  const selectedTokenId = uiPreferences.selectedThemeTokenId ?? tokens[0]?.id ?? null;

  return (
    <section className="workspace-surface workspace-surface--stacked">
      <div className="workspace-header workspace-header--split">
        <div>
          <span className="section-eyebrow">Theme workspace</span>
          <h1>{activeTheme.name}</h1>
          <p>Token edits propagate through the active project theme. Bound canvas objects should update without manual restyling.</p>
        </div>
        <div className="workspace-header__actions">
          <button type="button" className="button button--secondary" onClick={duplicateActiveTheme}>
            Duplicate theme
          </button>
          <button type="button" className="button button--primary" onClick={() => addThemeToken(activeTheme.id, activeGroup)}>
            Add {activeGroup} token
          </button>
        </div>
      </div>

      <div className="theme-toolbar">
        <label className="inline-field inline-field--wide">
          <span>Active theme name</span>
          <input value={activeTheme.name} onChange={(event) => renameTheme(activeTheme.id, event.target.value)} />
        </label>
      </div>

      <ThemePreviewCard />

      <div className="theme-group-strip" role="tablist" aria-label="Token groups">
        {TOKEN_GROUPS.map((group) => (
          <div key={group} className={`theme-group-pill ${group === activeGroup ? 'theme-group-pill--active' : ''}`}>
            {group}
            <span>{activeTheme.tokens[group].length}</span>
          </div>
        ))}
      </div>

      <div className="token-card-grid">
        {tokens.map((token) => (
          <TokenCard
            key={token.id}
            token={token}
            active={token.id === selectedTokenId}
            onSelect={() => setSelectedThemeTokenId(token.id)}
          />
        ))}
      </div>
    </section>
  );
}
