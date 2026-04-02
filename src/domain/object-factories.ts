import { nowIso } from '../lib/date';
import { createStableId } from '../lib/id';
import type { AssetEntity, ImageObject, SceneObject, ShapeObject, SlideEntity, TextObject } from './schema';

export type ShapeInsertKind = 'surface' | 'square' | 'roundedSquare' | 'circle';

type OwnerType = 'slide' | 'shell';

function timestampedBase(ownerType: OwnerType, ownerId: string, name: string, zIndex: number) {
  const timestamp = nowIso();
  return {
    id: createStableId('obj_'),
    name,
    ownerType,
    ownerId,
    rotation: 0,
    zIndex,
    visible: true,
    locked: false,
    opacity: 1,
    tokenBindings: {},
    styleOverrides: {},
    metadata: {},
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function getNextObjectZIndex(objectIds: string[], objects: Record<string, SceneObject>): number {
  return objectIds.reduce((max, objectId) => {
    const object = objects[objectId];
    return object ? Math.max(max, object.zIndex) : max;
  }, 0) + 1;
}

export function getNextSlideZIndex(slide: SlideEntity, objects: Record<string, SceneObject>): number {
  return getNextObjectZIndex(slide.objectIds, objects);
}

export function createTextObject(ownerId: string, zIndex: number, ownerType: OwnerType = 'slide'): TextObject {
  const base = timestampedBase(ownerType, ownerId, 'Text Block', zIndex);
  return {
    ...base,
    type: 'text',
    x: 120,
    y: 120,
    width: 360,
    height: 88,
    content: ownerType === 'shell' ? 'Shell text' : 'Edit this text',
    textRole: 'body',
    fontFamily: 'Inter, system-ui, sans-serif',
    fontSize: 24,
    fontWeight: 600,
    lineHeight: 1.25,
    letterSpacing: 0,
    textAlign: 'left',
    verticalAlign: 'top',
    color: '#111827',
    padding: { top: 0, right: 0, bottom: 0, left: 0 },
    maxLineLengthCh: 28,
    tokenBindings: {
      color: 'text.primary',
      typography: 'type.body',
    },
    metadata: {
      regionId: 'region_content_main',
    },
  };
}

export function createShapeObject(
  ownerId: string,
  zIndex: number,
  ownerType: OwnerType = 'slide',
  kind: ShapeInsertKind = 'surface',
): ShapeObject {
  const shapePresets: Record<ShapeInsertKind, { name: string; width: number; height: number; shapeType: ShapeObject['shapeType']; cornerRadius: number }> = {
    surface: {
      name: ownerType === 'shell' ? 'Shell Surface' : 'Surface Block',
      width: 300,
      height: 180,
      shapeType: 'rectangle',
      cornerRadius: 16,
    },
    square: {
      name: 'Square',
      width: 160,
      height: 160,
      shapeType: 'square',
      cornerRadius: 0,
    },
    roundedSquare: {
      name: 'Rounded Square',
      width: 160,
      height: 160,
      shapeType: 'roundedSquare',
      cornerRadius: 28,
    },
    circle: {
      name: 'Circle',
      width: 160,
      height: 160,
      shapeType: 'circle',
      cornerRadius: 999,
    },
  };

  const preset = shapePresets[kind];
  const base = timestampedBase(ownerType, ownerId, preset.name, zIndex);
  return {
    ...base,
    type: 'shape',
    x: ownerType === 'shell' ? 96 : 160,
    y: ownerType === 'shell' ? 96 : 160,
    width: preset.width,
    height: preset.height,
    shapeType: preset.shapeType,
    fillMode: 'solid',
    fill: '#DBEAFE',
    gradient: null,
    stroke: {
      width: 1,
      color: '#93C5FD',
    },
    cornerRadius: preset.cornerRadius,
    shadow: null,
    tokenBindings: {
      fill: 'surface.subtle',
      radius: 'radius.lg',
      border: 'border.subtle',
    },
    metadata: {
      regionId: 'region_content_main',
    },
  };
}

export function createAssetEntity(input: {
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  fileSize: number;
}): AssetEntity {
  const timestamp = nowIso();
  return {
    id: createStableId('asset_'),
    name: input.name,
    type: 'image',
    sourceType: 'local-upload',
    pathOrUri: input.dataUrl,
    width: input.width,
    height: input.height,
    fileSize: input.fileSize,
    metadata: {},
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function createImageObject(ownerId: string, assetId: string, zIndex: number, ownerType: OwnerType = 'slide'): ImageObject {
  const base = timestampedBase(ownerType, ownerId, ownerType === 'shell' ? 'Shell Image' : 'Image Frame', zIndex);
  return {
    ...base,
    type: 'image',
    x: 180,
    y: 140,
    width: 320,
    height: 220,
    assetId,
    fitMode: 'fill',
    crop: {
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      focalPointX: 0.5,
      focalPointY: 0.5,
    },
    cornerRadius: 18,
    border: null,
    shadow: {
      x: 0,
      y: 12,
      blur: 24,
      spread: 0,
      color: 'rgba(15, 23, 42, 0.14)',
    },
    altText: '',
    tokenBindings: {
      radius: 'radius.lg',
      shadow: 'shadow.card',
    },
    metadata: {
      regionId: 'region_content_main',
    },
  };
}

export function duplicateObject(
  source: SceneObject,
  options: {
    offsetX?: number;
    offsetY?: number;
    ownerId?: string;
    ownerType?: OwnerType;
    preserveName?: boolean;
    locked?: boolean;
    zIndex?: number;
  } = {},
): SceneObject {
  const timestamp = nowIso();
  return {
    ...source,
    id: createStableId('obj_'),
    ownerId: options.ownerId ?? source.ownerId,
    ownerType: options.ownerType ?? source.ownerType,
    name: options.preserveName ? source.name : `${source.name} Copy`,
    x: source.x + (options.offsetX ?? 24),
    y: source.y + (options.offsetY ?? 24),
    zIndex: options.zIndex ?? (source.zIndex + 1),
    locked: options.locked ?? false,
    createdAt: timestamp,
    updatedAt: timestamp,
  } as SceneObject;
}
