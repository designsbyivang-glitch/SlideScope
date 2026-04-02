import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ChangeEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { getActiveTheme, resolveImagePresentation, resolveShapeBorderRadius, resolveShapePresentation, resolveTextPresentation } from '../../domain/theme';
import type { SceneObject } from '../../domain/schema';
import { useAppState } from '../../state/app-context';

function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }
    const update = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { ref, size };
}

function getMinimum(object: SceneObject) {
  if (object.type === 'text') return { width: 80, height: 32 };
  if (object.type === 'image') return { width: 48, height: 48 };
  return { width: 24, height: 24 };
}

export function ShellWorkspace() {
  const {
    projectFile,
    uiPreferences,
    shellSelectionIds,
    setSelectedShellObjectIds,
    clearShellObjectSelection,
    addShellTextObject,
    addShellShapeObject,
    addShellImageObject,
    updateObject,
    addShellRegion,
    updateUiPreferences,
  } = useAppState();

  const { ref: viewportRef, size } = useElementSize<HTMLDivElement>();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragState, setDragState] = useState<{ pointerId: number; objectId: string; startX: number; startY: number; originX: number; originY: number } | null>(null);

  if (!projectFile) return null;

  const shellId = uiPreferences.selectedShellId ?? projectFile.project.defaultShellId ?? projectFile.project.shellOrder[0] ?? null;
  if (!shellId) {
    return (
      <section className="workspace-surface workspace-surface--stacked">
        <div className="empty-callout empty-callout--large" data-empty-state-id="shells:no-shell-selected">
          <strong>No shell selected</strong>
          <span>Create or select a shell to edit its reusable structure.</span>
        </div>
      </section>
    );
  }

  const shell = projectFile.shells[shellId];
  if (!shell) {
    return null;
  }

  const slideSize = projectFile.slideSizes[shell.slideSizeId];
  const theme = getActiveTheme(projectFile);
  const shellObjects = shell.objectIds
    .map((objectId) => projectFile.objects[objectId])
    .filter((object): object is SceneObject => Boolean(object) && object.visible)
    .sort((a, b) => a.zIndex - b.zIndex);

  const fitScale = useMemo(() => {
    if (!slideSize || !size.width || !size.height) return 1;
    const safeWidth = Math.max(220, size.width - 112);
    const safeHeight = Math.max(220, size.height - 112);
    return Math.max(0.2, Math.min(safeWidth / slideSize.width, safeHeight / slideSize.height));
  }, [size.height, size.width, slideSize]);

  const displayScale = uiPreferences.shellZoomMode === 'fit' ? fitScale : uiPreferences.shellZoomLevel;
  const displayZoomPercent = Math.round(displayScale * 100);
  const scaledWidth = slideSize.width * displayScale;
  const scaledHeight = slideSize.height * displayScale;

  const handleZoomChange = (nextZoomLevel: number) => {
    updateUiPreferences({
      shellZoomMode: 'custom',
      shellZoomLevel: Math.min(3, Math.max(0.25, Number(nextZoomLevel.toFixed(2)))),
    });
  };

  const handleFit = () => {
    updateUiPreferences({ shellZoomMode: 'fit', shellZoomLevel: 1 });
  };

  const handleActualSize = () => {
    updateUiPreferences({ shellZoomMode: 'custom', shellZoomLevel: 1 });
  };

  const onObjectPointerDown = (event: ReactPointerEvent<HTMLDivElement>, objectId: string) => {
    event.stopPropagation();
    setSelectedShellObjectIds([objectId]);
    const object = projectFile.objects[objectId];
    if (!object || object.locked) return;
    setDragState({
      pointerId: event.pointerId,
      objectId,
      startX: event.clientX,
      startY: event.clientY,
      originX: object.x,
      originY: object.y,
    });
  };

  const onViewportPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    const object = projectFile.objects[dragState.objectId];
    if (!object || object.locked) return;
    const deltaX = (event.clientX - dragState.startX) / displayScale;
    const deltaY = (event.clientY - dragState.startY) / displayScale;
    updateObject(dragState.objectId, (current) => ({
      ...current,
      x: Math.round(dragState.originX + deltaX),
      y: Math.round(dragState.originY + deltaY),
    }));
  };

  const onViewportPointerUp = () => {
    setDragState(null);
  };

  const handleAddImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('read failed'));
      reader.onerror = () => reject(reader.error ?? new Error('read failed'));
      reader.readAsDataURL(file);
    });
    const dimensions = await new Promise<{ width: number; height: number }>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () => reject(new Error('image failed'));
      image.src = dataUrl;
    });
    addShellImageObject(shellId, {
      name: file.name,
      dataUrl,
      width: dimensions.width,
      height: dimensions.height,
      fileSize: file.size,
    });
  };

  return (
    <section className="workspace-surface workspace-surface--stage workspace-surface--canvas">
      <div className="workspace-header workspace-header--compact workspace-header--shells">
        <div>
          <span className="section-eyebrow">Shells workspace</span>
          <h1>{shell.name}</h1>
          <p>Build reusable structure at full slide scale so shell regions and persistent framing stay readable while you edit.</p>
        </div>
      </div>

      <div className="canvas-toolbar canvas-toolbar--shells">
        <div className="canvas-toolbar__cluster">
          <button type="button" className="button button--secondary button--tiny" onClick={() => addShellTextObject(shellId)}>
            Add text
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={() => addShellShapeObject(shellId)}>
            Add surface
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={() => fileInputRef.current?.click()}>
            Add image
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={() => addShellRegion(shellId)}>
            Add region
          </button>
        </div>
        <div className="canvas-toolbar__cluster canvas-toolbar__cluster--zoom">
          <button type="button" className="button button--secondary button--tiny" onClick={() => handleZoomChange(displayScale - 0.05)}>
            −
          </button>
          <span className="workspace-badge workspace-badge--numeric">{displayZoomPercent}%</span>
          <button type="button" className="button button--secondary button--tiny" onClick={() => handleZoomChange(displayScale + 0.05)}>
            +
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={handleFit}>
            Fit
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={handleActualSize}>
            100%
          </button>
          <span className="workspace-badge">{shellObjects.length} shell objects</span>
        </div>
      </div>

      <div
        className="canvas-viewport shell-canvas-viewport"
        ref={viewportRef}
        onPointerMove={onViewportPointerMove}
        onPointerUp={onViewportPointerUp}
        onPointerLeave={onViewportPointerUp}
      >
        <input hidden ref={fileInputRef} type="file" accept="image/*" onChange={handleAddImage} />

        <div className="canvas-stage-meta shell-canvas-meta">
          <span>
            {slideSize.name} · {slideSize.width} × {slideSize.height}
          </span>
          <span>{shell.regions.length} regions</span>
          <span>{shellSelectionIds.length > 0 ? `${shellSelectionIds.length} selected` : 'No selection'}</span>
        </div>

        <div className="canvas-frame shell-canvas-frame">
          <div className="canvas-frame__size" style={{ width: scaledWidth, height: scaledHeight }}>
            <div
              className="canvas-slide shell-canvas-slide"
              onPointerDown={clearShellObjectSelection}
              style={{
                left: 0,
                top: 0,
                width: slideSize.width,
                height: slideSize.height,
                transform: `scale(${displayScale})`,
                transformOrigin: 'top left',
                background: '#FFFFFF',
              }}
            >
              <div className="shell-canvas-surface-tint" />

              {shell.regions.map((region) => (
                <div
                  key={region.id}
                  className="shell-region-overlay"
                  style={{ left: region.x, top: region.y, width: region.width, height: region.height } as CSSProperties}
                >
                  <span>{region.name}</span>
                </div>
              ))}

              {shellObjects.map((object) => {
                const isSelected = shellSelectionIds.includes(object.id);
                const textStyle = object.type === 'text' ? resolveTextPresentation(theme, object) : null;
                const shapeStyle = object.type === 'shape' ? resolveShapePresentation(theme, object) : null;
                const imageStyle = object.type === 'image' ? resolveImagePresentation(theme, object) : null;
                const asset = object.type === 'image' ? projectFile.assets[object.assetId] : null;
                return (
                  <div
                    key={object.id}
                    className={`canvas-object canvas-object--${object.type} canvas-object--shell-owned ${isSelected ? 'canvas-object--selected' : ''}`}
                    style={{ left: object.x, top: object.y, width: object.width, height: object.height, opacity: object.opacity, zIndex: object.zIndex } as CSSProperties}
                    onPointerDown={(event) => onObjectPointerDown(event, object.id)}
                    role="button"
                    tabIndex={0}
                  >
                    {object.type === 'shape' ? (
                      <div
                        className="canvas-object__surface"
                        style={{
                          background: shapeStyle?.fillCss ?? object.fill,
                          borderRadius: resolveShapeBorderRadius(object, shapeStyle?.radius ?? object.cornerRadius),
                          border: object.stroke ? `${object.stroke.width}px solid ${shapeStyle?.borderColor ?? object.stroke.color}` : 'none',
                          boxShadow: shapeStyle?.shadow ?? 'none',
                        }}
                      />
                    ) : null}
                    {object.type === 'text' ? (
                      <div
                        className="canvas-object__text"
                        style={{
                          color: textStyle?.color ?? object.color,
                          fontFamily: textStyle?.fontFamily ?? object.fontFamily,
                          fontSize: textStyle?.fontSize ?? object.fontSize,
                          fontWeight: textStyle?.fontWeight ?? object.fontWeight,
                          lineHeight: textStyle?.lineHeight ?? object.lineHeight,
                          letterSpacing: textStyle?.letterSpacing ?? object.letterSpacing,
                        }}
                      >
                        {object.content}
                      </div>
                    ) : null}
                    {object.type === 'image' && asset ? (
                      <img
                        className="canvas-object__image"
                        alt={object.altText || object.name}
                        src={asset.pathOrUri}
                        draggable={false}
                        style={{ objectFit: imageStyle?.objectFit ?? 'cover', borderRadius: imageStyle?.radius ?? object.cornerRadius, boxShadow: imageStyle?.shadow ?? 'none', objectPosition: imageStyle?.objectPosition, transform: imageStyle?.transform, transformOrigin: imageStyle?.transformOrigin }}
                      />
                    ) : null}
                    {isSelected ? <div className="canvas-selection-outline canvas-selection-outline--shell" /> : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
