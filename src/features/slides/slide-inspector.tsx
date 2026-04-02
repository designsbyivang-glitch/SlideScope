import { useEffect, useState } from 'react';
import { formatTimestamp } from '../../lib/date';
import { deriveGradientEndColor, findToken, formatShadowValue, getActiveTheme, getThemeTokenOptions, isTypographyTokenValue, resolveShapePresentation } from '../../domain/theme';
import { useAppState } from '../../state/app-context';
import type { SceneObject } from '../../domain/schema';

function clampDimension(value: number, object: SceneObject, axis: 'width' | 'height') {
  const minimum = object.type === 'text' ? (axis === 'width' ? 80 : 32) : object.type === 'image' ? 48 : 24;
  return Math.max(minimum, Math.round(value));
}

function clampCoordinate(value: number) {
  return Math.round(value);
}

function NumberField({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: number;
  onCommit: (nextValue: number) => void;
}) {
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

function TextField({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: string;
  onCommit: (nextValue: string) => void;
}) {
  const [draftValue, setDraftValue] = useState(value);

  useEffect(() => {
    setDraftValue(value);
  }, [value]);

  const commitDraft = () => {
    onCommit(draftValue);
  };

  const resetDraft = () => {
    setDraftValue(value);
  };

  return (
    <label className="inspector-field">
      <span>{label}</span>
      <input
        type="text"
        value={draftValue}
        onChange={(event) => setDraftValue(event.target.value)}
        onBlur={commitDraft}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            commitDraft();
            event.currentTarget.blur();
          }
          if (event.key === 'Escape') {
            resetDraft();
            event.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}

function TextAreaField({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: string;
  onCommit: (nextValue: string) => void;
}) {
  const [draftValue, setDraftValue] = useState(value);

  useEffect(() => {
    setDraftValue(value);
  }, [value]);

  const commitDraft = () => {
    onCommit(draftValue);
  };

  const resetDraft = () => {
    setDraftValue(value);
  };

  return (
    <label className="inspector-field inspector-field--stacked">
      <span>{label}</span>
      <textarea
        rows={4}
        value={draftValue}
        onChange={(event) => setDraftValue(event.target.value)}
        onBlur={commitDraft}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
            commitDraft();
            event.currentTarget.blur();
          }
          if (event.key === 'Escape') {
            resetDraft();
            event.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}

function TokenSelect({
  label,
  value,
  options,
  onCommit,
}: {
  label: string;
  value: string | undefined;
  options: Array<{ value: string; label: string }>;
  onCommit: (nextValue: string | null) => void;
}) {
  return (
    <label className="inspector-field">
      <span>{label}</span>
      <select value={value ?? ''} onChange={(event) => onCommit(event.target.value || null)}>
        <option value="">No binding</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}



type TokenStatus = { mode: 'bound' | 'override' | 'local'; label: string; value?: string };

function getBindingStatus(object: SceneObject, bindingKey: string, activeTheme: ReturnType<typeof getActiveTheme>): TokenStatus {
  const tokenId = object.tokenBindings[bindingKey];
  if (!tokenId) {
    return { mode: 'local', label: 'Local styling only' };
  }

  const token = findToken(activeTheme, tokenId);
  if (!token) {
    return { mode: 'override', label: `Missing token: ${tokenId}` };
  }

  if (object.type === 'text' && bindingKey === 'typography' && isTypographyTokenValue(token.value)) {
    const isOverride = object.fontFamily !== token.value.fontFamily || object.fontSize !== token.value.fontSize || object.fontWeight !== token.value.fontWeight || object.lineHeight !== token.value.lineHeight || object.letterSpacing !== token.value.letterSpacing;
    return isOverride
      ? { mode: 'override', label: `Local override on ${token.name}`, value: `${object.fontSize}px / ${object.lineHeight}` }
      : { mode: 'bound', label: `Bound to ${token.name}`, value: `${token.value.fontSize}px / ${token.value.lineHeight}` };
  }

  if (object.type === 'text' && bindingKey === 'color' && typeof token.value === 'string') {
    const isOverride = object.color !== token.value;
    return isOverride
      ? { mode: 'override', label: `Local override on ${token.name}`, value: object.color }
      : { mode: 'bound', label: `Bound to ${token.name}`, value: token.value };
  }

  if (object.type === 'shape' && bindingKey === 'fill' && typeof token.value === 'string') {
    if (object.fillMode === 'gradient') {
      const startColor = object.gradient?.startColor ?? object.fill;
      const endColor = object.gradient?.endColor ?? deriveGradientEndColor(startColor);
      return { mode: 'override', label: `Gradient override on ${token.name}`, value: `${startColor} → ${endColor}` };
    }
    const isOverride = object.fill !== token.value;
    return isOverride
      ? { mode: 'override', label: `Local override on ${token.name}`, value: object.fill }
      : { mode: 'bound', label: `Bound to ${token.name}`, value: token.value };
  }

  if (object.type === 'shape' && bindingKey === 'radius' && typeof token.value === 'number') {
    const isOverride = object.cornerRadius !== token.value;
    return isOverride
      ? { mode: 'override', label: `Local override on ${token.name}`, value: `${object.cornerRadius}px` }
      : { mode: 'bound', label: `Bound to ${token.name}`, value: `${token.value}px` };
  }

  if (object.type === 'shape' && bindingKey === 'border' && typeof token.value === 'string') {
    const current = object.stroke?.color ?? 'No stroke';
    const isOverride = current !== token.value;
    return isOverride
      ? { mode: 'override', label: `Local override on ${token.name}`, value: current }
      : { mode: 'bound', label: `Bound to ${token.name}`, value: token.value };
  }

  if ((object.type === 'shape' || object.type === 'image') && bindingKey === 'shadow' && typeof token.value === 'string') {
    const current = formatShadowValue(object.shadow);
    const isOverride = current !== token.value;
    return isOverride
      ? { mode: 'override', label: `Local override on ${token.name}`, value: current }
      : { mode: 'bound', label: `Bound to ${token.name}`, value: token.value };
  }

  if ((object.type === 'shape' || object.type === 'image') && bindingKey === 'radius' && typeof token.value === 'number') {
    const current = object.type === 'shape' ? object.cornerRadius : object.cornerRadius;
    const isOverride = current !== token.value;
    return isOverride
      ? { mode: 'override', label: `Local override on ${token.name}`, value: `${current}px` }
      : { mode: 'bound', label: `Bound to ${token.name}`, value: `${token.value}px` };
  }

  return { mode: 'bound', label: `Bound to ${token.name}` };
}

function TokenBindingField({ label, value, options, onCommit, status }: { label: string; value: string | undefined; options: Array<{ value: string; label: string }>; onCommit: (nextValue: string | null) => void; status: TokenStatus }) {
  return (
    <div className="token-binding-field">
      <TokenSelect label={label} value={value} options={options} onCommit={onCommit} />
      <div className={`token-binding-status token-binding-status--${status.mode}`}>
        <span>{status.label}</span>
        {status.value ? <code>{status.value}</code> : null}
      </div>
    </div>
  );
}

function SelectedObjectInspector({ objectId }: { objectId: string }) {
  const {
    projectFile,
    updateObject,
    moveObjectInStack,
    duplicateSelectedObjects,
    deleteSelectedObjects,
    toggleObjectLock,
    bindTokenToObject,
    toggleShellObjectHiddenOnSlide,
    selection,
  } = useAppState();

  if (!projectFile) {
    return null;
  }

  const object = projectFile.objects[objectId];
  if (!object) {
    return null;
  }

  if (object.ownerType === 'shell') {
    const selectedSlide = selection.selectedSlideId ? projectFile.slides[selection.selectedSlideId] : null;
    const shellName = projectFile.shells[object.ownerId]?.name ?? 'Shell';
    const overrideBucket = selectedSlide && selectedSlide.shellId
      ? (selectedSlide.localOverrides?.[selectedSlide.shellId] as { hiddenObjectIds?: string[] } | undefined)
      : undefined;
    const isHiddenOnSlide = Boolean(overrideBucket?.hiddenObjectIds?.includes(object.id));

    return (
      <div className="pane-stack">
        <div className="pane-section">
          <div className="pane-section__header-row">
            <h3>Inherited shell object</h3>
            <span className="eyebrow-count">{object.type}</span>
          </div>
          <p>This object belongs to <strong>{shellName}</strong>. Edit it in the Shells workspace if you want to change the reusable source.</p>
          <dl className="property-list">
            <div><dt>Name</dt><dd>{object.name}</dd></div>
            <div><dt>Geometry</dt><dd>{object.x}, {object.y} · {object.width} × {object.height}</dd></div>
            <div><dt>Owner</dt><dd>{shellName}</dd></div>
            <div><dt>Slides behavior</dt><dd>Inspectable only · hide/restore per slide</dd></div>
            <div><dt>Local state</dt><dd>{isHiddenOnSlide ? 'Hidden on this slide' : 'Visible on this slide'}</dd></div>
          </dl>
          <p className="ownership-callout">Duplicate, delete, grouping, and geometry edits stay disabled in Slides for inherited shell objects.</p>
          {selectedSlide && selectedSlide.shellId === object.ownerId ? (
            <button type="button" className="button button--secondary button--tiny" onClick={() => toggleShellObjectHiddenOnSlide(selectedSlide.id, object.ownerId, object.id)}>
              {isHiddenOnSlide ? 'Restore on this slide' : 'Hide on this slide'}
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  const activeTheme = getActiveTheme(projectFile);
  const colorOptions = getThemeTokenOptions(activeTheme, ['color', 'surface', 'border']);
  const typographyOptions = getThemeTokenOptions(activeTheme, ['typography']);
  const radiusOptions = getThemeTokenOptions(activeTheme, ['radius']);
  const shadowOptions = getThemeTokenOptions(activeTheme, ['shadow']);
  const surfaceOptions = getThemeTokenOptions(activeTheme, ['surface', 'color']);
  const borderOptions = getThemeTokenOptions(activeTheme, ['border', 'color']);
  const resolvedShape = object.type === 'shape' ? resolveShapePresentation(activeTheme, object) : null;

  return (
    <>
      <div className="pane-section">
        <div className="pane-section__header-row">
          <h3>Selected object</h3>
          <span className="eyebrow-count">{object.type}</span>
        </div>

        <div className="inspector-grid inspector-grid--two-up">
          <TextField label="Name" value={object.name} onCommit={(nextValue) => updateObject(object.id, (current) => ({ ...current, name: nextValue }))} />
          <label className="inspector-field inspector-field--toggle">
            <span>Locked</span>
            <input type="checkbox" checked={object.locked} onChange={() => toggleObjectLock(object.id)} />
          </label>
          <NumberField
            label="X"
            value={object.x}
            onCommit={(nextValue) => updateObject(object.id, (current) => ({ ...current, x: clampCoordinate(nextValue) }))}
          />
          <NumberField
            label="Y"
            value={object.y}
            onCommit={(nextValue) => updateObject(object.id, (current) => ({ ...current, y: clampCoordinate(nextValue) }))}
          />
          <NumberField
            label="W"
            value={object.width}
            onCommit={(nextValue) => updateObject(object.id, (current) => ({ ...current, width: clampDimension(nextValue, current, 'width') }))}
          />
          <NumberField
            label="H"
            value={object.height}
            onCommit={(nextValue) => updateObject(object.id, (current) => ({ ...current, height: clampDimension(nextValue, current, 'height') }))}
          />
          <NumberField
            label="Opacity"
            value={Math.round(object.opacity * 100)}
            onCommit={(nextValue) =>
              updateObject(object.id, (current) => ({
                ...current,
                opacity: Math.max(0, Math.min(1, nextValue / 100)),
              }))
            }
          />
        </div>
      </div>

      {object.type === 'text' ? (
        <div className="pane-section">
          <h3>Text content</h3>
          <TextAreaField
            label="Content"
            value={object.content}
            onCommit={(nextValue) => updateObject(object.id, (current) => current.type === 'text' ? ({ ...current, content: nextValue, height: Math.max(current.height, 32) }) : current)}
          />
          <div className="inspector-grid inspector-grid--two-up">
            <NumberField
              label="Font size"
              value={object.fontSize}
              onCommit={(nextValue) => updateObject(object.id, (current) => current.type === 'text' ? ({ ...current, fontSize: Math.max(10, Math.round(nextValue)) }) : current)}
            />
            <NumberField
              label="Line height"
              value={Number(object.lineHeight.toFixed(2))}
              onCommit={(nextValue) => updateObject(object.id, (current) => current.type === 'text' ? ({ ...current, lineHeight: Math.max(1, Number(nextValue.toFixed(2))) }) : current)}
            />
          </div>
        </div>
      ) : null}

      {object.type === 'image' ? (
        <div className="pane-section">
          <h3>Image settings</h3>
          <TextField
            label="Alt text"
            value={object.altText}
            onCommit={(nextValue) => updateObject(object.id, (current) => current.type === 'image' ? ({ ...current, altText: nextValue }) : current)}
          />
          <label className="inspector-field">
            <span>Fit mode</span>
            <select value={object.fitMode} onChange={(event) => updateObject(object.id, (current) => current.type === 'image' ? ({ ...current, fitMode: event.target.value as typeof current.fitMode }) : current)}>
              <option value="fill">Fill</option>
              <option value="fit">Fit</option>
              <option value="stretch">Stretch</option>
              <option value="original">Original</option>
            </select>
          </label>
          <div className="inspector-grid inspector-grid--two-up">
            <NumberField
              label="Crop zoom %"
              value={Math.round((1 / Math.max(0.2, object.crop.width || 1)) * 100)}
              onCommit={(nextValue) => updateObject(object.id, (current) => current.type === 'image' ? ({
                ...current,
                crop: {
                  ...current.crop,
                  width: Math.max(0.2, Math.min(1, Number((100 / Math.max(20, nextValue)).toFixed(3)))),
                  height: Math.max(0.2, Math.min(1, Number((100 / Math.max(20, nextValue)).toFixed(3)))),
                },
              }) : current)}
            />
            <NumberField
              label="Focus X %"
              value={Math.round((object.crop.focalPointX ?? 0.5) * 100)}
              onCommit={(nextValue) => updateObject(object.id, (current) => current.type === 'image' ? ({
                ...current,
                crop: {
                  ...current.crop,
                  focalPointX: Math.max(0, Math.min(1, nextValue / 100)),
                },
              }) : current)}
            />
            <NumberField
              label="Focus Y %"
              value={Math.round((object.crop.focalPointY ?? 0.5) * 100)}
              onCommit={(nextValue) => updateObject(object.id, (current) => current.type === 'image' ? ({
                ...current,
                crop: {
                  ...current.crop,
                  focalPointY: Math.max(0, Math.min(1, nextValue / 100)),
                },
              }) : current)}
            />
          </div>
          <div className="button-row button-row--wrap">
            <button
              type="button"
              className="button button--secondary button--tiny"
              onClick={() => updateObject(object.id, (current) => current.type === 'image' ? ({
                ...current,
                crop: {
                  ...current.crop,
                  x: 0,
                  y: 0,
                  width: 1,
                  height: 1,
                  focalPointX: 0.5,
                  focalPointY: 0.5,
                },
              }) : current)}
            >
              Reset crop
            </button>
          </div>
        </div>
      ) : null}

      {object.type === 'shape' ? (
        <div className="pane-section">
          <h3>Surface styling</h3>
          <div className="shape-fill-preview" style={{ background: resolvedShape?.fillCss ?? object.fill }} aria-hidden="true" />
          <div className="inspector-grid inspector-grid--two-up">
            <label className="inspector-field">
              <span>Fill mode</span>
              <select
                value={object.fillMode}
                onChange={(event) =>
                  updateObject(object.id, (current) =>
                    current.type === 'shape'
                      ? ({
                          ...current,
                          fillMode: event.target.value as 'solid' | 'gradient',
                          gradient: event.target.value === 'gradient'
                            ? current.gradient ?? {
                                type: 'linear',
                                startColor: current.fill,
                                endColor: deriveGradientEndColor(current.fill),
                                direction: 'topToBottom',
                              }
                            : current.gradient,
                        })
                      : current,
                  )
                }
              >
                <option value="solid">Solid</option>
                <option value="gradient">Gradient</option>
              </select>
            </label>
            <NumberField
              label="Radius"
              value={object.cornerRadius}
              onCommit={(nextValue) => updateObject(object.id, (current) => current.type === 'shape' ? ({ ...current, cornerRadius: Math.max(0, Math.round(nextValue)) }) : current)}
            />
          </div>
          {object.fillMode === 'solid' ? (
            <TextField
              label="Fill"
              value={object.fill}
              onCommit={(nextValue) => updateObject(object.id, (current) => current.type === 'shape' ? ({ ...current, fill: nextValue || current.fill }) : current)}
            />
          ) : (
            <div className="inspector-grid inspector-grid--two-up">
              <TextField
                label="Start color"
                value={object.gradient?.startColor ?? object.fill}
                onCommit={(nextValue) =>
                  updateObject(object.id, (current) =>
                    current.type === 'shape'
                      ? ({
                          ...current,
                          gradient: {
                            type: 'linear',
                            startColor: nextValue || current.gradient?.startColor || current.fill,
                            endColor: current.gradient?.endColor ?? deriveGradientEndColor(current.fill),
                            direction: current.gradient?.direction ?? 'topToBottom',
                          },
                        })
                      : current,
                  )
                }
              />
              <TextField
                label="End color"
                value={object.gradient?.endColor ?? deriveGradientEndColor(object.fill)}
                onCommit={(nextValue) =>
                  updateObject(object.id, (current) =>
                    current.type === 'shape'
                      ? ({
                          ...current,
                          gradient: {
                            type: 'linear',
                            startColor: current.gradient?.startColor ?? current.fill,
                            endColor: nextValue || current.gradient?.endColor || deriveGradientEndColor(current.fill),
                            direction: current.gradient?.direction ?? 'topToBottom',
                          },
                        })
                      : current,
                  )
                }
              />
              <label className="inspector-field">
                <span>Direction</span>
                <select
                  value={object.gradient?.direction ?? 'topToBottom'}
                  onChange={(event) =>
                    updateObject(object.id, (current) =>
                      current.type === 'shape'
                        ? ({
                            ...current,
                            gradient: {
                              type: 'linear',
                              startColor: current.gradient?.startColor ?? current.fill,
                              endColor: current.gradient?.endColor ?? deriveGradientEndColor(current.fill),
                              direction: event.target.value as 'topToBottom' | 'leftToRight' | 'diagonal',
                            },
                          })
                        : current,
                    )
                  }
                >
                  <option value="topToBottom">Top to bottom</option>
                  <option value="leftToRight">Left to right</option>
                  <option value="diagonal">Diagonal</option>
                </select>
              </label>
            </div>
          )}
          <label className="inspector-field inspector-field--checkbox">
            <span>Stroke</span>
            <input
              type="checkbox"
              checked={Boolean(object.stroke)}
              onChange={(event) =>
                updateObject(object.id, (current) =>
                  current.type === 'shape'
                    ? ({
                        ...current,
                        stroke: event.target.checked
                          ? current.stroke ?? { width: 1, color: '#111827' }
                          : null,
                      })
                    : current,
                )
              }
            />
          </label>
          {object.stroke ? (
            <div className="inspector-grid inspector-grid--two-up">
              <TextField
                label="Stroke color"
                value={object.stroke.color}
                onCommit={(nextValue) =>
                  updateObject(object.id, (current) =>
                    current.type === 'shape' && current.stroke
                      ? ({
                          ...current,
                          stroke: {
                            ...current.stroke,
                            color: nextValue || current.stroke.color,
                          },
                        })
                      : current,
                  )
                }
              />
              <NumberField
                label="Stroke width"
                value={object.stroke.width}
                onCommit={(nextValue) =>
                  updateObject(object.id, (current) =>
                    current.type === 'shape' && current.stroke
                      ? ({
                          ...current,
                          stroke: {
                            ...current.stroke,
                            width: Math.max(1, Math.round(nextValue)),
                          },
                        })
                      : current,
                  )
                }
              />
            </div>
          ) : null}
          <label className="inspector-field inspector-field--checkbox">
            <span>Shadow</span>
            <input
              type="checkbox"
              checked={Boolean(object.shadow)}
              onChange={(event) =>
                updateObject(object.id, (current) =>
                  current.type === 'shape'
                    ? ({
                        ...current,
                        shadow: event.target.checked
                          ? current.shadow ?? { x: 0, y: 12, blur: 24, spread: 0, color: 'rgba(15, 23, 42, 0.16)' }
                          : null,
                      })
                    : current,
                )
              }
            />
          </label>
          {object.shadow ? (
            <>
              <div className="inspector-grid inspector-grid--two-up">
                <NumberField
                  label="Shadow X"
                  value={object.shadow.x}
                  onCommit={(nextValue) =>
                    updateObject(object.id, (current) =>
                      current.type === 'shape' && current.shadow
                        ? ({ ...current, shadow: { ...current.shadow, x: Math.round(nextValue) } })
                        : current,
                    )
                  }
                />
                <NumberField
                  label="Shadow Y"
                  value={object.shadow.y}
                  onCommit={(nextValue) =>
                    updateObject(object.id, (current) =>
                      current.type === 'shape' && current.shadow
                        ? ({ ...current, shadow: { ...current.shadow, y: Math.round(nextValue) } })
                        : current,
                    )
                  }
                />
                <NumberField
                  label="Blur"
                  value={object.shadow.blur}
                  onCommit={(nextValue) =>
                    updateObject(object.id, (current) =>
                      current.type === 'shape' && current.shadow
                        ? ({ ...current, shadow: { ...current.shadow, blur: Math.max(0, Math.round(nextValue)) } })
                        : current,
                    )
                  }
                />
                <NumberField
                  label="Spread"
                  value={object.shadow.spread}
                  onCommit={(nextValue) =>
                    updateObject(object.id, (current) =>
                      current.type === 'shape' && current.shadow
                        ? ({ ...current, shadow: { ...current.shadow, spread: Math.round(nextValue) } })
                        : current,
                    )
                  }
                />
              </div>
              <TextField
                label="Shadow color"
                value={object.shadow.color}
                onCommit={(nextValue) =>
                  updateObject(object.id, (current) =>
                    current.type === 'shape' && current.shadow
                      ? ({ ...current, shadow: { ...current.shadow, color: nextValue || current.shadow.color } })
                      : current,
                  )
                }
              />
            </>
          ) : null}
        </div>
      ) : null}

      <div className="pane-section">
        <h3>Token bindings</h3>
        <div className="inspector-grid inspector-grid--two-up">
          {object.type === 'text' ? (
            <>
              <TokenBindingField label="Typography token" value={object.tokenBindings.typography ?? object.tokenBindings.fontFamily} options={typographyOptions} onCommit={(tokenId) => bindTokenToObject(object.id, 'typography', tokenId)} status={getBindingStatus(object, 'typography', activeTheme)} />
              <TokenBindingField label="Color token" value={object.tokenBindings.color} options={colorOptions} onCommit={(tokenId) => bindTokenToObject(object.id, 'color', tokenId)} status={getBindingStatus(object, 'color', activeTheme)} />
            </>
          ) : null}
          {object.type === 'shape' ? (
            <>
              <TokenBindingField label="Fill token" value={object.tokenBindings.fill} options={surfaceOptions} onCommit={(tokenId) => bindTokenToObject(object.id, 'fill', tokenId)} status={getBindingStatus(object, 'fill', activeTheme)} />
              <TokenBindingField label="Radius token" value={object.tokenBindings.radius} options={radiusOptions} onCommit={(tokenId) => bindTokenToObject(object.id, 'radius', tokenId)} status={getBindingStatus(object, 'radius', activeTheme)} />
              <TokenBindingField label="Shadow token" value={object.tokenBindings.shadow} options={shadowOptions} onCommit={(tokenId) => bindTokenToObject(object.id, 'shadow', tokenId)} status={getBindingStatus(object, 'shadow', activeTheme)} />
              <TokenBindingField label="Border token" value={object.tokenBindings.border} options={borderOptions} onCommit={(tokenId) => bindTokenToObject(object.id, 'border', tokenId)} status={getBindingStatus(object, 'border', activeTheme)} />
            </>
          ) : null}
          {object.type === 'image' ? (
            <>
              <TokenBindingField label="Radius token" value={object.tokenBindings.radius} options={radiusOptions} onCommit={(tokenId) => bindTokenToObject(object.id, 'radius', tokenId)} status={getBindingStatus(object, 'radius', activeTheme)} />
              <TokenBindingField label="Shadow token" value={object.tokenBindings.shadow} options={shadowOptions} onCommit={(tokenId) => bindTokenToObject(object.id, 'shadow', tokenId)} status={getBindingStatus(object, 'shadow', activeTheme)} />
            </>
          ) : null}
        </div>
      </div>

      <div className="pane-section">
        <h3>Arrange</h3>
        <div className="button-row button-row--wrap">
          <button type="button" className="button button--secondary button--tiny" onClick={() => moveObjectInStack(object.id, 'front')}>
            Bring front
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={() => moveObjectInStack(object.id, 'forward')}>
            Forward
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={() => moveObjectInStack(object.id, 'backward')}>
            Backward
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={() => moveObjectInStack(object.id, 'back')}>
            Send back
          </button>
        </div>
      </div>

      <div className="pane-section">
        <h3>Object actions</h3>
        <div className="button-row button-row--wrap">
          <button type="button" className="button button--secondary button--tiny" onClick={duplicateSelectedObjects}>
            Duplicate
          </button>
          <button type="button" className="button button--danger button--tiny" onClick={deleteSelectedObjects}>
            Delete
          </button>
        </div>
        <dl className="property-list">
          <div>
            <dt>Owner</dt>
            <dd>{object.ownerType}</dd>
          </div>
          <div>
            <dt>Updated</dt>
            <dd>{formatTimestamp(object.updatedAt)}</dd>
          </div>
        </dl>
      </div>
    </>
  );
}

export function SlidesInspectorPane() {
  const { projectFile, selection, createSlide, renameSlide, moveSlide, deleteSlide, duplicateSlide, duplicateSlideAsVariant, setPreferredVariant, setSlideBackgroundToken, applyShellToSlide } = useAppState();
  if (!projectFile) {
    return null;
  }

  const selectedSlide = selection.selectedSlideId ? projectFile.slides[selection.selectedSlideId] : null;
  const slideSize = selectedSlide ? projectFile.slideSizes[selectedSlide.slideSizeId] : null;
  const selectedObjectId = selection.selectedObjectIds[0] ?? null;
  const activeTheme = getActiveTheme(projectFile);
  const backgroundOptions = getThemeTokenOptions(activeTheme, ['surface', 'color']);
  const selectedShell = selectedSlide?.shellId ? projectFile.shells[selectedSlide.shellId] : null;
  const selectedSlideOverrideBucket = selectedSlide?.shellId
    ? (selectedSlide.localOverrides?.[selectedSlide.shellId] as { hiddenObjectIds?: string[]; styleOverrides?: Array<{ objectId: string; property: string; value: unknown }> } | undefined)
    : undefined;
  const hiddenShellObjectCount = selectedSlideOverrideBucket?.hiddenObjectIds?.length ?? 0;
  const styleOverrideCount = selectedSlideOverrideBucket?.styleOverrides?.length ?? 0;
  const inheritedShellObjectCount = selectedShell?.objectIds.length ?? 0;

  if (selectedObjectId) {
    return (
      <div className="pane-stack">
        <SelectedObjectInspector objectId={selectedObjectId} />
      </div>
    );
  }

  return (
    <div className="pane-stack">
      <div className="pane-section">
        <h3>Slide settings</h3>
        {selectedSlide ? (
          <>
            <TextField label="Slide name" value={selectedSlide.name} onCommit={(nextValue) => renameSlide(selectedSlide.id, nextValue)} />
            <dl className="property-list">
              <div>
                <dt>Size</dt>
                <dd>
                  {slideSize?.name} · {slideSize?.width} × {slideSize?.height}
                </dd>
              </div>
              <div>
                <dt>Shell</dt>
                <dd>{selectedSlide.shellId ? projectFile.shells[selectedSlide.shellId]?.name : 'None assigned yet'}</dd>
              </div>
              <div>
                <dt>Objects</dt>
                <dd>{selectedSlide.objectIds.length}</dd>
              </div>
              <div>
                <dt>Ownership</dt>
                <dd>
                  {selectedSlide.shellId
                    ? `${selectedSlide.objectIds.length} local · ${inheritedShellObjectCount} inherited`
                    : `${selectedSlide.objectIds.length} local only`}
                </dd>
              </div>
              <div>
                <dt>Overrides</dt>
                <dd>
                  {selectedSlide.shellId
                    ? `${hiddenShellObjectCount} hidden · ${styleOverrideCount} style override${styleOverrideCount === 1 ? '' : 's'}`
                    : 'No shell overrides'}
                </dd>
              </div>
              <div>
                <dt>Variant group</dt>
                <dd>{selectedSlide.variantGroupId ? projectFile.variantGroups[selectedSlide.variantGroupId]?.name ?? 'Variant group' : 'Not in a variant group'}</dd>
              </div>
            </dl>
            {selectedSlide.shellId ? (
              <p className="ownership-callout">
                Shell-owned objects can be inspected in Slides, but reusable edits belong in the Shells workspace. Hidden shell objects and local style overrides are tracked here per slide.
              </p>
            ) : null}
            <div className="inspector-grid inspector-grid--two-up">
              <label className="inspector-field">
                <span>Assigned shell</span>
                <select value={selectedSlide.shellId ?? ''} onChange={(event) => applyShellToSlide(selectedSlide.id, event.target.value || null)}>
                  <option value="">No shell</option>
                  {projectFile.project.shellOrder.map((shellId) => (
                    <option key={shellId} value={shellId}>{projectFile.shells[shellId]?.name ?? shellId}</option>
                  ))}
                </select>
              </label>
              <TokenSelect
                label="Background token"
                value={selectedSlide.background.surfaceToken}
                options={backgroundOptions}
                onCommit={(tokenId) => {
                  if (tokenId) {
                    setSlideBackgroundToken(selectedSlide.id, tokenId);
                  }
                }}
              />
            </div>
            <div className="button-row button-row--wrap">
              <button type="button" className="button button--secondary button--tiny" onClick={createSlide}>New slide</button>
              <button type="button" className="button button--secondary button--tiny" onClick={() => duplicateSlide(selectedSlide.id)}>Duplicate</button>
              <button type="button" className="button button--secondary button--tiny" onClick={() => duplicateSlideAsVariant(selectedSlide.id)}>Duplicate as variant</button>
              <button type="button" className="button button--secondary button--tiny" onClick={() => moveSlide(selectedSlide.id, 'up')}>Move up</button>
              <button type="button" className="button button--secondary button--tiny" onClick={() => moveSlide(selectedSlide.id, 'down')}>Move down</button>
              <button type="button" className="button button--danger button--tiny" onClick={() => deleteSlide(selectedSlide.id)} disabled={projectFile.project.slideOrder.length <= 1}>Delete</button>
            </div>
          </>
        ) : (
          <p>No slide selected.</p>
        )}
      </div>

      <div className="pane-section">
        <h3>Variant workflow</h3>
        {selectedSlide?.variantGroupId ? (
          (() => {
            const group = projectFile.variantGroups[selectedSlide.variantGroupId ?? ''];
            if (!group) {
              return <p>This slide points to a missing variant group.</p>;
            }
            const isPreferred = group.preferredSlideId === selectedSlide.id;
            return (
              <>
                <dl className="property-list">
                  <div>
                    <dt>Group</dt>
                    <dd>{group.name}</dd>
                  </div>
                  <div>
                    <dt>Slides</dt>
                    <dd>{group.slideIds.length}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>{isPreferred ? 'Preferred version' : 'Alternate version'}</dd>
                  </div>
                </dl>
                {!isPreferred ? (
                  <button type="button" className="button button--secondary button--tiny" onClick={() => setPreferredVariant(group.id, selectedSlide.id)}>
                    Mark as preferred
                  </button>
                ) : null}
              </>
            );
          })()
        ) : (
          <p>Duplicate this slide as a variant to add it to a structured comparison group.</p>
        )}
      </div>
    </div>
  );
}
