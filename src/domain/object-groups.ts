import type { SceneObject, SlideEntity } from './schema';

function isString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

export function getObjectGroupId(object: SceneObject): string | null {
  const candidate = object.metadata?.groupId;
  return isString(candidate) ? candidate : null;
}

export function setObjectGroupId<T extends SceneObject>(object: T, groupId: string | null): T {
  const nextMetadata = { ...object.metadata };
  if (groupId) {
    nextMetadata.groupId = groupId;
  } else {
    delete nextMetadata.groupId;
  }

  return {
    ...object,
    metadata: nextMetadata,
  };
}

export function getGroupMemberIds(
  slide: SlideEntity,
  objects: Record<string, SceneObject>,
  objectId: string,
): string[] {
  const object = objects[objectId];
  if (!object) {
    return [];
  }

  const groupId = getObjectGroupId(object);
  if (!groupId) {
    return [objectId];
  }

  const memberIds = slide.objectIds.filter((candidateId) => {
    const candidate = objects[candidateId];
    return candidate ? getObjectGroupId(candidate) === groupId : false;
  });

  return memberIds.length > 0 ? memberIds : [objectId];
}

export function collapseInvalidGroups(slide: SlideEntity, objects: Record<string, SceneObject>): Record<string, SceneObject> {
  const counts = new Map<string, number>();

  slide.objectIds.forEach((objectId) => {
    const object = objects[objectId];
    if (!object) {
      return;
    }
    const groupId = getObjectGroupId(object);
    if (!groupId) {
      return;
    }
    counts.set(groupId, (counts.get(groupId) ?? 0) + 1);
  });

  let changed = false;
  const nextObjects = { ...objects };
  slide.objectIds.forEach((objectId) => {
    const object = nextObjects[objectId];
    if (!object) {
      return;
    }
    const groupId = getObjectGroupId(object);
    if (!groupId) {
      return;
    }
    if ((counts.get(groupId) ?? 0) < 2) {
      nextObjects[objectId] = setObjectGroupId(object, null);
      changed = true;
    }
  });

  return changed ? nextObjects : objects;
}

export function isGroupedSelection(slide: SlideEntity, objects: Record<string, SceneObject>, selectedObjectIds: string[]): boolean {
  if (selectedObjectIds.length < 2) {
    return false;
  }

  const groupIds = new Set<string>();
  selectedObjectIds.forEach((objectId) => {
    const object = objects[objectId];
    if (!object || !slide.objectIds.includes(objectId)) {
      return;
    }
    const groupId = getObjectGroupId(object);
    if (groupId) {
      groupIds.add(groupId);
    }
  });

  return groupIds.size === 1;
}
