import { getGroupMemberIds } from '../../domain/object-groups';
import type { SceneObject, SlideEntity } from '../../domain/schema';

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

interface Point {
  x: number;
  y: number;
}

export function getSelectionBounds(objectIds: string[], objects: Record<string, SceneObject>): Bounds | null {
  const selectedObjects = objectIds.map((objectId) => objects[objectId]).filter(Boolean) as SceneObject[];
  if (selectedObjects.length === 0) {
    return null;
  }

  const left = Math.min(...selectedObjects.map((object) => object.x));
  const top = Math.min(...selectedObjects.map((object) => object.y));
  const right = Math.max(...selectedObjects.map((object) => object.x + object.width));
  const bottom = Math.max(...selectedObjects.map((object) => object.y + object.height));

  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
    centerX: left + (right - left) / 2,
    centerY: top + (bottom - top) / 2,
  };
}

export function getEditableSelectionObjectIds(objectIds: string[], objects: Record<string, SceneObject>): string[] {
  return objectIds.filter((objectId) => {
    const object = objects[objectId];
    return Boolean(object && object.ownerType === 'slide' && !object.locked && object.visible);
  });
}

function pointHitsObject(point: Point, object: SceneObject) {
  return point.x >= object.x
    && point.x <= object.x + object.width
    && point.y >= object.y
    && point.y <= object.y + object.height;
}

function normalizeSelectionKey(objectIds: string[]) {
  return [...objectIds].sort().join('|');
}

export function getSelectionTargetsAtPoint(
  slide: SlideEntity,
  objects: Record<string, SceneObject>,
  point: Point,
): string[][] {
  const seen = new Set<string>();

  return [...slide.objectIds]
    .reverse()
    .map((objectId) => objects[objectId])
    .filter((object): object is SceneObject => Boolean(object && object.visible && pointHitsObject(point, object)))
    .sort((left, right) => right.zIndex - left.zIndex)
    .map((object) => getGroupMemberIds(slide, objects, object.id))
    .filter((memberIds) => {
      const key = normalizeSelectionKey(memberIds);
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
}

export function getNextSelectionAtPoint(
  slide: SlideEntity,
  objects: Record<string, SceneObject>,
  point: Point,
  currentSelectionIds: string[],
  fallbackObjectId: string,
): string[] {
  const targets = getSelectionTargetsAtPoint(slide, objects, point);
  if (targets.length === 0) {
    return getGroupMemberIds(slide, objects, fallbackObjectId);
  }

  const currentKey = normalizeSelectionKey(currentSelectionIds);
  const currentIndex = targets.findIndex((candidate) => normalizeSelectionKey(candidate) === currentKey);
  if (currentIndex === -1) {
    return targets[0];
  }

  return targets[(currentIndex + 1) % targets.length];
}
