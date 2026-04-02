import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent,
  type ChangeEvent,
} from 'react';
import { createAssetEntity, type ShapeInsertKind } from '../../domain/object-factories';
import { getGroupMemberIds, getObjectGroupId, isGroupedSelection, setObjectGroupId } from '../../domain/object-groups';
import { getActiveTheme, resolveImagePresentation, resolveShapeBorderRadius, resolveShapePresentation, resolveSlideBackground, resolveTextPresentation } from '../../domain/theme';
import type { ImageObject, SceneObject, SlideEntity, SlideScopeProjectFile } from '../../domain/schema';
import { createStableId } from '../../lib/id';
import { useAppState } from '../../state/app-context';
import {
  getEditableSelectionObjectIds,
  getNextSelectionAtPoint,
  getSelectionBounds,
  type Bounds,
} from './slide-selection-geometry';

type CanvasTool = 'select' | 'pan';
type ResizeDirection = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
type DistributionAxis = 'horizontal' | 'vertical';

interface DragState {
  pointerId: number;
  objectIds: string[];
  startClientX: number;
  startClientY: number;
  origins: Record<string, { x: number; y: number }>;
  bounds: Bounds;
}

interface ResizeState {
  pointerId: number;
  objectId: string;
  direction: ResizeDirection;
  startClientX: number;
  startClientY: number;
  originX: number;
  originY: number;
  originWidth: number;
  originHeight: number;
}

interface GuideState {
  vertical: number[];
  horizontal: number[];
}

interface InteractionBadge {
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }

    const updateSize = () => {
      setSize({
        width: element.clientWidth,
        height: element.clientHeight,
      });
    };

    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  return { ref, size };
}

function isRenderableObject(object: SceneObject | undefined | null): object is SceneObject {
  return Boolean(object && object.visible);
}

function sortObjects(projectFile: SlideScopeProjectFile, slide: SlideEntity): SceneObject[] {
  const shellOverride = slide.shellId ? (slide.localOverrides?.[slide.shellId] as { hiddenObjectIds?: string[]; styleOverrides?: Array<{ objectId: string; property: string; value: unknown }> } | undefined) : undefined;
  const hiddenIds = new Set(shellOverride?.hiddenObjectIds ?? []);
  const styleOverrides = shellOverride?.styleOverrides ?? [];

  const shellObjects = slide.shellId
    ? projectFile.shells[slide.shellId]?.objectIds
        .map((objectId) => projectFile.objects[objectId])
        .filter(isRenderableObject)
        .filter((object) => !hiddenIds.has(object.id))
        .map((object) => {
          const overrides = styleOverrides.filter((entry) => entry.objectId === object.id);
          if (overrides.length === 0) return object;
          let nextObject: SceneObject = { ...object } as SceneObject;
          overrides.forEach((entry) => {
            nextObject = { ...nextObject, [entry.property]: entry.value } as SceneObject;
          });
          return nextObject;
        }) ?? []
    : [];

  const localObjects = slide.objectIds
    .map((objectId) => projectFile.objects[objectId])
    .filter(isRenderableObject);

  return [...shellObjects, ...localObjects].sort((a, b) => a.zIndex - b.zIndex);
}

function getObjectMinimumSize(object: SceneObject) {
  if (object.type === 'text') {
    return { width: 80, height: 32 };
  }
  if (object.type === 'image') {
    return { width: 48, height: 48 };
  }
  return { width: 24, height: 24 };
}

function normalizeGeometry(next: Pick<SceneObject, 'x' | 'y' | 'width' | 'height'>, object: SceneObject) {
  const minimum = getObjectMinimumSize(object);
  return {
    x: Math.round(next.x),
    y: Math.round(next.y),
    width: Math.max(minimum.width, Math.round(next.width)),
    height: Math.max(minimum.height, Math.round(next.height)),
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
        return;
      }
      reject(new Error('Could not read file as data URL.'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('File read failed.'));
    reader.readAsDataURL(file);
  });
}

function readImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error('Image metadata could not be read.'));
    image.src = dataUrl;
  });
}

function normalizeHexColor(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const chars = trimmed.slice(1).split('');
    return (`#${chars[0]}${chars[0]}${chars[1]}${chars[1]}${chars[2]}${chars[2]}`).toUpperCase();
  }
  return trimmed;
}

function dedupeColors(colors: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  colors.forEach((color) => {
    const normalized = normalizeHexColor(color);
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    result.push(normalized);
  });
  return result;
}

function extractSvgColors(dataUrl: string): string[] {
  try {
    const decoded = decodeURIComponent(dataUrl);
    const matches = decoded.match(/#[0-9a-fA-F]{3,6}/g) ?? [];
    return dedupeColors(matches).slice(0, 8);
  } catch {
    return [];
  }
}

async function sampleImageColorsFromAsset(src: string): Promise<string[]> {
  if (src.startsWith('data:image/svg+xml')) {
    return extractSvgColors(src);
  }
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const width = 24;
        const height = 24;
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) { resolve([]); return; }
        context.drawImage(image, 0, 0, width, height);
        const { data } = context.getImageData(0, 0, width, height);
        const buckets = new Map<string, number>();
        for (let i = 0; i < data.length; i += 4) {
          const alpha = data[i + 3];
          if (alpha < 180) continue;
          const r = Math.round(data[i] / 32) * 32;
          const g = Math.round(data[i + 1] / 32) * 32;
          const b = Math.round(data[i + 2] / 32) * 32;
          const hex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`.toUpperCase();
          buckets.set(hex, (buckets.get(hex) ?? 0) + 1);
        }
        resolve(Array.from(buckets.entries()).sort((a,b)=>b[1]-a[1]).map(([hex])=>hex).slice(0, 8));
      } catch {
        resolve([]);
      }
    };
    image.onerror = () => resolve([]);
    image.src = src;
  });
}

function translateBounds(bounds: Bounds, dx: number, dy: number): Bounds {
  return {
    ...bounds,
    left: bounds.left + dx,
    right: bounds.right + dx,
    top: bounds.top + dy,
    bottom: bounds.bottom + dy,
    centerX: bounds.centerX + dx,
    centerY: bounds.centerY + dy,
  };
}

function getSnapCandidates(
  slideWidth: number,
  slideHeight: number,
  renderableObjects: SceneObject[],
  excludeIds: string[],
  includeGrid: boolean,
): { x: number[]; y: number[] } {
  const x = [0, slideWidth / 2, slideWidth];
  const y = [0, slideHeight / 2, slideHeight];

  renderableObjects.forEach((object) => {
    if (excludeIds.includes(object.id) || !object.visible) {
      return;
    }
    x.push(object.x, object.x + object.width / 2, object.x + object.width);
    y.push(object.y, object.y + object.height / 2, object.y + object.height);
  });

  if (includeGrid) {
    for (let gridX = 0; gridX <= slideWidth; gridX += 40) {
      x.push(gridX);
    }
    for (let gridY = 0; gridY <= slideHeight; gridY += 40) {
      y.push(gridY);
    }
  }

  return { x, y };
}

function getSnapAdjustment(bounds: Bounds, candidates: { x: number[]; y: number[] }, threshold = 8) {
  const xPositions = [bounds.left, bounds.centerX, bounds.right];
  const yPositions = [bounds.top, bounds.centerY, bounds.bottom];

  let deltaX = 0;
  let deltaY = 0;
  let bestXDistance = threshold + 1;
  let bestYDistance = threshold + 1;
  const guides: GuideState = { vertical: [], horizontal: [] };

  xPositions.forEach((position) => {
    candidates.x.forEach((candidate) => {
      const distance = Math.abs(candidate - position);
      if (distance <= threshold && distance < bestXDistance) {
        bestXDistance = distance;
        deltaX = candidate - position;
        guides.vertical = [candidate];
      }
    });
  });

  yPositions.forEach((position) => {
    candidates.y.forEach((candidate) => {
      const distance = Math.abs(candidate - position);
      if (distance <= threshold && distance < bestYDistance) {
        bestYDistance = distance;
        deltaY = candidate - position;
        guides.horizontal = [candidate];
      }
    });
  });

  return { deltaX, deltaY, guides };
}

function getResizeSnapAdjustment(
  nextBounds: Bounds,
  direction: ResizeDirection,
  candidates: { x: number[]; y: number[] },
  threshold = 8,
) {
  let deltaLeft = 0;
  let deltaTop = 0;
  let deltaRight = 0;
  let deltaBottom = 0;
  const guides: GuideState = { vertical: [], horizontal: [] };

  if (direction.includes('w')) {
    let best = threshold + 1;
    candidates.x.forEach((candidate) => {
      const distance = Math.abs(candidate - nextBounds.left);
      if (distance <= threshold && distance < best) {
        best = distance;
        deltaLeft = candidate - nextBounds.left;
        guides.vertical = [candidate];
      }
    });
  }

  if (direction.includes('e')) {
    let best = threshold + 1;
    candidates.x.forEach((candidate) => {
      const distance = Math.abs(candidate - nextBounds.right);
      if (distance <= threshold && distance < best) {
        best = distance;
        deltaRight = candidate - nextBounds.right;
        guides.vertical = [candidate];
      }
    });
  }

  if (direction.includes('n')) {
    let best = threshold + 1;
    candidates.y.forEach((candidate) => {
      const distance = Math.abs(candidate - nextBounds.top);
      if (distance <= threshold && distance < best) {
        best = distance;
        deltaTop = candidate - nextBounds.top;
        guides.horizontal = [candidate];
      }
    });
  }

  if (direction.includes('s')) {
    let best = threshold + 1;
    candidates.y.forEach((candidate) => {
      const distance = Math.abs(candidate - nextBounds.bottom);
      if (distance <= threshold && distance < best) {
        best = distance;
        deltaBottom = candidate - nextBounds.bottom;
        guides.horizontal = [candidate];
      }
    });
  }

  return { deltaLeft, deltaTop, deltaRight, deltaBottom, guides };
}

function buildRulerTicks(limit: number) {
  const ticks: number[] = [];
  for (let value = 0; value <= limit; value += 160) {
    ticks.push(value);
  }
  if (ticks[ticks.length - 1] !== limit) {
    ticks.push(limit);
  }
  return ticks;
}

function CanvasObjectLayer({
  object,
  isSelected,
  isDragging,
  tool,
  assets,
  onSelect,
  onDragStart,
  onResizeStart,
  onBeginTextEdit,
  isTextEditing,
  textEditDraft,
  onTextEditDraftChange,
  onCommitTextEdit,
  onCancelTextEdit,
  theme,
  slideWidth,
  slideHeight,
}: {
  object: SceneObject;
  isSelected: boolean;
  isDragging: boolean;
  tool: CanvasTool;
  assets: SlideScopeProjectFile['assets'];
  onSelect: (objectId: string, additive: boolean, point?: { clientX: number; clientY: number }) => void;
  onDragStart: (event: ReactPointerEvent<HTMLDivElement>, objectId: string) => void;
  onResizeStart: (event: ReactPointerEvent<HTMLButtonElement>, objectId: string, direction: ResizeDirection) => void;
  onBeginTextEdit: (objectId: string) => void;
  isTextEditing: boolean;
  textEditDraft: string;
  onTextEditDraftChange: (nextValue: string) => void;
  onCommitTextEdit: () => void;
  onCancelTextEdit: () => void;
  theme: ReturnType<typeof getActiveTheme>;
  slideWidth: number;
  slideHeight: number;
}) {
  const asset = object.type === 'image' ? assets[object.assetId] : null;
  const resolvedText = object.type === 'text' ? resolveTextPresentation(theme, object) : null;
  const resolvedShape = object.type === 'shape' ? resolveShapePresentation(theme, object) : null;
  const resolvedImage = object.type === 'image' ? resolveImagePresentation(theme, object) : null;
  const isOffSlide = object.x < 0 || object.y < 0 || object.x + object.width > slideWidth || object.y + object.height > slideHeight;

  const textEditorRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!isTextEditing) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      textEditorRef.current?.focus();
      textEditorRef.current?.select();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isTextEditing]);

  const objectStyle: CSSProperties = {
    left: object.x,
    top: object.y,
    width: object.width,
    height: object.height,
    opacity: object.opacity,
    zIndex: object.zIndex,
    transform: object.rotation ? `rotate(${object.rotation}deg)` : undefined,
  };

  return (
    <div
      className={`canvas-object canvas-object--${object.type} ${object.ownerType === 'shell' ? 'canvas-object--shell-owned' : ''} ${isSelected ? 'canvas-object--selected' : ''} ${object.locked ? 'canvas-object--locked' : ''} ${isDragging ? 'canvas-object--dragging' : ''} ${isOffSlide ? 'canvas-object--offslide' : ''}`}
      style={objectStyle}
      onPointerDown={(event) => {
        if (tool === 'pan' || isTextEditing) {
          return;
        }
        event.stopPropagation();
        const cyclePoint = event.altKey ? { clientX: event.clientX, clientY: event.clientY } : undefined;
        onSelect(object.id, event.shiftKey, cyclePoint);
        if (!event.altKey && !object.locked && object.ownerType === 'slide') {
          onDragStart(event, object.id);
        }
      }}
      onDoubleClick={(event) => {
        if (object.type !== 'text' || object.ownerType !== 'slide' || object.locked) {
          return;
        }
        event.stopPropagation();
        onSelect(object.id, false);
        onBeginTextEdit(object.id);
      }}
      role="button"
      tabIndex={0}
      aria-label={`${object.name} ${object.type}`}
      title={`${object.name}${object.locked ? ' · locked' : getObjectGroupId(object) ? ' · grouped' : ''}${isOffSlide ? ' · off-slide parking / export risk' : ''}`}
    >
      {object.type === 'shape' ? (
        <div
          className="canvas-object__surface"
          style={{
            background: resolvedShape?.fillCss ?? object.fill,
            borderRadius: resolveShapeBorderRadius(object, resolvedShape?.radius ?? object.cornerRadius),
            border: object.stroke ? `${object.stroke.width}px solid ${resolvedShape?.borderColor ?? object.stroke.color}` : 'none',
            boxShadow: resolvedShape?.shadow ?? (object.shadow
              ? `${object.shadow.x}px ${object.shadow.y}px ${object.shadow.blur}px ${object.shadow.spread}px ${object.shadow.color}`
              : 'none'),
          }}
        />
      ) : null}

      {object.type === 'text' ? (
        isTextEditing ? (
          <textarea
            ref={textEditorRef}
            className="canvas-object__text-editor"
            value={textEditDraft}
            onChange={(event) => onTextEditDraftChange(event.target.value)}
            onBlur={onCommitTextEdit}
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                event.preventDefault();
                onCommitTextEdit();
                event.currentTarget.blur();
                return;
              }
              if (event.key === 'Escape') {
                event.preventDefault();
                onCancelTextEdit();
                event.currentTarget.blur();
              }
            }}
            style={{
              color: resolvedText?.color ?? object.color,
              fontFamily: resolvedText?.fontFamily ?? object.fontFamily,
              fontSize: resolvedText?.fontSize ?? object.fontSize,
              fontWeight: resolvedText?.fontWeight ?? object.fontWeight,
              lineHeight: resolvedText?.lineHeight ?? object.lineHeight,
              letterSpacing: resolvedText?.letterSpacing ?? object.letterSpacing,
              textAlign: object.textAlign,
              padding: `${object.padding.top}px ${object.padding.right}px ${object.padding.bottom}px ${object.padding.left}px`,
            }}
          />
        ) : (
          <div
            className="canvas-object__text"
            style={{
              color: resolvedText?.color ?? object.color,
              fontFamily: resolvedText?.fontFamily ?? object.fontFamily,
              fontSize: resolvedText?.fontSize ?? object.fontSize,
              fontWeight: resolvedText?.fontWeight ?? object.fontWeight,
              lineHeight: resolvedText?.lineHeight ?? object.lineHeight,
              letterSpacing: resolvedText?.letterSpacing ?? object.letterSpacing,
              textAlign: object.textAlign,
              padding: `${object.padding.top}px ${object.padding.right}px ${object.padding.bottom}px ${object.padding.left}px`,
            }}
          >
            {object.content}
          </div>
        )
      ) : null}

      {object.type === 'image' ? (
        asset ? (
          <img
            className="canvas-object__image"
            alt={object.altText || object.name}
            draggable={false}
            src={asset.pathOrUri}
            style={{
              objectFit: resolvedImage?.objectFit ?? 'cover',
              borderRadius: resolvedImage?.radius ?? object.cornerRadius,
              boxShadow: resolvedImage?.shadow ?? 'none',
              objectPosition: resolvedImage?.objectPosition,
              transform: resolvedImage?.transform,
              transformOrigin: resolvedImage?.transformOrigin,
            }}
          />
        ) : (
          <div className="canvas-image-missing">Missing asset</div>
        )
      ) : null}

      {isSelected ? <div className="canvas-selection-outline" /> : null}
      {isSelected && !object.locked && object.ownerType === 'slide' && tool === 'select'
        ? (['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as ResizeDirection[]).map((direction) => (
            <button
              key={direction}
              type="button"
              className={`canvas-resize-handle canvas-resize-handle--${direction}`}
              onPointerDown={(event) => onResizeStart(event, object.id, direction)}
              aria-label={`Resize ${direction}`}
              tabIndex={-1}
            />
          ))
        : null}
    </div>
  );
}

export function SlideCanvas({ projectFile, slide }: { projectFile: SlideScopeProjectFile; slide: SlideEntity }) {
  const {
    selection,
    setSelectedObjectIds,
    clearObjectSelection,
    uiPreferences,
    updateUiPreferences,
    addTextObject,
    addShapeObject,
    addImageObject,
    updateObject,
    updateObjectTransient,
    updateProjectFile,
    updateProjectFileTransient,
    commitProjectFileTransaction,
    deleteSelectedObjects,
    duplicateSelectedObjects,
  } = useAppState();
  const slideSize = projectFile.slideSizes[slide.slideSizeId];
  const activeTheme = getActiveTheme(projectFile);
  const shell = slide.shellId ? projectFile.shells[slide.shellId] : null;
  const { ref: viewportRef, size: viewportSize } = useElementSize<HTMLDivElement>();
  const slideRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const shapeMenuRef = useRef<HTMLDivElement | null>(null);
  const [isShapeMenuOpen, setIsShapeMenuOpen] = useState(false);
  const colorMenuRef = useRef<HTMLDivElement | null>(null);
  const [isColorMenuOpen, setIsColorMenuOpen] = useState(false);
  const [imagePalette, setImagePalette] = useState<string[]>([]);
  const [tool, setTool] = useState<CanvasTool>('select');
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [resizeState, setResizeState] = useState<ResizeState | null>(null);
  const [editingTextObjectId, setEditingTextObjectId] = useState<string | null>(null);
  const [textEditDraft, setTextEditDraft] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [guides, setGuides] = useState<GuideState>({ vertical: [], horizontal: [] });
  const panDragRef = useRef<{ x: number; y: number; originX: number; originY: number } | null>(null);
  const nudgeCommitTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    setPanOffset({ x: 0, y: 0 });
    setGuides({ vertical: [], horizontal: [] });
    setEditingTextObjectId(null);
    setTextEditDraft('');
  }, [slide.id]);

  const fitScale = useMemo(() => {
    if (!slideSize.width || !slideSize.height || !viewportSize.width || !viewportSize.height) {
      return 1;
    }

    const horizontalPadding = 200;
    const verticalPadding = 200;
    const safeWidth = Math.max(160, viewportSize.width - horizontalPadding);
    const safeHeight = Math.max(160, viewportSize.height - verticalPadding);
    return Math.max(0.1, Math.min(safeWidth / slideSize.width, safeHeight / slideSize.height));
  }, [slideSize.height, slideSize.width, viewportSize.height, viewportSize.width]);

  const displayScale = uiPreferences.zoomMode === 'fit' ? fitScale : uiPreferences.zoomLevel;
  const displayZoomPercent = Math.round(displayScale * 100);
  const sortedObjects = useMemo(() => sortObjects(projectFile, slide), [projectFile, slide]);
  const selectedBounds = useMemo(
    () => getSelectionBounds(selection.selectedObjectIds, projectFile.objects),
    [projectFile.objects, selection.selectedObjectIds],
  );
  const stageParking = 240;
  const scaledWidth = (slideSize.width + stageParking * 2) * displayScale;
  const scaledHeight = (slideSize.height + stageParking * 2) * displayScale;
  const selectedCanvasObject = selection.selectedObjectIds.length === 1 ? projectFile.objects[selection.selectedObjectIds[0]] : null;
  const selectedImage = selectedCanvasObject && selectedCanvasObject.type === 'image' ? selectedCanvasObject : null;
  const canReplaceImage = Boolean(selectedImage);
  const selectedTextObject = selectedCanvasObject && selectedCanvasObject.type === 'text' ? selectedCanvasObject : null;
  const beginTextEdit = useCallback((objectId: string) => {
    const object = projectFile.objects[objectId];
    if (!object || object.type !== 'text' || object.ownerType !== 'slide' || object.locked) {
      return;
    }
    setEditingTextObjectId(objectId);
    setTextEditDraft(object.content);
  }, [projectFile.objects]);

  const cancelTextEdit = useCallback(() => {
    if (!editingTextObjectId) {
      return;
    }
    const object = projectFile.objects[editingTextObjectId];
    setTextEditDraft(object && object.type === 'text' ? object.content : '');
    setEditingTextObjectId(null);
  }, [editingTextObjectId, projectFile.objects]);

  const commitTextEdit = useCallback(() => {
    if (!editingTextObjectId) {
      return;
    }
    const object = projectFile.objects[editingTextObjectId];
    if (!object || object.type !== 'text') {
      setEditingTextObjectId(null);
      return;
    }
    const nextValue = textEditDraft;
    setEditingTextObjectId(null);
    if (nextValue === object.content) {
      return;
    }
    updateObject(object.id, (current) => current.type === 'text' ? ({ ...current, content: nextValue, height: Math.max(current.height, 32) }) : current);
  }, [editingTextObjectId, projectFile.objects, textEditDraft, updateObject]);

  useEffect(() => {
    if (!editingTextObjectId) {
      return;
    }
    const object = projectFile.objects[editingTextObjectId];
    if (!object || object.type !== 'text') {
      setEditingTextObjectId(null);
      setTextEditDraft('');
      return;
    }
    if (selection.selectedObjectIds.length !== 1 || selection.selectedObjectIds[0] !== editingTextObjectId) {
      setEditingTextObjectId(null);
      setTextEditDraft('');
    }
  }, [editingTextObjectId, projectFile.objects, selection.selectedObjectIds]);

  const selectedColorObject = selectedCanvasObject && (selectedCanvasObject.type === 'text' || (selectedCanvasObject.type === 'shape' && selectedCanvasObject.fillMode !== 'gradient')) ? selectedCanvasObject : null;
  const canUseColorPicker = Boolean(selectedColorObject);
  const recentColors = uiPreferences.recentColors ?? [];
  const selectedCount = selection.selectedObjectIds.length;
  const localSelectedObjectIds = useMemo(
    () => selection.selectedObjectIds.filter((objectId) => {
      const object = projectFile.objects[objectId];
      return Boolean(object && object.ownerType === 'slide' && object.ownerId === slide.id);
    }),
    [projectFile.objects, selection.selectedObjectIds, slide.id],
  );
  const inheritedSelectedObjectIds = useMemo(
    () => selection.selectedObjectIds.filter((objectId) => {
      const object = projectFile.objects[objectId];
      return Boolean(object && object.ownerType === 'shell');
    }),
    [projectFile.objects, selection.selectedObjectIds],
  );
  const localSelectedCount = localSelectedObjectIds.length;
  const inheritedSelectedCount = inheritedSelectedObjectIds.length;
  const editableSelectedObjectIds = useMemo(
    () => getEditableSelectionObjectIds(localSelectedObjectIds, projectFile.objects),
    [localSelectedObjectIds, projectFile.objects],
  );
  const editableSelectedCount = editableSelectedObjectIds.length;
  const canAlign = editableSelectedCount >= 2;
  const canDistribute = editableSelectedCount >= 3;
  const canDuplicateLocal = localSelectedCount > 0;
  const canDeleteLocal = localSelectedCount > 0;
  const canGroup = localSelectedCount > 1 && !isGroupedSelection(slide, projectFile.objects, localSelectedObjectIds);
  const canUngroup = localSelectedCount > 0 && isGroupedSelection(slide, projectFile.objects, localSelectedObjectIds);
  const ownershipSelectionSummary = inheritedSelectedCount > 0
    ? localSelectedCount > 0
      ? `${localSelectedCount} local · ${inheritedSelectedCount} inherited from shell`
      : `${inheritedSelectedCount} inherited from shell`
    : localSelectedCount > 0
      ? `${localSelectedCount} local`
      : 'No selection';
  const duplicateDisabledReason = canDuplicateLocal
    ? ''
    : inheritedSelectedCount > 0
      ? 'Duplicate only applies to slide-local objects in the Slides workspace.'
      : 'Select at least one slide-local object to duplicate it.';
  const deleteDisabledReason = canDeleteLocal
    ? ''
    : inheritedSelectedCount > 0
      ? 'Delete only applies to slide-local objects in the Slides workspace.'
      : 'Select at least one slide-local object to delete it.';
  const groupDisabledReason = canGroup
    ? ''
    : localSelectedCount > 1
      ? 'Grouping only applies to slide-local objects in the Slides workspace.'
      : 'Select 2 or more slide-local objects to group them.';
  const ungroupDisabledReason = canUngroup
    ? ''
    : inheritedSelectedCount > 0
      ? 'Ungroup only applies to slide-local objects in the Slides workspace.'
      : 'Select grouped slide-local objects to ungroup them.';
  const alignDisabledReason = canAlign
    ? ''
    : selectedCount >= 2
      ? 'Select 2 or more editable slide objects to align them.'
      : 'Select 2 or more objects to align them.';
  const distributeDisabledReason = canDistribute
    ? ''
    : selectedCount >= 3
      ? 'Select 3 or more editable slide objects to distribute them evenly.'
      : 'Select 3 or more objects to distribute them evenly.';
  const interactionBadge = useMemo<InteractionBadge | null>(() => {
    if (resizeState) {
      const object = projectFile.objects[resizeState.objectId];
      return object ? { label: 'Resize', x: object.x, y: object.y, width: object.width, height: object.height } : null;
    }
    if (dragState && selectedBounds) {
      return { label: dragState.objectIds.length > 1 ? 'Move group' : 'Move', x: selectedBounds.left, y: selectedBounds.top, width: selectedBounds.width, height: selectedBounds.height };
    }
    return null;
  }, [dragState, projectFile.objects, resizeState, selectedBounds]);

  const themeColors = useMemo(() => {
    const swatches = [
      ...activeTheme.tokens.color.map((token) => typeof token.value === 'string' ? token.value : ''),
      ...activeTheme.tokens.surface.map((token) => typeof token.value === 'string' ? token.value : ''),
      ...activeTheme.tokens.border.map((token) => typeof token.value === 'string' ? token.value : ''),
    ];
    return dedupeColors(swatches).slice(0, 16);
  }, [activeTheme]);

  useEffect(() => {
    let cancelled = false;
    const imageObjectOnSlide = selectedImage ?? sortedObjects.find((object) => object.type === 'image');
    if (!imageObjectOnSlide || imageObjectOnSlide.type !== 'image') {
      setImagePalette([]);
      return;
    }
    const asset = projectFile.assets[imageObjectOnSlide.assetId];
    if (!asset?.pathOrUri) {
      setImagePalette([]);
      return;
    }
    sampleImageColorsFromAsset(asset.pathOrUri).then((colors) => {
      if (!cancelled) setImagePalette(colors);
    });
    return () => {
      cancelled = true;
    };
  }, [projectFile.assets, selectedImage, sortedObjects]);

  const applyToolbarColor = (color: string) => {
    if (!selectedColorObject) return;
    const normalized = normalizeHexColor(color);
    if (!normalized) return;
    updateObject(selectedColorObject.id, (current) => {
      if (current.type === 'text') {
        return { ...current, color: normalized, tokenBindings: { ...current.tokenBindings, color: '' } };
      }
      if (current.type === 'shape') {
        return { ...current, fill: normalized, tokenBindings: { ...current.tokenBindings, fill: '' } };
      }
      return current;
    });
    updateUiPreferences({ recentColors: dedupeColors([normalized, ...recentColors]).slice(0, 12) });
    setIsColorMenuOpen(false);
  };

  const panLimits = useMemo(() => {
    const maxX = Math.max(120, (scaledWidth - viewportSize.width) / 2 + 80);
    const maxY = Math.max(120, (scaledHeight - viewportSize.height) / 2 + 80);
    return { maxX, maxY };
  }, [scaledHeight, scaledWidth, viewportSize.height, viewportSize.width]);

  const clampPan = (x: number, y: number) => ({
    x: Math.min(panLimits.maxX, Math.max(-panLimits.maxX, x)),
    y: Math.min(panLimits.maxY, Math.max(-panLimits.maxY, y)),
  });

  const scheduleGeometryCommit = useCallback((delay = 160) => {
    if (nudgeCommitTimeoutRef.current) {
      window.clearTimeout(nudgeCommitTimeoutRef.current);
    }
    nudgeCommitTimeoutRef.current = window.setTimeout(() => {
      nudgeCommitTimeoutRef.current = null;
      commitProjectFileTransaction();
    }, delay);
  }, [commitProjectFileTransaction]);

  useEffect(() => () => {
    if (nudgeCommitTimeoutRef.current) {
      window.clearTimeout(nudgeCommitTimeoutRef.current);
      nudgeCommitTimeoutRef.current = null;
    }
    commitProjectFileTransaction();
  }, [commitProjectFileTransaction]);

  const handleSelectObject = (objectId: string, additive: boolean, point?: { clientX: number; clientY: number }) => {
    const memberIds = getGroupMemberIds(slide, projectFile.objects, objectId);
    if (!additive) {
      if (point && slideRef.current) {
        const rect = slideRef.current.getBoundingClientRect();
        const slidePoint = {
          x: (point.clientX - rect.left) / displayScale,
          y: (point.clientY - rect.top) / displayScale,
        };
        const nextSelection = getNextSelectionAtPoint(slide, projectFile.objects, slidePoint, selection.selectedObjectIds, objectId);
        setSelectedObjectIds(slide.id, nextSelection);
        return;
      }
      setSelectedObjectIds(slide.id, memberIds);
      return;
    }

    const nextSelection = new Set(selection.selectedObjectIds);
    const allSelected = memberIds.every((memberId) => nextSelection.has(memberId));
    memberIds.forEach((memberId) => {
      if (allSelected) {
        nextSelection.delete(memberId);
      } else {
        nextSelection.add(memberId);
      }
    });
    setSelectedObjectIds(slide.id, Array.from(nextSelection));
  };

  useEffect(() => {
    if (!dragState) {
      return;
    }

    const handlePointerMove = (event: PointerEvent) => {
      const rawDeltaX = (event.clientX - dragState.startClientX) / displayScale;
      const rawDeltaY = (event.clientY - dragState.startClientY) / displayScale;
      const candidates = getSnapCandidates(slideSize.width, slideSize.height, sortedObjects, dragState.objectIds, uiPreferences.showGrid);
      const translatedBounds = translateBounds(dragState.bounds, rawDeltaX, rawDeltaY);
      const snap = getSnapAdjustment(translatedBounds, candidates);
      const nextDeltaX = rawDeltaX + snap.deltaX;
      const nextDeltaY = rawDeltaY + snap.deltaY;

      setGuides(uiPreferences.showGuides ? snap.guides : { vertical: [], horizontal: [] });
      updateProjectFileTransient((current) => {
        const nextObjects = { ...current.objects };
        dragState.objectIds.forEach((objectId) => {
          const object = nextObjects[objectId];
          const origin = dragState.origins[objectId];
          if (!object || !origin || object.locked) {
            return;
          }
          nextObjects[objectId] = {
            ...object,
            x: Math.round(origin.x + nextDeltaX),
            y: Math.round(origin.y + nextDeltaY),
          };
        });
        return { ...current, objects: nextObjects };
      });
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (event.pointerId === dragState.pointerId) {
        setDragState(null);
        setGuides({ vertical: [], horizontal: [] });
        commitProjectFileTransaction();
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [commitProjectFileTransaction, displayScale, dragState, projectFile.objects, slide, slideSize.height, slideSize.width, uiPreferences.showGrid, uiPreferences.showGuides, updateProjectFileTransient]);

  useEffect(() => {
    if (!resizeState) {
      return;
    }

    const handlePointerMove = (event: PointerEvent) => {
      const deltaX = (event.clientX - resizeState.startClientX) / displayScale;
      const deltaY = (event.clientY - resizeState.startClientY) / displayScale;

      updateObjectTransient(resizeState.objectId, (current) => {
        if (current.locked) {
          return current;
        }

        let nextX = resizeState.originX;
        let nextY = resizeState.originY;
        let nextWidth = resizeState.originWidth;
        let nextHeight = resizeState.originHeight;

        if (resizeState.direction.includes('e')) {
          nextWidth = resizeState.originWidth + deltaX;
        }
        if (resizeState.direction.includes('s')) {
          nextHeight = resizeState.originHeight + deltaY;
        }
        if (resizeState.direction.includes('w')) {
          nextWidth = resizeState.originWidth - deltaX;
          nextX = resizeState.originX + deltaX;
        }
        if (resizeState.direction.includes('n')) {
          nextHeight = resizeState.originHeight - deltaY;
          nextY = resizeState.originY + deltaY;
        }

        let normalized = normalizeGeometry({ x: nextX, y: nextY, width: nextWidth, height: nextHeight }, current);
        if (resizeState.direction.includes('w')) {
          normalized = { ...normalized, x: Math.round(resizeState.originX + (resizeState.originWidth - normalized.width)) };
        }
        if (resizeState.direction.includes('n')) {
          normalized = { ...normalized, y: Math.round(resizeState.originY + (resizeState.originHeight - normalized.height)) };
        }

        const snappedBounds = {
          left: normalized.x,
          top: normalized.y,
          right: normalized.x + normalized.width,
          bottom: normalized.y + normalized.height,
          width: normalized.width,
          height: normalized.height,
          centerX: normalized.x + normalized.width / 2,
          centerY: normalized.y + normalized.height / 2,
        };
        const candidates = getSnapCandidates(slideSize.width, slideSize.height, sortedObjects, [current.id], uiPreferences.showGrid);
        const snap = getResizeSnapAdjustment(snappedBounds, resizeState.direction, candidates);

        let nextNormalized = { ...normalized };
        if (resizeState.direction.includes('w') && snap.deltaLeft) {
          nextNormalized.x = Math.round(nextNormalized.x + snap.deltaLeft);
          nextNormalized.width = Math.max(getObjectMinimumSize(current).width, Math.round(nextNormalized.width - snap.deltaLeft));
        }
        if (resizeState.direction.includes('e') && snap.deltaRight) {
          nextNormalized.width = Math.max(getObjectMinimumSize(current).width, Math.round(nextNormalized.width + snap.deltaRight));
        }
        if (resizeState.direction.includes('n') && snap.deltaTop) {
          nextNormalized.y = Math.round(nextNormalized.y + snap.deltaTop);
          nextNormalized.height = Math.max(getObjectMinimumSize(current).height, Math.round(nextNormalized.height - snap.deltaTop));
        }
        if (resizeState.direction.includes('s') && snap.deltaBottom) {
          nextNormalized.height = Math.max(getObjectMinimumSize(current).height, Math.round(nextNormalized.height + snap.deltaBottom));
        }

        setGuides(uiPreferences.showGuides ? snap.guides : { vertical: [], horizontal: [] });

        return {
          ...current,
          ...nextNormalized,
        };
      });
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (event.pointerId === resizeState.pointerId) {
        setResizeState(null);
        setGuides({ vertical: [], horizontal: [] });
        commitProjectFileTransaction();
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [commitProjectFileTransaction, displayScale, projectFile.objects, resizeState, slide, slideSize.height, slideSize.width, uiPreferences.showGrid, uiPreferences.showGuides, updateObjectTransient]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isFormField = Boolean(target?.closest('input, textarea, select'));
      if (isFormField || editingTextObjectId) {
        return;
      }

      if ((event.key === 'Backspace' || event.key === 'Delete') && localSelectedCount > 0) {
        event.preventDefault();
        deleteSelectedObjects();
        return;
      }

      if ((event.key === 'd' || event.key === 'D') && (event.metaKey || event.ctrlKey) && localSelectedCount > 0) {
        event.preventDefault();
        duplicateSelectedObjects();
        return;
      }

      if ((event.key === 'g' || event.key === 'G') && (event.metaKey || event.ctrlKey) && localSelectedCount > 1 && !event.shiftKey) {
        event.preventDefault();
        const nextGroupId = createStableId('group_');
        updateProjectFile((current) => {
          const nextObjects = { ...current.objects };
          localSelectedObjectIds.forEach((objectId) => {
            const object = nextObjects[objectId];
            if (!object) {
              return;
            }
            nextObjects[objectId] = setObjectGroupId(object, nextGroupId);
          });
          return { ...current, objects: nextObjects };
        });
        return;
      }

      if ((event.key === 'g' || event.key === 'G') && (event.metaKey || event.ctrlKey) && event.shiftKey && localSelectedCount > 0) {
        event.preventDefault();
        const groupIds = new Set(
          localSelectedObjectIds
            .map((objectId) => projectFile.objects[objectId])
            .map((object) => (object ? getObjectGroupId(object) : null))
            .filter((groupId): groupId is string => Boolean(groupId)),
        );
        if (groupIds.size === 0) {
          return;
        }
        updateProjectFile((current) => {
          const nextObjects = { ...current.objects };
          slide.objectIds.forEach((objectId) => {
            const object = nextObjects[objectId];
            if (!object) {
              return;
            }
            if (groupIds.has(getObjectGroupId(object) ?? '')) {
              nextObjects[objectId] = setObjectGroupId(object, null);
            }
          });
          return { ...current, objects: nextObjects };
        });
        return;
      }

      if (editableSelectedObjectIds.length === 0) {
        return;
      }

      const step = event.shiftKey ? 10 : 1;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
        event.preventDefault();
        const deltaX = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
        const deltaY = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
        updateProjectFileTransient((current) => {
          const nextObjects = { ...current.objects };
          editableSelectedObjectIds.forEach((objectId) => {
            const object = nextObjects[objectId];
            if (!object || object.locked || object.ownerType !== 'slide') {
              return;
            }
            nextObjects[objectId] = {
              ...object,
              x: object.x + deltaX,
              y: object.y + deltaY,
            };
          });
          return { ...current, objects: nextObjects };
        });
        scheduleGeometryCommit();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deleteSelectedObjects, duplicateSelectedObjects, editableSelectedObjectIds, editingTextObjectId, localSelectedCount, localSelectedObjectIds, projectFile.objects, scheduleGeometryCommit, slide, updateProjectFile, updateProjectFileTransient]);

  const handleZoomChange = (nextZoomLevel: number) => {
    updateUiPreferences({ zoomMode: 'custom', zoomLevel: Math.min(4, Math.max(0.2, Number(nextZoomLevel.toFixed(2)))) });
  };

  const handleFit = () => {
    setPanOffset({ x: 0, y: 0 });
    updateUiPreferences({ zoomMode: 'fit', zoomLevel: 1 });
  };

  const handleActualSize = () => {
    setPanOffset({ x: 0, y: 0 });
    updateUiPreferences({ zoomMode: 'custom', zoomLevel: 1 });
  };

  const handleViewportPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (tool !== 'pan') {
      return;
    }

    panDragRef.current = {
      x: event.clientX,
      y: event.clientY,
      originX: panOffset.x,
      originY: panOffset.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleViewportPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!panDragRef.current) {
      return;
    }

    const deltaX = event.clientX - panDragRef.current.x;
    const deltaY = event.clientY - panDragRef.current.y;
    setPanOffset(clampPan(panDragRef.current.originX + deltaX, panDragRef.current.originY + deltaY));
  };

  const handleViewportPointerUp = () => {
    panDragRef.current = null;
  };

  useEffect(() => {
    if (uiPreferences.zoomMode === 'fit') {
      setPanOffset({ x: 0, y: 0 });
    } else {
      setPanOffset((current) => clampPan(current.x, current.y));
    }
  }, [clampPan, uiPreferences.zoomMode, viewportSize.width, viewportSize.height, displayScale]);

  const handleViewportWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (!(event.metaKey || event.ctrlKey)) {
      return;
    }
    event.preventDefault();
    const direction = event.deltaY > 0 ? -0.05 : 0.05;
    handleZoomChange((uiPreferences.zoomMode === 'fit' ? fitScale : displayScale) + direction);
  };

  const handleSlidePointerDown = () => {
    if (tool === 'select') {
      clearObjectSelection();
      setGuides({ vertical: [], horizontal: [] });
    }
  };

  const handleObjectDragStart = (event: ReactPointerEvent<HTMLDivElement>, objectId: string) => {
    const object = projectFile.objects[objectId];
    if (!object || object.locked || object.ownerType !== 'slide' || tool !== 'select') {
      return;
    }

    const objectIds = selection.selectedObjectIds.includes(objectId)
      ? selection.selectedObjectIds
      : getGroupMemberIds(slide, projectFile.objects, objectId);
    const origins: Record<string, { x: number; y: number }> = {};
    objectIds.forEach((selectedId) => {
      const selectedObject = projectFile.objects[selectedId];
      if (!selectedObject) {
        return;
      }
      origins[selectedId] = { x: selectedObject.x, y: selectedObject.y };
    });

    const bounds = getSelectionBounds(objectIds, projectFile.objects);
    if (!bounds) {
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    setDragState({
      pointerId: event.pointerId,
      objectIds,
      startClientX: event.clientX,
      startClientY: event.clientY,
      origins,
      bounds,
    });
  };

  const handleResizeStart = (event: ReactPointerEvent<HTMLButtonElement>, objectId: string, direction: ResizeDirection) => {
    const object = projectFile.objects[objectId];
    if (!object || object.locked || object.ownerType !== 'slide' || tool !== 'select') {
      return;
    }

    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setResizeState({
      pointerId: event.pointerId,
      objectId,
      direction,
      startClientX: event.clientX,
      startClientY: event.clientY,
      originX: object.x,
      originY: object.y,
      originWidth: object.width,
      originHeight: object.height,
    });
  };

  const handleFileSelection = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    try {
      setUploadError(null);
      const dataUrl = await readFileAsDataUrl(file);
      const dimensions = await readImageDimensions(dataUrl);
      addImageObject(slide.id, {
        name: file.name,
        dataUrl,
        width: dimensions.width,
        height: dimensions.height,
        fileSize: file.size,
      });
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Image upload failed.');
    } finally {
      event.target.value = '';
    }
  };

  const handleImageReplace = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !selectedImage) {
      return;
    }

    try {
      setUploadError(null);
      const dataUrl = await readFileAsDataUrl(file);
      const dimensions = await readImageDimensions(dataUrl);
      const asset = createAssetEntity({
        name: file.name,
        dataUrl,
        width: dimensions.width,
        height: dimensions.height,
        fileSize: file.size,
      });
      updateProjectFile((current) => ({
        ...current,
        assets: {
          ...current.assets,
          [asset.id]: asset,
        },
        project: {
          ...current.project,
          assetOrder: [...current.project.assetOrder, asset.id],
        },
        objects: {
          ...current.objects,
          [selectedImage.id]: {
            ...selectedImage,
            assetId: asset.id,
          } as ImageObject,
        },
      }));
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Image replacement failed.');
    } finally {
      event.target.value = '';
    }
  };

  const alignSelectedObjects = (mode: AlignMode) => {
    if (editableSelectedObjectIds.length < 2) {
      return;
    }
    const bounds = getSelectionBounds(editableSelectedObjectIds, projectFile.objects);
    if (!bounds) {
      return;
    }

    updateProjectFile((current) => {
      const nextObjects = { ...current.objects };
      editableSelectedObjectIds.forEach((objectId) => {
        const object = nextObjects[objectId];
        if (!object || object.locked) {
          return;
        }

        let nextX = object.x;
        let nextY = object.y;
        if (mode === 'left') nextX = bounds.left;
        if (mode === 'center') nextX = Math.round(bounds.centerX - object.width / 2);
        if (mode === 'right') nextX = Math.round(bounds.right - object.width);
        if (mode === 'top') nextY = bounds.top;
        if (mode === 'middle') nextY = Math.round(bounds.centerY - object.height / 2);
        if (mode === 'bottom') nextY = Math.round(bounds.bottom - object.height);

        nextObjects[objectId] = { ...object, x: nextX, y: nextY };
      });
      return { ...current, objects: nextObjects };
    });
  };

  const distributeSelectedObjects = (axis: DistributionAxis) => {
    if (editableSelectedObjectIds.length < 3) {
      return;
    }

    const items = editableSelectedObjectIds
      .map((objectId) => projectFile.objects[objectId])
      .filter(Boolean) as SceneObject[];
    const sorted = [...items].sort((left, right) => (axis === 'horizontal' ? left.x - right.x : left.y - right.y));
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const totalInnerSize = sorted.slice(1, -1).reduce((sum, object) => sum + (axis === 'horizontal' ? object.width : object.height), 0);
    const available = axis === 'horizontal'
      ? last.x - (first.x + first.width)
      : last.y - (first.y + first.height);
    const gap = sorted.length > 2 ? Math.round((available - totalInnerSize) / (sorted.length - 1)) : 0;

    updateProjectFile((current) => {
      const nextObjects = { ...current.objects };
      let cursor = axis === 'horizontal' ? first.x + first.width + gap : first.y + first.height + gap;
      sorted.slice(1, -1).forEach((object) => {
        const currentObject = nextObjects[object.id];
        if (!currentObject || currentObject.locked) {
          return;
        }
        if (axis === 'horizontal') {
          nextObjects[object.id] = { ...currentObject, x: cursor };
          cursor += currentObject.width + gap;
        } else {
          nextObjects[object.id] = { ...currentObject, y: cursor };
          cursor += currentObject.height + gap;
        }
      });
      return { ...current, objects: nextObjects };
    });
  };

  const groupSelection = () => {
    if (!canGroup) {
      return;
    }
    const nextGroupId = createStableId('group_');
    updateProjectFile((current) => {
      const nextObjects = { ...current.objects };
      localSelectedObjectIds.forEach((objectId) => {
        const object = nextObjects[objectId];
        if (!object) {
          return;
        }
        nextObjects[objectId] = setObjectGroupId(object, nextGroupId);
      });
      return { ...current, objects: nextObjects };
    });
  };

  const ungroupSelection = () => {
    if (!canUngroup) {
      return;
    }
    const groupIds = new Set(
      localSelectedObjectIds
        .map((objectId) => projectFile.objects[objectId])
        .map((object) => (object ? getObjectGroupId(object) : null))
        .filter((groupId): groupId is string => Boolean(groupId)),
    );
    updateProjectFile((current) => {
      const nextObjects = { ...current.objects };
      slide.objectIds.forEach((objectId) => {
        const object = nextObjects[objectId];
        if (!object) {
          return;
        }
        if (groupIds.has(getObjectGroupId(object) ?? '')) {
          nextObjects[objectId] = setObjectGroupId(object, null);
        }
      });
      return { ...current, objects: nextObjects };
    });
  };

  const showGrid = uiPreferences.showGrid;
  const showGuides = uiPreferences.showGuides;
  const showRulers = uiPreferences.showRulers;
  const rulerTicksX = useMemo(() => buildRulerTicks(slideSize.width), [slideSize.width]);
  const rulerTicksY = useMemo(() => buildRulerTicks(slideSize.height), [slideSize.height]);

  useEffect(() => {
    if (!isShapeMenuOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (shapeMenuRef.current && target && !shapeMenuRef.current.contains(target)) {
        setIsShapeMenuOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsShapeMenuOpen(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isShapeMenuOpen]);

  const handleInsertShape = (kind: ShapeInsertKind) => {
    addShapeObject(slide.id, kind);
    setIsShapeMenuOpen(false);
  };

  useEffect(() => {
    if (!isColorMenuOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (colorMenuRef.current && target && !colorMenuRef.current.contains(target)) {
        setIsColorMenuOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsColorMenuOpen(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isColorMenuOpen]);

  const textSizeOptions = [12, 14, 16, 18, 20, 24, 28, 32, 40, 48];
  const lineHeightOptions = [1, 1.15, 1.25, 1.4, 1.5, 1.75, 2];

  const applyTextFontSize = (nextSize: number) => {
    if (!selectedTextObject) return;
    updateObject(selectedTextObject.id, (current) => {
      if (current.type !== 'text') return current;
      const nextBindings = { ...current.tokenBindings };
      delete nextBindings.typography;
      delete nextBindings.fontFamily;
      return {
        ...current,
        fontSize: Math.max(10, Math.round(nextSize)),
        tokenBindings: nextBindings,
      };
    });
  };

  const applyTextLineHeight = (nextLineHeight: number) => {
    if (!selectedTextObject) return;
    updateObject(selectedTextObject.id, (current) => {
      if (current.type !== 'text') return current;
      const nextBindings = { ...current.tokenBindings };
      delete nextBindings.typography;
      delete nextBindings.fontFamily;
      return {
        ...current,
        lineHeight: Math.max(1, Number(nextLineHeight.toFixed(2))),
        tokenBindings: nextBindings,
      };
    });
  };

  const applyTextAlignment = (nextAlign: 'left' | 'center' | 'right') => {
    if (!selectedTextObject) return;
    updateObject(selectedTextObject.id, (current) => {
      if (current.type !== 'text') return current;

      if (nextAlign === 'left') {
        return { ...current, textAlign: nextAlign };
      }

      const minimumVisibleAlignWidth = 280;
      if (current.width >= minimumVisibleAlignWidth) {
        return { ...current, textAlign: nextAlign };
      }

      const centerX = current.x + current.width / 2;
      return {
        ...current,
        textAlign: nextAlign,
        width: minimumVisibleAlignWidth,
        x: Math.round(centerX - minimumVisibleAlignWidth / 2),
      };
    });
  };

  return (
    <>
      <div className="canvas-toolbar-shell canvas-toolbar-shell--interactive canvas-toolbar-shell--wrap canvas-toolbar-shell--global-sticky">
        <div className="canvas-toolbar-shell__group">
          <button
            type="button"
            className={`button button--secondary button--tiny ${tool === 'select' ? 'button--active' : ''}`}
            onClick={() => setTool('select')}
          >
            Select
          </button>
          <button
            type="button"
            className={`button button--secondary button--tiny ${tool === 'pan' ? 'button--active' : ''}`}
            onClick={() => setTool('pan')}
          >
            Pan
          </button>
        </div>

        {!canAlign || !canDistribute ? (
          <p className="canvas-toolbar-shell__hint">{!canAlign ? alignDisabledReason : distributeDisabledReason}</p>
        ) : null}

        <div className="canvas-toolbar-shell__group">
          <button type="button" className="button button--primary button--tiny" onClick={() => addTextObject(slide.id)}>
            Add text
          </button>
          <div className="toolbar-dropdown" ref={shapeMenuRef}>
            <button
              type="button"
              className={`button button--secondary button--tiny toolbar-dropdown__trigger ${isShapeMenuOpen ? 'button--active' : ''}`}
              onClick={() => setIsShapeMenuOpen((current) => !current)}
              aria-haspopup="menu"
              aria-expanded={isShapeMenuOpen}
            >
              Shape
            </button>
            {isShapeMenuOpen ? (
              <div className="toolbar-dropdown__menu" role="menu" aria-label="Insert shape">
                <button type="button" className="toolbar-dropdown__item" role="menuitem" onClick={() => handleInsertShape('surface')}>
                  Surface
                </button>
                <button type="button" className="toolbar-dropdown__item" role="menuitem" onClick={() => handleInsertShape('square')}>
                  Square
                </button>
                <button type="button" className="toolbar-dropdown__item" role="menuitem" onClick={() => handleInsertShape('roundedSquare')}>
                  Rounded square
                </button>
                <button type="button" className="toolbar-dropdown__item" role="menuitem" onClick={() => handleInsertShape('circle')}>
                  Circle
                </button>
              </div>
            ) : null}
          </div>
          <button type="button" className="button button--secondary button--tiny" onClick={() => fileInputRef.current?.click()}>
            Add image
          </button>
          {selectedTextObject ? (
            <div className="canvas-toolbar-shell__group canvas-toolbar-shell__group--text-quick">
              <label className="toolbar-inline-field">
                <span>Size</span>
                <select value={selectedTextObject.fontSize} onChange={(event) => applyTextFontSize(Number(event.target.value))}>
                  {textSizeOptions.map((size) => (
                    <option key={size} value={size}>{size}</option>
                  ))}
                </select>
              </label>
              <div className="toolbar-segmented" role="group" aria-label="Text alignment">
                <button type="button" className={`button button--secondary button--tiny ${selectedTextObject.textAlign === 'left' ? 'button--active' : ''}`} onClick={() => applyTextAlignment('left')}>Left</button>
                <button type="button" className={`button button--secondary button--tiny ${selectedTextObject.textAlign === 'center' ? 'button--active' : ''}`} onClick={() => applyTextAlignment('center')}>Center</button>
                <button type="button" className={`button button--secondary button--tiny ${selectedTextObject.textAlign === 'right' ? 'button--active' : ''}`} onClick={() => applyTextAlignment('right')}>Right</button>
              </div>
              <label className="toolbar-inline-field">
                <span>Line</span>
                <select value={String(selectedTextObject.lineHeight)} onChange={(event) => applyTextLineHeight(Number(event.target.value))}>
                  {lineHeightOptions.map((lineHeight) => (
                    <option key={lineHeight} value={lineHeight}>{lineHeight}</option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
          {canUseColorPicker ? (
            <div className="toolbar-dropdown" ref={colorMenuRef}>
              <button
                type="button"
                className={`button button--secondary button--tiny toolbar-dropdown__trigger ${isColorMenuOpen ? 'button--active' : ''}`}
                onClick={() => setIsColorMenuOpen((current) => !current)}
                aria-haspopup="menu"
                aria-expanded={isColorMenuOpen}
              >
                Color
              </button>
              {isColorMenuOpen ? (
                <div className="toolbar-dropdown__menu toolbar-dropdown__menu--palette" role="menu" aria-label="Select color">
                  <div className="toolbar-dropdown__section">
                    <span className="toolbar-dropdown__label">Theme</span>
                    <div className="color-swatch-grid">
                      {themeColors.map((color) => (
                        <button key={`theme-${color}`} type="button" className="color-swatch" style={{ background: color }} title={color} onClick={() => applyToolbarColor(color)} />
                      ))}
                    </div>
                  </div>
                  {recentColors.length ? (
                    <div className="toolbar-dropdown__section">
                      <span className="toolbar-dropdown__label">Recent</span>
                      <div className="color-swatch-grid">
                        {recentColors.map((color) => (
                          <button key={`recent-${color}`} type="button" className="color-swatch" style={{ background: color }} title={color} onClick={() => applyToolbarColor(color)} />
                        ))}
                      </div>
                    </div>
                  ) : null}
                  {imagePalette.length ? (
                    <div className="toolbar-dropdown__section">
                      <span className="toolbar-dropdown__label">Image</span>
                      <div className="color-swatch-grid">
                        {imagePalette.map((color) => (
                          <button key={`image-${color}`} type="button" className="color-swatch" style={{ background: color }} title={color} onClick={() => applyToolbarColor(color)} />
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
          {canReplaceImage ? (
            <button type="button" className="button button--secondary button--tiny" onClick={() => replaceInputRef.current?.click()}>
              Replace image
            </button>
          ) : null}
          <input ref={fileInputRef} type="file" accept="image/*" className="sr-only" onChange={handleFileSelection} />
          <input ref={replaceInputRef} type="file" accept="image/*" className="sr-only" onChange={handleImageReplace} />
        </div>

        <div className="canvas-toolbar-shell__group">
          <button type="button" className="button button--secondary button--tiny" onClick={duplicateSelectedObjects} disabled={!canDuplicateLocal} title={duplicateDisabledReason || 'Duplicate selected slide-local objects'}>
            Duplicate
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={groupSelection} disabled={!canGroup} title={groupDisabledReason || 'Group selected slide-local objects'}>
            Group
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={ungroupSelection} disabled={!canUngroup} title={ungroupDisabledReason || 'Ungroup selected slide-local objects'}>
            Ungroup
          </button>
          <button type="button" className="button button--danger button--tiny" onClick={deleteSelectedObjects} disabled={!canDeleteLocal} title={deleteDisabledReason || 'Delete selected slide-local objects'}>
            Delete
          </button>
        </div>

        <div className="canvas-toolbar-shell__group canvas-toolbar-shell__group--wrapable">
          <button type="button" className="button button--secondary button--tiny" onClick={() => alignSelectedObjects('left')} disabled={!canAlign} title={alignDisabledReason || 'Align selected objects to the left edge'}>
            Align left
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={() => alignSelectedObjects('center')} disabled={!canAlign} title={alignDisabledReason || 'Align selected objects to the center'}>
            Center
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={() => alignSelectedObjects('right')} disabled={!canAlign} title={alignDisabledReason || 'Align selected objects to the right edge'}>
            Align right
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={() => alignSelectedObjects('top')} disabled={!canAlign} title={alignDisabledReason || 'Align selected objects to the top edge'}>
            Align top
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={() => alignSelectedObjects('middle')} disabled={!canAlign} title={alignDisabledReason || 'Align selected objects to the vertical middle'}>
            Middle
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={() => alignSelectedObjects('bottom')} disabled={!canAlign} title={alignDisabledReason || 'Align selected objects to the bottom edge'}>
            Align bottom
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={() => distributeSelectedObjects('horizontal')} disabled={!canDistribute} title={distributeDisabledReason || 'Distribute selected objects horizontally'}>
            Distribute H
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={() => distributeSelectedObjects('vertical')} disabled={!canDistribute} title={distributeDisabledReason || 'Distribute selected objects vertically'}>
            Distribute V
          </button>
        </div>

        {inheritedSelectedCount > 0 ? (
          <div className="canvas-toolbar-shell__ownership-note">
            Inherited shell objects can be inspected here, but duplicate, delete, grouping, and nudge only apply to slide-local objects.
          </div>
        ) : null}

        <div className="canvas-toolbar-shell__group">
          <button type="button" className="button button--secondary button--tiny" onClick={() => handleZoomChange(displayScale - 0.05)}>
            −
          </button>
          <strong>{displayZoomPercent}%</strong>
          <button type="button" className="button button--secondary button--tiny" onClick={() => handleZoomChange(displayScale + 0.05)}>
            +
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={handleFit}>
            Fit
          </button>
          <button type="button" className="button button--secondary button--tiny" onClick={handleActualSize}>
            100%
          </button>
        </div>

        <div className="canvas-toolbar-shell__group canvas-toolbar-shell__group--toggles">
          <label>
            <input checked={showGrid} onChange={(event) => updateUiPreferences({ showGrid: event.target.checked })} type="checkbox" />
            Grid
          </label>
          <label>
            <input checked={showGuides} onChange={(event) => updateUiPreferences({ showGuides: event.target.checked })} type="checkbox" />
            Guides
          </label>
          <label>
            <input checked={showRulers} onChange={(event) => updateUiPreferences({ showRulers: event.target.checked })} type="checkbox" />
            Rulers
          </label>
        </div>
      </div>

      <section className="workspace-surface workspace-surface--stage workspace-surface--canvas">
        {uploadError ? <div className="inline-error">{uploadError}</div> : null}

        <div
        ref={viewportRef}
        className={`canvas-viewport ${tool === 'pan' ? 'canvas-viewport--pannable' : ''}`}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onPointerLeave={handleViewportPointerUp}
        onWheel={handleViewportWheel}
      >
        {showRulers ? (
          <>
            <div className="canvas-ruler canvas-ruler--top">
              {rulerTicksX.map((tick) => (
                <span key={tick}>{tick}</span>
              ))}
            </div>
            <div className="canvas-ruler canvas-ruler--left">
              {rulerTicksY.map((tick) => (
                <span key={tick}>{tick}</span>
              ))}
            </div>
          </>
        ) : null}

        <div className="canvas-stage-meta">
          <span>
            {slideSize.name} · {slideSize.width} × {slideSize.height}
          </span>
          <span>{sortedObjects.length} rendered objects</span>
          <span>{selectedCount > 0 ? `${selectedCount} selected` : 'No selection'}</span>
          <span>{ownershipSelectionSummary}</span>
        </div>

        {interactionBadge ? (
          <div className="canvas-interaction-badge">
            <strong>{interactionBadge.label}</strong>
            <span>
              X {Math.round(interactionBadge.x)} · Y {Math.round(interactionBadge.y)} · W {Math.round(interactionBadge.width)} · H {Math.round(interactionBadge.height)}
            </span>
          </div>
        ) : null}

        <div className="canvas-frame" style={{ transform: `translate(${panOffset.x}px, ${panOffset.y}px)` }}>
          <div className="canvas-frame__size" style={{ width: scaledWidth, height: scaledHeight }}>
            <div
              ref={slideRef}
              className="canvas-slide"
              onPointerDown={handleSlidePointerDown}
              style={{
                left: stageParking,
                top: stageParking,
                width: slideSize.width,
                height: slideSize.height,
                transform: `scale(${displayScale})`,
                transformOrigin: 'top left',
                background: resolveSlideBackground(slide, activeTheme),
              }}
            >
              {showGrid ? <div className="canvas-grid-overlay" /> : null}
              {showGuides && shell
                ? shell.regions.map((region) => (
                    <div
                      key={region.id}
                      className="canvas-guide-region"
                      style={{ left: region.x, top: region.y, width: region.width, height: region.height }}
                    >
                      <span>{region.name}</span>
                    </div>
                  ))
                : null}

              {showGuides
                ? guides.vertical.map((guide) => <div key={`v-${guide}`} className="canvas-snap-guide canvas-snap-guide--vertical" style={{ left: guide }} />)
                : null}
              {showGuides
                ? guides.horizontal.map((guide) => <div key={`h-${guide}`} className="canvas-snap-guide canvas-snap-guide--horizontal" style={{ top: guide }} />)
                : null}

              {sortedObjects.map((object) => (
                <CanvasObjectLayer
                  key={object.id}
                  object={object}
                  assets={projectFile.assets}
                  isSelected={selection.selectedObjectIds.includes(object.id)}
                  isDragging={Boolean(dragState?.objectIds.includes(object.id))}
                  tool={tool}
                  onSelect={handleSelectObject}
                  onDragStart={handleObjectDragStart}
                  onResizeStart={handleResizeStart}
                  onBeginTextEdit={beginTextEdit}
                  isTextEditing={editingTextObjectId === object.id}
                  textEditDraft={editingTextObjectId === object.id ? textEditDraft : ''}
                  onTextEditDraftChange={setTextEditDraft}
                  onCommitTextEdit={commitTextEdit}
                  onCancelTextEdit={cancelTextEdit}
                  theme={activeTheme}
                  slideWidth={slideSize.width}
                  slideHeight={slideSize.height}
                />
              ))}

              {selection.selectedObjectIds.length > 1 && selectedBounds ? (
                <div
                  className="canvas-multi-selection"
                  style={{
                    left: selectedBounds.left,
                    top: selectedBounds.top,
                    width: selectedBounds.width,
                    height: selectedBounds.height,
                  }}
                />
              ) : null}
            </div>
          </div>
        </div>
        </div>
      </section>
    </>
  );
}
