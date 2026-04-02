import type { DiagnosticIssue, SceneObject, SlideEntity, SlideScopeProjectFile, ThemeEntity } from './schema';
import {
  getActiveTheme,
  resolveColorToken,
  resolveImagePresentation,
  resolveShapePresentation,
  resolveSlideBackground,
  resolveTextPresentation,
} from './theme';
import { nowIso } from '../lib/date';
import { createStableId } from '../lib/id';

export const DIAGNOSTIC_TYPES = [
  'outsideSafeRegion',
  'overflowRisk',
  'contrastRisk',
  'tinyText',
  'tokenDrift',
  'shellDrift',
] as const;

export type DiagnosticType = (typeof DIAGNOSTIC_TYPES)[number];
export type DiagnosticFilter = 'all' | DiagnosticType;

export const DIAGNOSTIC_LABELS: Record<DiagnosticFilter, string> = {
  all: 'All issues',
  outsideSafeRegion: 'Outside safe region',
  overflowRisk: 'Overflow / cutoff',
  contrastRisk: 'Low contrast',
  tinyText: 'Tiny text',
  tokenDrift: 'Token drift',
  shellDrift: 'Shell drift',
};

function createIssue(partial: Omit<DiagnosticIssue, 'id' | 'createdAt'>): DiagnosticIssue {
  return { id: createStableId('diag_'), createdAt: nowIso(), ...partial };
}

function getSlideObjects(projectFile: SlideScopeProjectFile, slide: SlideEntity): SceneObject[] {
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
        .filter((object): object is SceneObject => Boolean(object && object.visible))
        .filter((object) => !hiddenIds.has(object.id))
        .map((object) => {
          const overrides = styleOverrides.filter((entry) => entry.objectId === object.id);
          if (overrides.length === 0) return object;
          let nextObject: SceneObject = { ...object } as SceneObject;
          overrides.forEach((entry) => {
            nextObject = { ...nextObject, [entry.property]: entry.value } as SceneObject;
          });
          return nextObject;
        })
    : [];

  const localObjects = slide.objectIds
    .map((objectId) => projectFile.objects[objectId])
    .filter((object): object is SceneObject => Boolean(object && object.visible));

  return [...shellObjects, ...localObjects].sort((left, right) => left.zIndex - right.zIndex);
}

function rectsOverlap(a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function rectFitsInside(a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) {
  return a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height;
}

function objectRect(object: SceneObject) {
  return { x: object.x, y: object.y, width: object.width, height: object.height };
}

function getContentRegions(projectFile: SlideScopeProjectFile, slide: SlideEntity) {
  if (!slide.shellId) return [];
  return (projectFile.shells[slide.shellId]?.regions ?? []).filter((region) => region.role === 'content');
}

function hexToRgb(color: string): { r: number; g: number; b: number } | null {
  const hex = color.trim().replace('#', '');
  if (![3, 6].includes(hex.length) || /[^0-9a-f]/i.test(hex)) return null;
  const normalized = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16),
  };
}

function rgbStringToRgb(color: string): { r: number; g: number; b: number } | null {
  const match = color.match(/rgba?\(([^)]+)\)/i);
  if (!match) return null;
  const values = match[1].split(',').slice(0, 3).map((part) => Number(part.trim()));
  if (values.some((value) => Number.isNaN(value))) return null;
  return { r: values[0], g: values[1], b: values[2] };
}

function parseColor(color: string) {
  return hexToRgb(color) ?? rgbStringToRgb(color);
}

function luminanceChannel(value: number) {
  const normalized = value / 255;
  return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
}

function contrastRatio(foreground: string, background: string): number | null {
  const fg = parseColor(foreground);
  const bg = parseColor(background);
  if (!fg || !bg) return null;
  const fgLum = 0.2126 * luminanceChannel(fg.r) + 0.7152 * luminanceChannel(fg.g) + 0.0722 * luminanceChannel(fg.b);
  const bgLum = 0.2126 * luminanceChannel(bg.r) + 0.7152 * luminanceChannel(bg.g) + 0.0722 * luminanceChannel(bg.b);
  const lighter = Math.max(fgLum, bgLum);
  const darker = Math.min(fgLum, bgLum);
  return (lighter + 0.05) / (darker + 0.05);
}

function estimateTextHeight(content: string, width: number, fontSize: number, lineHeight: number, paddingTop = 0, paddingBottom = 0) {
  const safeWidth = Math.max(1, width);
  const approxCharWidth = Math.max(4, fontSize * 0.52);
  const charsPerLine = Math.max(1, Math.floor(safeWidth / approxCharWidth));
  const paragraphs = content.split(/\n+/).filter(Boolean);
  const totalLines = (paragraphs.length ? paragraphs : ['']).reduce((count, paragraph) => {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return count + 1;
    let lines = 1;
    let current = 0;
    words.forEach((word) => {
      const token = word.length + (current > 0 ? 1 : 0);
      if (current + token > charsPerLine) {
        lines += 1;
        current = word.length;
      } else {
        current += token;
      }
    });
    return count + lines;
  }, 0);
  return totalLines * fontSize * lineHeight + paddingTop + paddingBottom;
}

function getTextBackgroundColor(theme: ThemeEntity, slide: SlideEntity, object: SceneObject, renderedObjects: SceneObject[]) {
  const fallback = resolveSlideBackground(slide, theme);
  const candidates = renderedObjects
    .filter((candidate) => candidate.zIndex < object.zIndex && rectsOverlap(objectRect(candidate), objectRect(object)))
    .sort((left, right) => right.zIndex - left.zIndex);
  for (const candidate of candidates) {
    if (candidate.type === 'shape') {
      return resolveShapePresentation(theme, candidate).fill;
    }
  }
  return fallback;
}

function addBoundsIssue(projectFile: SlideScopeProjectFile, slide: SlideEntity, object: SceneObject, issues: DiagnosticIssue[]) {
  const slideSize = projectFile.slideSizes[slide.slideSizeId];
  if (!slideSize) return;
  const slideBounds = { x: 0, y: 0, width: slideSize.width, height: slideSize.height };
  if (!rectFitsInside(objectRect(object), slideBounds)) {
    issues.push(createIssue({
      type: 'outsideSafeRegion',
      severity: 'warning',
      slideId: slide.id,
      objectId: object.id,
      message: `${object.name} extends outside the slide surface.`,
      details: `The object frame (${object.x}, ${object.y}, ${object.width}, ${object.height}) crosses the fixed slide bounds of ${slideSize.width} × ${slideSize.height}.`,
    }));
  }
}

function addRegionIssue(projectFile: SlideScopeProjectFile, slide: SlideEntity, object: SceneObject, issues: DiagnosticIssue[]) {
  if (object.ownerType !== 'slide') return;
  const regions = getContentRegions(projectFile, slide);
  if (regions.length === 0) return;
  const fitsAny = regions.some((region) => rectFitsInside(objectRect(object), region));
  if (!fitsAny) {
    issues.push(createIssue({
      type: 'outsideSafeRegion',
      severity: 'warning',
      slideId: slide.id,
      objectId: object.id,
      message: `${object.name} sits outside the shell content region.`,
      details: 'This local object does not fit fully inside any content-safe shell region, which increases shell drift and rebuild inconsistency risk.',
    }));
  }
}

function addTextIssues(theme: ThemeEntity, slide: SlideEntity, object: SceneObject, renderedObjects: SceneObject[], issues: DiagnosticIssue[]) {
  if (object.type !== 'text') return;
  const presentation = resolveTextPresentation(theme, object);
  const estimatedHeight = estimateTextHeight(
    object.content,
    Math.max(1, object.width - object.padding.left - object.padding.right),
    presentation.fontSize,
    presentation.lineHeight,
    object.padding.top,
    object.padding.bottom,
  );
  if (estimatedHeight > object.height + 2) {
    issues.push(createIssue({
      type: 'overflowRisk',
      severity: estimatedHeight > object.height + presentation.fontSize ? 'error' : 'warning',
      slideId: slide.id,
      objectId: object.id,
      message: `${object.name} is likely to overflow its text box.`,
      details: `Estimated text height is about ${Math.round(estimatedHeight)}px inside a ${Math.round(object.height)}px box. That is a likely cutoff risk in final build.`,
    }));
  }
  if (presentation.fontSize < 16) {
    issues.push(createIssue({
      type: 'tinyText',
      severity: presentation.fontSize < 12 ? 'error' : 'warning',
      slideId: slide.id,
      objectId: object.id,
      message: `${object.name} uses text that is probably too small.`,
      details: `Resolved font size is ${presentation.fontSize}px. That is likely hard to read in slide-based learning.`,
    }));
  }
  const bg = getTextBackgroundColor(theme, slide, object, renderedObjects);
  const ratio = contrastRatio(presentation.color, bg);
  if (ratio !== null && ratio < 4.5) {
    issues.push(createIssue({
      type: 'contrastRisk',
      severity: ratio < 3 ? 'error' : 'warning',
      slideId: slide.id,
      objectId: object.id,
      message: `${object.name} may not have enough contrast.`,
      details: `Estimated contrast ratio is ${ratio.toFixed(2)}:1 between the resolved text color and its background. That is below the basic 4.5:1 target for normal text.`,
    }));
  }
}

function addTokenDriftIssue(theme: ThemeEntity, slideId: string, object: SceneObject, issues: DiagnosticIssue[]) {
  const details: string[] = [];
  if (object.type === 'text') {
    if (object.tokenBindings.color && resolveColorToken(theme, object.tokenBindings.color, object.color) !== object.color) {
      details.push('local text color no longer matches its bound token');
    }
    if (object.tokenBindings.typography) {
      const resolved = resolveTextPresentation(theme, object);
      if (
        resolved.fontFamily !== object.fontFamily ||
        resolved.fontSize !== object.fontSize ||
        resolved.fontWeight !== object.fontWeight ||
        resolved.lineHeight !== object.lineHeight ||
        resolved.letterSpacing !== object.letterSpacing
      ) {
        details.push('local typography no longer matches its bound token');
      }
    }
  }
  if (object.type === 'shape') {
    const resolved = resolveShapePresentation(theme, object);
    if (object.fillMode === 'gradient' && object.tokenBindings.fill) {
      details.push('gradient fill overrides the bound fill token');
    } else if (object.tokenBindings.fill && resolved.fill !== object.fill) {
      details.push('surface fill differs from its bound token');
    }
    if (object.tokenBindings.radius && resolved.radius !== object.cornerRadius) details.push('corner radius differs from its bound token');
  }
  if (object.type === 'image') {
    const resolved = resolveImagePresentation(theme, object);
    if (object.tokenBindings.radius && resolved.radius !== object.cornerRadius) details.push('image radius differs from its bound token');
  }
  if (details.length > 0) {
    issues.push(createIssue({
      type: 'tokenDrift',
      severity: 'warning',
      slideId,
      objectId: object.id,
      message: `${object.name} is drifting away from token-controlled styling.`,
      details: details.join('; '),
    }));
  }
}

function addShellDriftIssue(slide: SlideEntity, issues: DiagnosticIssue[]) {
  if (!slide.shellId) return;
  const override = slide.localOverrides?.[slide.shellId] as { hiddenObjectIds?: string[]; styleOverrides?: Array<{ objectId: string; property: string; value: unknown }> } | undefined;
  const hiddenCount = override?.hiddenObjectIds?.length ?? 0;
  const styleOverrideCount = override?.styleOverrides?.length ?? 0;
  if (!hiddenCount && !styleOverrideCount) return;
  issues.push(createIssue({
    type: 'shellDrift',
    severity: styleOverrideCount > 0 ? 'warning' : 'info',
    slideId: slide.id,
    objectId: null,
    message: `${slide.name} has local shell overrides.`,
    details: `${hiddenCount} hidden shell object${hiddenCount === 1 ? '' : 's'} and ${styleOverrideCount} local style override${styleOverrideCount === 1 ? '' : 's'} are active on this slide.`,
  }));
}

export function buildProjectDiagnostics(projectFile: SlideScopeProjectFile): DiagnosticIssue[] {
  const theme = getActiveTheme(projectFile);
  const issues: DiagnosticIssue[] = [];
  projectFile.project.slideOrder.forEach((slideId) => {
    const slide = projectFile.slides[slideId];
    if (!slide) return;
    const renderedObjects = getSlideObjects(projectFile, slide);
    addShellDriftIssue(slide, issues);
    renderedObjects.forEach((object) => {
      addBoundsIssue(projectFile, slide, object, issues);
      addRegionIssue(projectFile, slide, object, issues);
      addTextIssues(theme, slide, object, renderedObjects, issues);
      addTokenDriftIssue(theme, slide.id, object, issues);
    });
  });
  const rank = { error: 0, warning: 1, info: 2 } as const;
  return issues.sort((a, b) => rank[a.severity] - rank[b.severity] || a.message.localeCompare(b.message));
}

export function filterDiagnostics(issues: DiagnosticIssue[], filter: DiagnosticFilter) {
  return filter === 'all' ? issues : issues.filter((issue) => issue.type === filter);
}

export function countDiagnosticsByFilter(issues: DiagnosticIssue[]) {
  return {
    all: issues.length,
    outsideSafeRegion: issues.filter((issue) => issue.type === 'outsideSafeRegion').length,
    overflowRisk: issues.filter((issue) => issue.type === 'overflowRisk').length,
    contrastRisk: issues.filter((issue) => issue.type === 'contrastRisk').length,
    tinyText: issues.filter((issue) => issue.type === 'tinyText').length,
    tokenDrift: issues.filter((issue) => issue.type === 'tokenDrift').length,
    shellDrift: issues.filter((issue) => issue.type === 'shellDrift').length,
  };
}
