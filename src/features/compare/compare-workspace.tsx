import { useEffect, useLayoutEffect, useMemo, useState, type CSSProperties } from 'react';
import { formatTimestamp } from '../../lib/date';
import { useAppState } from '../../state/app-context';
import { buildComparePreferencePatch, resolveCompareSelection } from './compare-state';
import {
  getActiveTheme,
  resolveImagePresentation,
  resolveShapeBorderRadius,
  resolveShapePresentation,
  resolveSlideBackground,
  resolveTextPresentation,
} from '../../domain/theme';
import type { SceneObject, SlideEntity, SlideScopeProjectFile, UiPreferences } from '../../domain/schema';

function useElementSize<T extends HTMLElement>() {
  const [element, setElement] = useState<T | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    if (!element) {
      return;
    }

    const updateSize = () => {
      setSize({ width: element.clientWidth, height: element.clientHeight });
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return { ref: setElement, size };
}

function isRenderableObject(object: SceneObject | undefined | null): object is SceneObject {
  return Boolean(object && object.visible);
}

function getRenderedObjects(projectFile: SlideScopeProjectFile, slide: SlideEntity): SceneObject[] {
  const shellOverride = slide.shellId
    ? (slide.localOverrides?.[slide.shellId] as
        | {
            hiddenObjectIds?: string[];
            styleOverrides?: Array<{ objectId: string; property: string; value: unknown }>;
          }
        | undefined)
    : undefined;
  const hiddenIds = new Set(shellOverride?.hiddenObjectIds ?? []);
  const styleOverrides = shellOverride?.styleOverrides ?? [];

  const shellObjects = slide.shellId
    ? (projectFile.shells[slide.shellId]?.objectIds ?? [])
        .map((objectId) => projectFile.objects[objectId])
        .filter(isRenderableObject)
        .filter((object) => !hiddenIds.has(object.id))
        .map((object) => {
          const overrides = styleOverrides.filter((entry) => entry.objectId === object.id);
          if (overrides.length === 0) {
            return object;
          }

          let nextObject: SceneObject = { ...object } as SceneObject;
          overrides.forEach((entry) => {
            nextObject = { ...nextObject, [entry.property]: entry.value } as SceneObject;
          });
          return nextObject;
        })
    : [];

  const localObjects = slide.objectIds
    .map((objectId) => projectFile.objects[objectId])
    .filter(isRenderableObject);

  return [...shellObjects, ...localObjects].sort((left, right) => left.zIndex - right.zIndex);
}

function describeSlide(projectFile: SlideScopeProjectFile, slide: SlideEntity) {
  const shell = slide.shellId ? projectFile.shells[slide.shellId] : null;
  return `${slide.objectIds.length} local objects${shell ? ` · shell ${shell.name}` : ''}`;
}

function CompareSlideSurface({
  projectFile,
  slide,
  zoomLevel,
  zoomMode,
  label,
}: {
  projectFile: SlideScopeProjectFile;
  slide: SlideEntity | null;
  zoomLevel: number;
  zoomMode: 'fit' | 'custom';
  label: string;
}) {
  const { ref: viewportRef, size: viewportSize } = useElementSize<HTMLDivElement>();
  const theme = getActiveTheme(projectFile);

  const slideSize = slide ? projectFile.slideSizes[slide.slideSizeId] : null;
  const fitScale = useMemo(() => {
    if (!slideSize || !viewportSize.width || !viewportSize.height) {
      return 1;
    }

    const safeWidth = Math.max(160, viewportSize.width - 120);
    const safeHeight = Math.max(160, viewportSize.height - 140);
    return Math.max(0.1, Math.min(safeWidth / slideSize.width, safeHeight / slideSize.height));
  }, [slideSize, viewportSize.height, viewportSize.width]);

  const displayScale = zoomMode === 'fit' ? fitScale : zoomLevel;
  const stageWidth = slideSize ? Math.max(viewportSize.width, slideSize.width * displayScale + 160) : viewportSize.width;
  const stageHeight = slideSize ? Math.max(viewportSize.height, slideSize.height * displayScale + 160) : viewportSize.height;
  const renderedObjects = useMemo(() => (slide ? getRenderedObjects(projectFile, slide) : []), [projectFile, slide]);

  if (!slide || !slideSize) {
    return (
      <article className="compare-surface">
        <header className="compare-surface__header">
          <span className="section-eyebrow">{label}</span>
          <strong>No slide selected</strong>
        </header>
        <div className="empty-callout empty-callout--large" data-empty-state-id="compare:no-slide-pair-selected">
          <strong>Select a slide to compare</strong>
          <span>Choose a left and right slide pair from the compare controls.</span>
        </div>
      </article>
    );
  }

  const slideFrameStyle: CSSProperties = {
    width: slideSize.width * displayScale,
    height: slideSize.height * displayScale,
  };

  const slideBoundaryStyle: CSSProperties = {
    width: slideSize.width,
    height: slideSize.height,
    background: resolveSlideBackground(slide, theme),
    transform: `scale(${displayScale})`,
    transformOrigin: 'top left',
  };

  return (
    <article className="compare-surface">
      <header className="compare-surface__header">
        <div>
          <span className="section-eyebrow">{label}</span>
          <strong>{slide.name}</strong>
        </div>
        <span>{describeSlide(projectFile, slide)}</span>
      </header>

      <div ref={viewportRef} className="compare-surface__viewport">
        <div className="compare-surface__stage" style={{ minWidth: stageWidth, minHeight: stageHeight }}>
          <div className="compare-slide-frame" style={slideFrameStyle}>
            <div className="canvas-slide compare-canvas-slide" style={slideBoundaryStyle}>
            {renderedObjects.map((object) => {
              const objectStyle: CSSProperties = {
                left: object.x,
                top: object.y,
                width: object.width,
                height: object.height,
                opacity: object.opacity,
                zIndex: object.zIndex,
                transform: object.rotation ? `rotate(${object.rotation}deg)` : undefined,
              };

              if (object.type === 'text') {
                const resolvedText = resolveTextPresentation(theme, object);
                return (
                  <div key={object.id} className={`canvas-object canvas-object--text ${object.ownerType === 'shell' ? 'canvas-object--shell-owned' : ''}`} style={objectStyle}>
                    <div
                      className="canvas-object__text"
                      style={{
                        color: resolvedText.color,
                        fontFamily: resolvedText.fontFamily,
                        fontSize: resolvedText.fontSize,
                        fontWeight: resolvedText.fontWeight,
                        lineHeight: resolvedText.lineHeight,
                        letterSpacing: resolvedText.letterSpacing,
                        textAlign: object.textAlign,
                        padding: `${object.padding.top}px ${object.padding.right}px ${object.padding.bottom}px ${object.padding.left}px`,
                      }}
                    >
                      {object.content}
                    </div>
                  </div>
                );
              }

              if (object.type === 'image') {
                const asset = projectFile.assets[object.assetId];
                const resolvedImage = resolveImagePresentation(theme, object);
                return (
                  <div key={object.id} className={`canvas-object canvas-object--image ${object.ownerType === 'shell' ? 'canvas-object--shell-owned' : ''}`} style={objectStyle}>
                    {asset ? (
                      <img
                        className="canvas-object__image"
                        alt={object.altText || object.name}
                        draggable={false}
                        src={asset.pathOrUri}
                        style={{
                          objectFit: resolvedImage.objectFit,
                          borderRadius: resolvedImage.radius,
                          boxShadow: resolvedImage.shadow,
                          objectPosition: resolvedImage.objectPosition,
                          transform: resolvedImage.transform,
                          transformOrigin: resolvedImage.transformOrigin,
                        }}
                      />
                    ) : (
                      <div className="canvas-image-missing">Missing asset</div>
                    )}
                  </div>
                );
              }

              const resolvedShape = resolveShapePresentation(theme, object);
              return (
                <div key={object.id} className={`canvas-object canvas-object--shape ${object.ownerType === 'shell' ? 'canvas-object--shell-owned' : ''}`} style={objectStyle}>
                  <div
                    className="canvas-object__surface"
                    style={{
                      background: resolvedShape.fillCss,
                      borderRadius: resolveShapeBorderRadius(object, resolvedShape.radius),
                      border: object.stroke ? `${object.stroke.width}px solid ${resolvedShape.borderColor}` : 'none',
                      boxShadow: resolvedShape.shadow,
                    }}
                  />
                </div>
              );
            })}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

export function CompareLeftPane() {
  const { projectFile, selection, uiPreferences, updateUiPreferences } = useAppState();
  if (!projectFile) {
    return null;
  }

  const compare = resolveCompareSelection(projectFile, selection.selectedSlideId, uiPreferences);

  return (
    <div className="pane-stack">
      <div className="pane-section">
        <div className="pane-section__header-row">
          <h3>Compare pair</h3>
          <span className="eyebrow-count">2-up</span>
        </div>

        <label className="field-label" htmlFor="compare-left-slide">Left slide</label>
        <select
          id="compare-left-slide"
          className="input-field"
          value={compare.primarySlideId ?? ''}
          onChange={(event) => updateUiPreferences({ comparePrimarySlideId: event.target.value || null })}
        >
          {projectFile.project.slideOrder.map((slideId) => {
            const slide = projectFile.slides[slideId];
            return <option key={slide.id} value={slide.id}>{slide.name}</option>;
          })}
        </select>

        <label className="field-label" htmlFor="compare-right-slide">Right slide</label>
        <select
          id="compare-right-slide"
          className="input-field"
          value={compare.secondarySlideId ?? ''}
          onChange={(event) => updateUiPreferences({ compareSecondarySlideId: event.target.value || null })}
        >
          <option value="">{projectFile.project.slideOrder.length > 1 ? 'Auto next comparable slide' : 'No second slide available'}</option>
          {projectFile.project.slideOrder.map((slideId) => {
            const slide = projectFile.slides[slideId];
            return <option key={slide.id} value={slide.id}>{slide.name}</option>;
          })}
        </select>

        <div className="button-row button-row--wrap">
          <button
            type="button"
            className="button button--secondary button--tiny"
            onClick={() =>
              updateUiPreferences({
                comparePrimarySlideId: compare.secondarySlideId,
                compareSecondarySlideId: compare.primarySlideId,
              })
            }
          >
            Swap
          </button>
          <button
            type="button"
            className="button button--secondary button--tiny"
            onClick={() => updateUiPreferences({ compareZoomMode: 'fit', compareZoomLevel: 1 })}
          >
            Reset zoom
          </button>
        </div>
      </div>

      <div className="pane-section">
        <div className="pane-section__header-row">
          <h3>Variant context</h3>
          <span className="eyebrow-count">{compare.sharedVariantGroup ? compare.sharedVariantGroup.slideIds.length : 0}</span>
        </div>
        {compare.sharedVariantGroup ? (
          <div className="list-stack">
            <div className="list-card list-card--group">
              <span className="list-card__eyebrow">Shared group</span>
              <strong>{compare.sharedVariantGroup.name}</strong>
              <span>Preferred: {projectFile.slides[compare.sharedVariantGroup.preferredSlideId ?? '']?.name ?? 'None'}</span>
            </div>
          </div>
        ) : (
          <p>The selected pair does not share a variant group yet. Compare still works, but preferred-variant actions are hidden.</p>
        )}
      </div>
    </div>
  );
}

export function CompareRightPane() {
  const { projectFile, selection, uiPreferences, setPreferredVariant } = useAppState();
  if (!projectFile) {
    return null;
  }

  const compare = resolveCompareSelection(projectFile, selection.selectedSlideId, uiPreferences);
  const sharedGroup = compare.sharedVariantGroup;
  const leftPreferred = Boolean(sharedGroup && sharedGroup.preferredSlideId === compare.primarySlideId);
  const rightPreferred = Boolean(sharedGroup && sharedGroup.preferredSlideId === compare.secondarySlideId);

  return (
    <div className="pane-stack">
      <div className="pane-section">
        <div className="pane-section__header-row">
          <h3>Compare details</h3>
          <span className="eyebrow-count">{uiPreferences.compareZoomMode === 'fit' ? 'Fit' : `${Math.round(uiPreferences.compareZoomLevel * 100)}%`}</span>
        </div>
        <dl className="property-list">
          <div>
            <dt>Left</dt>
            <dd>{compare.primarySlide?.name ?? 'None'}</dd>
          </div>
          <div>
            <dt>Right</dt>
            <dd>{compare.secondarySlide?.name ?? 'None'}</dd>
          </div>
          <div>
            <dt>Shared variants</dt>
            <dd>{sharedGroup ? sharedGroup.name : 'No'}</dd>
          </div>
          <div>
            <dt>Pair status</dt>
            <dd>{compare.primarySlide && compare.secondarySlide ? 'Ready for compare' : 'Needs a second slide'}</dd>
          </div>
        </dl>
      </div>

      {sharedGroup ? (
        <div className="pane-section">
          <div className="pane-section__header-row">
            <h3>Preferred version</h3>
            <span className="eyebrow-count">1</span>
          </div>
          <div className="button-row button-row--wrap">
            <button
              type="button"
              className={`button button--tiny ${leftPreferred ? 'button--primary' : 'button--secondary'}`}
              disabled={!compare.primarySlideId || leftPreferred}
              onClick={() => compare.primarySlideId && setPreferredVariant(sharedGroup.id, compare.primarySlideId)}
            >
              Prefer left
            </button>
            <button
              type="button"
              className={`button button--tiny ${rightPreferred ? 'button--primary' : 'button--secondary'}`}
              disabled={!compare.secondarySlideId || rightPreferred}
              onClick={() => compare.secondarySlideId && setPreferredVariant(sharedGroup.id, compare.secondarySlideId)}
            >
              Prefer right
            </button>
          </div>
          <p>The preferred slide persists with the variant group and now gives Compare a real decision path instead of a placeholder shell.</p>
        </div>
      ) : null}

      <div className="pane-section">
        <div className="pane-section__header-row">
          <h3>Metadata</h3>
          <span className="eyebrow-count">2</span>
        </div>
        <dl className="property-list">
          <div>
            <dt>Left updated</dt>
            <dd>{compare.primarySlide ? formatTimestamp(compare.primarySlide.updatedAt) : '—'}</dd>
          </div>
          <div>
            <dt>Right updated</dt>
            <dd>{compare.secondarySlide ? formatTimestamp(compare.secondarySlide.updatedAt) : '—'}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

export function CompareWorkspace() {
  const { projectFile, selection, uiPreferences, updateUiPreferences } = useAppState();
  if (!projectFile) {
    return null;
  }

  const compare = resolveCompareSelection(projectFile, selection.selectedSlideId, uiPreferences);

  useEffect(() => {
    const patch = buildComparePreferencePatch(uiPreferences, compare);
    if (Object.keys(patch).length > 0) {
      updateUiPreferences(patch);
    }
  }, [compare, uiPreferences, updateUiPreferences]);

  return (
    <section className="workspace-surface workspace-surface--stacked compare-workspace">
      <div className="workspace-header compare-workspace__header">
        <div>
          <span className="section-eyebrow">Compare workspace</span>
          <h1>Side-by-side variant review</h1>
          <p className="workspace-header__supporting">{compare.primarySlide && compare.secondarySlide ? 'Comparing two saved slide states with shared rendering rules.' : 'Select a second slide to complete the compare pair.'}</p>
        </div>
        <div className="button-row button-row--wrap">
          <button
            type="button"
            className="button button--secondary button--tiny"
            onClick={() => updateUiPreferences({ compareZoomMode: 'custom', compareZoomLevel: Math.max(0.5, Number((((uiPreferences.compareZoomMode === 'fit' ? 1 : uiPreferences.compareZoomLevel) - 0.05)).toFixed(2))) })}
          >
            -
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={() => updateUiPreferences({ compareZoomMode: 'fit', compareZoomLevel: 1 })}>
            Fit
          </button>
          <button
            type="button"
            className="button button--secondary button--tiny"
            onClick={() => updateUiPreferences({ compareZoomMode: 'custom', compareZoomLevel: Math.min(2.5, Number((((uiPreferences.compareZoomMode === 'fit' ? 1 : uiPreferences.compareZoomLevel) + 0.05)).toFixed(2))) })}
          >
            +
          </button>
          <span className="compare-zoom-readout">{uiPreferences.compareZoomMode === 'fit' ? 'Fit' : `${Math.round(uiPreferences.compareZoomLevel * 100)}%`}</span>
        </div>
      </div>

      <div className="compare-shell-grid compare-shell-grid--live">
        <CompareSlideSurface projectFile={projectFile} slide={compare.primarySlide} zoomLevel={uiPreferences.compareZoomLevel} zoomMode={uiPreferences.compareZoomMode} label="Variant A" />
        <CompareSlideSurface projectFile={projectFile} slide={compare.secondarySlide} zoomLevel={uiPreferences.compareZoomLevel} zoomMode={uiPreferences.compareZoomMode} label="Variant B" />
      </div>
    </section>
  );
}
