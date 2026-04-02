import type { SceneObject, SlideEntity, SlideScopeProjectFile, ThemeEntity } from './schema';
import {
  findToken,
  getActiveTheme,
  resolveImagePresentation,
  resolveShapePresentation,
  resolveSlideBackground,
  resolveTextPresentation,
} from './theme';
import { nowIso } from '../lib/date';

export interface ExportTokenBindingSummary {
  binding: string;
  tokenId: string;
  tokenName: string;
  tokenGroup: string;
  resolvedValue: unknown;
  effectiveValue: unknown;
  status: 'applied' | 'localOverride' | 'unresolved';
}

export interface ExportOverrideSummary {
  hiddenShellObjectCount: number;
  hiddenShellObjectIds: string[];
  hiddenShellObjectNames: string[];
  styleOverrideCount: number;
  styleOverrideTargets: Array<{
    objectId: string;
    objectName: string;
    property: string;
    value: unknown;
  }>;
}

export interface ExportSlideBackgroundSummary {
  mode: string;
  value: string;
  assetId: string | null;
  assetName: string | null;
  overlay: string | null;
}

export interface ExportObjectSummary {
  id: string;
  name: string;
  type: SceneObject['type'];
  ownerType: SceneObject['ownerType'];
  ownerId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  zIndex: number;
  opacity: number;
  tokenBindings: ExportTokenBindingSummary[];
  details: Record<string, unknown>;
}

export interface SlideExportPayload {
  generatedAt: string;
  projectId: string;
  projectName: string;
  theme: {
    id: string;
    name: string;
  };
  slide: {
    id: string;
    name: string;
    index: number;
    size: {
      id: string;
      name: string;
      width: number;
      height: number;
      aspectRatio: string;
    };
    background: ExportSlideBackgroundSummary;
    notes: string;
    tags: string[];
  };
  shell: {
    id: string;
    name: string;
    regionCount: number;
  } | null;
  overrides: ExportOverrideSummary;
  variantGroup: {
    id: string;
    name: string;
    preferredSlideId: string | null;
    slideIds: string[];
  } | null;
  objects: ExportObjectSummary[];
}

function isRenderableObject(object: SceneObject | undefined | null): object is SceneObject {
  return Boolean(object && object.visible);
}

function getShellOverrideBucket(projectFile: SlideScopeProjectFile, slide: SlideEntity) {
  if (!slide.shellId) {
    return undefined;
  }

  return slide.localOverrides?.[slide.shellId] as
    | {
        hiddenObjectIds?: string[];
        styleOverrides?: Array<{ objectId: string; property: string; value: unknown }>;
      }
    | undefined;
}

function getAppliedShellObjects(projectFile: SlideScopeProjectFile, slide: SlideEntity): SceneObject[] {
  if (!slide.shellId) {
    return [];
  }

  const shell = projectFile.shells[slide.shellId];
  if (!shell) {
    return [];
  }

  const overrideBucket = getShellOverrideBucket(projectFile, slide);
  const hiddenIds = new Set(overrideBucket?.hiddenObjectIds ?? []);
  const styleOverrides = overrideBucket?.styleOverrides ?? [];

  return shell.objectIds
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
    });
}

export function getSlideRenderableObjects(projectFile: SlideScopeProjectFile, slide: SlideEntity): SceneObject[] {
  const localObjects = slide.objectIds.map((objectId) => projectFile.objects[objectId]).filter(isRenderableObject);
  return [...getAppliedShellObjects(projectFile, slide), ...localObjects].sort((left, right) => left.zIndex - right.zIndex);
}

function stringifyValue(value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return JSON.stringify(value);
}

function summarizeTokenBinding(theme: ThemeEntity, binding: string, tokenId: string, effectiveValue: unknown): ExportTokenBindingSummary {
  const token = findToken(theme, tokenId);
  const resolvedValue = token?.value ?? null;
  const status = !token ? 'unresolved' : stringifyValue(resolvedValue) === stringifyValue(effectiveValue) ? 'applied' : 'localOverride';

  return {
    binding,
    tokenId,
    tokenName: token?.name ?? tokenId,
    tokenGroup: token?.group ?? 'unknown',
    resolvedValue,
    effectiveValue,
    status,
  };
}

function getEffectiveBindingValue(theme: ThemeEntity, object: SceneObject, binding: string): unknown {
  if (object.type === 'text') {
    const resolved = resolveTextPresentation(theme, object);
    if (binding === 'color') {
      return resolved.color;
    }
    if (binding === 'typography' || binding === 'fontFamily') {
      return {
        fontFamily: resolved.fontFamily,
        fontSize: resolved.fontSize,
        fontWeight: resolved.fontWeight,
        lineHeight: resolved.lineHeight,
        letterSpacing: resolved.letterSpacing,
      };
    }
  }

  if (object.type === 'image') {
    const resolved = resolveImagePresentation(theme, object);
    if (binding === 'radius') {
      return resolved.radius;
    }
    if (binding === 'shadow') {
      return resolved.shadow;
    }
    if (binding === 'border') {
      return object.border?.color ?? null;
    }
  }

  if (object.type === 'shape') {
    const resolved = resolveShapePresentation(theme, object);
    if (binding === 'fill') {
      return object.fillMode === 'gradient' ? resolved.gradient : resolved.fill;
    }
    if (binding === 'radius') {
      return resolved.radius;
    }
    if (binding === 'shadow') {
      return resolved.shadow;
    }
    if (binding === 'border') {
      return resolved.borderColor;
    }
  }

  return null;
}

function objectTokenBindings(theme: ThemeEntity, object: SceneObject): ExportTokenBindingSummary[] {
  return Object.entries(object.tokenBindings)
    .map(([binding, tokenId]) => summarizeTokenBinding(theme, binding, tokenId, getEffectiveBindingValue(theme, object, binding)))
    .sort((left, right) => left.binding.localeCompare(right.binding));
}

function describeObjectDetails(projectFile: SlideScopeProjectFile, theme: ThemeEntity, object: SceneObject): Record<string, unknown> {
  if (object.type === 'text') {
    const resolved = resolveTextPresentation(theme, object);
    return {
      textRole: object.textRole,
      content: object.content,
      textAlign: object.textAlign,
      verticalAlign: object.verticalAlign,
      resolvedColor: resolved.color,
      resolvedTypography: resolved,
      padding: object.padding,
      maxLineLengthCh: object.maxLineLengthCh ?? null,
    };
  }

  if (object.type === 'image') {
    const asset = projectFile.assets[object.assetId];
    const resolved = resolveImagePresentation(theme, object);
    return {
      assetId: object.assetId,
      assetName: asset?.name ?? 'Unknown asset',
      fitMode: object.fitMode,
      crop: object.crop,
      altText: object.altText,
      resolvedRadius: resolved.radius,
      resolvedShadow: resolved.shadow,
      objectFit: resolved.objectFit,
      objectPosition: resolved.objectPosition,
      transform: resolved.transform,
      transformOrigin: resolved.transformOrigin,
    };
  }

  const resolved = resolveShapePresentation(theme, object);
  return {
    shapeType: object.shapeType,
    fillMode: resolved.fillMode,
    fill: resolved.fill,
    fillCss: resolved.fillCss,
    gradient: resolved.gradient,
    strokeWidth: object.stroke?.width ?? 0,
    borderColor: resolved.borderColor,
    cornerRadius: resolved.radius,
    shadow: resolved.shadow,
  };
}

function describeSlideBackground(projectFile: SlideScopeProjectFile, slide: SlideEntity, theme: ThemeEntity): ExportSlideBackgroundSummary {
  if (slide.background.mode === 'image') {
    const asset = slide.background.assetId ? projectFile.assets[slide.background.assetId] : null;
    const backgroundWithOverlay = slide.background as typeof slide.background & { overlay?: { color?: string } | null };
    const overlayValue = backgroundWithOverlay.overlay?.color ?? null;

    return {
      mode: slide.background.mode,
      value: asset?.name ?? slide.background.assetId ?? 'Image background',
      assetId: slide.background.assetId ?? null,
      assetName: asset?.name ?? null,
      overlay: overlayValue,
    };
  }

  return {
    mode: slide.background.mode,
    value: resolveSlideBackground(slide, theme),
    assetId: null,
    assetName: null,
    overlay: null,
  };
}

function buildShellOverrideSummary(projectFile: SlideScopeProjectFile, slide: SlideEntity): ExportOverrideSummary {
  const overrideBucket = getShellOverrideBucket(projectFile, slide);
  const hiddenShellObjectIds = [...(overrideBucket?.hiddenObjectIds ?? [])];
  const styleOverrideTargets = (overrideBucket?.styleOverrides ?? []).map((entry) => {
    const object = projectFile.objects[entry.objectId];
    return {
      objectId: entry.objectId,
      objectName: object?.name ?? entry.objectId,
      property: entry.property,
      value: entry.value,
    };
  });

  return {
    hiddenShellObjectCount: hiddenShellObjectIds.length,
    hiddenShellObjectIds,
    hiddenShellObjectNames: hiddenShellObjectIds.map((objectId) => projectFile.objects[objectId]?.name ?? objectId),
    styleOverrideCount: styleOverrideTargets.length,
    styleOverrideTargets,
  };
}

export function buildSlideExportPayload(projectFile: SlideScopeProjectFile, slideId: string): SlideExportPayload | null {
  const slide = projectFile.slides[slideId];
  if (!slide) {
    return null;
  }

  const slideSize = projectFile.slideSizes[slide.slideSizeId];
  if (!slideSize) {
    return null;
  }

  const theme = getActiveTheme(projectFile);
  const shell = slide.shellId ? projectFile.shells[slide.shellId] : null;
  const variantGroup = slide.variantGroupId ? projectFile.variantGroups[slide.variantGroupId] : null;
  const overrides = buildShellOverrideSummary(projectFile, slide);
  const objects = getSlideRenderableObjects(projectFile, slide).map<ExportObjectSummary>((object) => ({
    id: object.id,
    name: object.name,
    type: object.type,
    ownerType: object.ownerType,
    ownerId: object.ownerId,
    x: object.x,
    y: object.y,
    width: object.width,
    height: object.height,
    rotation: object.rotation,
    zIndex: object.zIndex,
    opacity: object.opacity,
    tokenBindings: objectTokenBindings(theme, object),
    details: describeObjectDetails(projectFile, theme, object),
  }));

  return {
    generatedAt: nowIso(),
    projectId: projectFile.project.id,
    projectName: projectFile.project.name,
    theme: {
      id: theme.id,
      name: theme.name,
    },
    slide: {
      id: slide.id,
      name: slide.name,
      index: slide.index,
      size: {
        id: slideSize.id,
        name: slideSize.name,
        width: slideSize.width,
        height: slideSize.height,
        aspectRatio: slideSize.aspectRatio,
      },
      background: describeSlideBackground(projectFile, slide, theme),
      notes: slide.metadata.notes ?? '',
      tags: slide.metadata.tags ?? [],
    },
    shell: shell
      ? {
          id: shell.id,
          name: shell.name,
          regionCount: shell.regions.length,
        }
      : null,
    overrides,
    variantGroup: variantGroup
      ? {
          id: variantGroup.id,
          name: variantGroup.name,
          preferredSlideId: variantGroup.preferredSlideId,
          slideIds: [...variantGroup.slideIds],
        }
      : null,
    objects,
  };
}

export function formatSlideExportText(payload: SlideExportPayload): string {
  const lines: string[] = [];
  lines.push('SLIDESCOPE BUILD REFERENCE');
  lines.push('');
  lines.push(`Generated: ${payload.generatedAt}`);
  lines.push(`Project: ${payload.projectName} (${payload.projectId})`);
  lines.push(`Theme: ${payload.theme.name} (${payload.theme.id})`);
  lines.push('');
  lines.push('SLIDE SUMMARY');
  lines.push(`- Slide: ${payload.slide.name} (${payload.slide.id})`);
  lines.push(`- Index: ${payload.slide.index}`);
  lines.push(`- Size: ${payload.slide.size.name} · ${payload.slide.size.width} × ${payload.slide.size.height} · ${payload.slide.size.aspectRatio}`);
  lines.push(`- Background: ${payload.slide.background.mode} · ${payload.slide.background.value}`);
  if (payload.slide.background.assetName) {
    lines.push(`- Background asset: ${payload.slide.background.assetName} (${payload.slide.background.assetId})`);
  }
  if (payload.slide.background.overlay) {
    lines.push(`- Background overlay: ${payload.slide.background.overlay}`);
  }
  lines.push(`- Shell: ${payload.shell ? `${payload.shell.name} (${payload.shell.id})` : 'None'}`);
  lines.push(`- Variant group: ${payload.variantGroup ? `${payload.variantGroup.name} (${payload.variantGroup.id})` : 'None'}`);
  lines.push(`- Notes: ${payload.slide.notes || 'None'}`);
  lines.push(`- Tags: ${payload.slide.tags.length ? payload.slide.tags.join(', ') : 'None'}`);
  lines.push('');
  lines.push('SHELL OVERRIDES');
  lines.push(`- Hidden shell objects: ${payload.overrides.hiddenShellObjectCount}`);
  if (payload.overrides.hiddenShellObjectNames.length) {
    lines.push(`- Hidden shell object names: ${payload.overrides.hiddenShellObjectNames.join(', ')}`);
  }
  lines.push(`- Style overrides: ${payload.overrides.styleOverrideCount}`);
  payload.overrides.styleOverrideTargets.forEach((entry) => {
    lines.push(`  - ${entry.objectName} · ${entry.property}: ${stringifyValue(entry.value)}`);
  });
  lines.push('');
  lines.push('OBJECT LIST');

  payload.objects.forEach((object, index) => {
    lines.push(`${index + 1}. ${object.name} [${object.type}]`);
    lines.push(`   - Owner: ${object.ownerType} (${object.ownerId})`);
    lines.push(`   - Geometry: X ${object.x} · Y ${object.y} · W ${object.width} · H ${object.height}`);
    lines.push(`   - Rotation: ${object.rotation}`);
    lines.push(`   - Z-order: ${object.zIndex}`);
    lines.push(`   - Opacity: ${Math.round(object.opacity * 100)}%`);
    lines.push(`   - Token bindings: ${object.tokenBindings.length ? object.tokenBindings.map((binding) => `${binding.binding} → ${binding.tokenName} [${binding.status}]`).join(' | ') : 'None'}`);
    lines.push('   - Details:');
    Object.entries(object.details).forEach(([key, value]) => {
      lines.push(`     - ${key}: ${stringifyValue(value)}`);
    });
  });

  return lines.join('\n');
}

export function getSlideExportFileStem(payload: SlideExportPayload): string {
  const projectPart = payload.projectName.replace(/\s+/g, '-').toLowerCase();
  const slidePart = payload.slide.name.replace(/\s+/g, '-').toLowerCase();
  return `${projectPart || 'slidescope-project'}-${slidePart || 'slide'}-build-reference`;
}
