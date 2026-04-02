import type {
  BackgroundModel,
  ImageObject,
  SceneObject,
  ShapeObject,
  SlideEntity,
  SlideScopeProjectFile,
  TextObject,
  ThemeEntity,
  TokenEntity,
  TokenGroupKey,
  TypographyTokenValue,
} from './schema';

export const TOKEN_GROUPS: TokenGroupKey[] = ['color', 'typography', 'spacing', 'radius', 'shadow', 'border', 'surface'];


function clampChannel(value: number) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function parseHexColor(value: string): { r: number; g: number; b: number } | null {
  const trimmed = value.trim();
  const fullHex = /^#([0-9a-fA-F]{6})$/;
  const shortHex = /^#([0-9a-fA-F]{3})$/;
  if (fullHex.test(trimmed)) {
    const [, hex] = trimmed.match(fullHex) ?? [];
    return {
      r: Number.parseInt(hex.slice(0, 2), 16),
      g: Number.parseInt(hex.slice(2, 4), 16),
      b: Number.parseInt(hex.slice(4, 6), 16),
    };
  }
  if (shortHex.test(trimmed)) {
    const [, hex] = trimmed.match(shortHex) ?? [];
    return {
      r: Number.parseInt(hex[0] + hex[0], 16),
      g: Number.parseInt(hex[1] + hex[1], 16),
      b: Number.parseInt(hex[2] + hex[2], 16),
    };
  }
  return null;
}

function toHexColor(color: { r: number; g: number; b: number }) {
  return `#${clampChannel(color.r).toString(16).padStart(2, '0')}${clampChannel(color.g).toString(16).padStart(2, '0')}${clampChannel(color.b).toString(16).padStart(2, '0')}`.toUpperCase();
}

function mixHexColors(base: string, target: string, amount: number) {
  const start = parseHexColor(base);
  const end = parseHexColor(target);
  if (!start || !end) {
    return base;
  }
  return toHexColor({
    r: start.r + (end.r - start.r) * amount,
    g: start.g + (end.g - start.g) * amount,
    b: start.b + (end.b - start.b) * amount,
  });
}

function relativeLuminance(color: string) {
  const parsed = parseHexColor(color);
  if (!parsed) return 0.4;
  const normalize = (channel: number) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const r = normalize(parsed.r);
  const g = normalize(parsed.g);
  const b = normalize(parsed.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function deriveGradientEndColor(color: string) {
  return relativeLuminance(color) > 0.72 ? mixHexColors(color, '#0F172A', 0.16) : mixHexColors(color, '#FFFFFF', 0.22);
}


export function isTypographyTokenValue(value: unknown): value is TypographyTokenValue {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Partial<TypographyTokenValue>;
  return (
    typeof candidate.fontFamily === 'string' &&
    typeof candidate.fontSize === 'number' &&
    typeof candidate.fontWeight === 'number' &&
    typeof candidate.lineHeight === 'number' &&
    typeof candidate.letterSpacing === 'number'
  );
}

export function parseTypographyTokenValue(value: string): TypographyTokenValue | null {
  const trimmed = value.trim();
  const match = trimmed.match(/^(\d+)\s+([\d.]+)px\/([\d.]+)\s+(.+)$/);
  if (!match) {
    return null;
  }

  return {
    fontWeight: Number(match[1]),
    fontSize: Number(match[2]),
    lineHeight: Number(match[3]),
    fontFamily: match[4].trim(),
    letterSpacing: 0,
  };
}

export function normalizeTokenValue(token: TokenEntity): TokenEntity {
  if (token.group !== 'typography') {
    return token;
  }

  if (isTypographyTokenValue(token.value)) {
    return token;
  }

  if (typeof token.value === 'string') {
    const parsed = parseTypographyTokenValue(token.value);
    if (parsed) {
      return {
        ...token,
        value: parsed,
      };
    }
  }

  return {
    ...token,
    value: {
      fontFamily: 'Inter, system-ui, sans-serif',
      fontSize: 16,
      fontWeight: 400,
      lineHeight: 1.4,
      letterSpacing: 0,
    },
  };
}

export function normalizeTheme(theme: ThemeEntity): ThemeEntity {
  const nextTokens = TOKEN_GROUPS.reduce<ThemeEntity['tokens']>((acc, group) => {
    acc[group] = (theme.tokens[group] ?? []).map((token) => normalizeTokenValue({ ...token, group }));
    return acc;
  }, {
    color: [],
    typography: [],
    spacing: [],
    radius: [],
    shadow: [],
    border: [],
    surface: [],
  });

  return {
    ...theme,
    tokens: nextTokens,
  };
}

export function findToken(theme: ThemeEntity | null | undefined, tokenId: string | null | undefined): TokenEntity | null {
  if (!theme || !tokenId) {
    return null;
  }

  for (const group of TOKEN_GROUPS) {
    const match = theme.tokens[group].find((token) => token.id === tokenId);
    if (match) {
      return match;
    }
  }

  return null;
}

export function getActiveTheme(projectFile: SlideScopeProjectFile): ThemeEntity {
  return normalizeTheme(projectFile.themes[projectFile.project.activeThemeId]);
}

export function resolveColorToken(theme: ThemeEntity, tokenId: string | undefined, fallback: string): string {
  const token = findToken(theme, tokenId);
  return token && typeof token.value === 'string' ? token.value : fallback;
}

export function resolveNumberToken(theme: ThemeEntity, tokenId: string | undefined, fallback: number): number {
  const token = findToken(theme, tokenId);
  return token && typeof token.value === 'number' ? token.value : fallback;
}

export function resolveShadowToken(theme: ThemeEntity, tokenId: string | undefined, fallback: string): string {
  const token = findToken(theme, tokenId);
  return token && typeof token.value === 'string' ? token.value : fallback;
}

export function resolveTypographyToken(
  theme: ThemeEntity,
  tokenId: string | undefined,
  fallback: Pick<TextObject, 'fontFamily' | 'fontSize' | 'fontWeight' | 'lineHeight' | 'letterSpacing'>,
) {
  const token = findToken(theme, tokenId);
  if (token && isTypographyTokenValue(token.value)) {
    return token.value;
  }
  return fallback;
}

export function resolveSlideBackground(slide: SlideEntity, theme: ThemeEntity): string {
  const background = slide.background;
  if (background.mode === 'color' && background.color) {
    return background.color;
  }
  if (background.mode === 'token') {
    return resolveColorToken(theme, background.surfaceToken, '#FFFFFF');
  }
  return '#FFFFFF';
}

export function resolveTextPresentation(theme: ThemeEntity, object: TextObject) {
  const typography = resolveTypographyToken(theme, object.tokenBindings.typography ?? object.tokenBindings.fontFamily, {
    fontFamily: object.fontFamily,
    fontSize: object.fontSize,
    fontWeight: object.fontWeight,
    lineHeight: object.lineHeight,
    letterSpacing: object.letterSpacing,
  });

  return {
    color: resolveColorToken(theme, object.tokenBindings.color, object.color),
    fontFamily: typography.fontFamily,
    fontSize: typography.fontSize,
    fontWeight: typography.fontWeight,
    lineHeight: typography.lineHeight,
    letterSpacing: typography.letterSpacing,
  };
}

export function getGradientAngle(direction: 'topToBottom' | 'leftToRight' | 'diagonal') {
  switch (direction) {
    case 'leftToRight':
      return 90;
    case 'diagonal':
      return 135;
    case 'topToBottom':
    default:
      return 180;
  }
}

export function formatShadowValue(shadow: { x: number; y: number; blur: number; spread: number; color: string } | null) {
  return shadow ? `${shadow.x}px ${shadow.y}px ${shadow.blur}px ${shadow.spread}px ${shadow.color}` : 'none';
}

export function resolveShapeBorderRadius(object: ShapeObject, radius: number) {
  if (object.shapeType === 'circle') {
    return '999px';
  }
  if (object.shapeType === 'square') {
    return 0;
  }
  return radius;
}

export function resolveShapePresentation(theme: ThemeEntity, object: ShapeObject) {
  const solidFill = resolveColorToken(theme, object.tokenBindings.fill, object.fill);
  const gradient = object.fillMode === 'gradient'
    ? {
        startColor: object.gradient?.startColor ?? solidFill,
        endColor: object.gradient?.endColor ?? deriveGradientEndColor(solidFill),
        direction: object.gradient?.direction ?? 'topToBottom',
      }
    : null;

  return {
    fill: gradient ? gradient.startColor : solidFill,
    fillCss: gradient
      ? `linear-gradient(${getGradientAngle(gradient.direction)}deg, ${gradient.startColor} 0%, ${gradient.endColor} 100%)`
      : solidFill,
    fillMode: object.fillMode,
    gradient,
    radius: resolveNumberToken(theme, object.tokenBindings.radius, object.cornerRadius),
    shadow: resolveShadowToken(
      theme,
      object.tokenBindings.shadow,
      formatShadowValue(object.shadow),
    ),
    borderColor: resolveColorToken(theme, object.tokenBindings.border, object.stroke?.color ?? '#D7DEEA'),
  };
}

export function getImageObjectFit(fitMode: ImageObject['fitMode']): 'cover' | 'contain' | 'fill' {
  if (fitMode === 'stretch') {
    return 'fill';
  }
  if (fitMode === 'fit') {
    return 'contain';
  }
  return 'cover';
}

export function resolveImagePresentation(theme: ThemeEntity, object: ImageObject) {
  const focalPointX = object.crop.focalPointX ?? 0.5;
  const focalPointY = object.crop.focalPointY ?? 0.5;
  const cropScale = Number((1 / Math.max(0.2, object.crop.width || 1)).toFixed(3));

  return {
    radius: resolveNumberToken(theme, object.tokenBindings.radius, object.cornerRadius),
    shadow: resolveShadowToken(
      theme,
      object.tokenBindings.shadow,
      formatShadowValue(object.shadow),
    ),
    objectFit: getImageObjectFit(object.fitMode),
    objectPosition: `${focalPointX * 100}% ${focalPointY * 100}%`,
    transform: `scale(${cropScale})`,
    transformOrigin: `${focalPointX * 100}% ${focalPointY * 100}%`,
  };
}

export function createTokenDraft(group: TokenGroupKey, index: number): TokenEntity {
  const id = `${group}.custom_${index}`;

  switch (group) {
    case 'color':
      return { id, group, name: 'New Color', value: '#4F46E5', mode: 'shared' };
    case 'surface':
      return { id, group, name: 'New Surface', value: '#FFFFFF', mode: 'shared' };
    case 'border':
      return { id, group, name: 'New Border', value: '#CBD5E1', mode: 'shared' };
    case 'spacing':
      return { id, group, name: 'New Spacing', value: 16, mode: 'shared' };
    case 'radius':
      return { id, group, name: 'New Radius', value: 12, mode: 'shared' };
    case 'shadow':
      return { id, group, name: 'New Shadow', value: '0 10px 24px rgba(15, 23, 42, 0.12)', mode: 'shared' };
    case 'typography':
      return {
        id,
        group,
        name: 'New Typography',
        mode: 'shared',
        value: {
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSize: 16,
          fontWeight: 400,
          lineHeight: 1.4,
          letterSpacing: 0,
        },
      };
    default:
      return { id, group, name: 'New Token', value: '', mode: 'shared' };
  }
}

function applyTypographyValue(object: TextObject, tokenValue: TypographyTokenValue): TextObject {
  return {
    ...object,
    fontFamily: tokenValue.fontFamily,
    fontSize: tokenValue.fontSize,
    fontWeight: tokenValue.fontWeight,
    lineHeight: tokenValue.lineHeight,
    letterSpacing: tokenValue.letterSpacing,
  };
}

export function applyTokenBindingToObject(object: SceneObject, theme: ThemeEntity, binding: string, tokenId: string | null): SceneObject {
  const nextBindings = { ...object.tokenBindings };
  if (!tokenId) {
    delete nextBindings[binding];
    return {
      ...object,
      tokenBindings: nextBindings,
    };
  }

  nextBindings[binding] = tokenId;
  const token = findToken(theme, tokenId);
  if (!token) {
    return {
      ...object,
      tokenBindings: nextBindings,
    };
  }

  if (object.type === 'text') {
    if (binding === 'color' && typeof token.value === 'string') {
      return { ...object, tokenBindings: nextBindings, color: token.value };
    }
    if ((binding === 'typography' || binding === 'fontFamily') && isTypographyTokenValue(token.value)) {
      return { ...applyTypographyValue(object, token.value), tokenBindings: nextBindings };
    }
  }

  if (object.type === 'shape') {
    if (binding === 'fill' && typeof token.value === 'string') {
      return { ...object, tokenBindings: nextBindings, fill: token.value };
    }
    if (binding === 'radius' && typeof token.value === 'number') {
      return { ...object, tokenBindings: nextBindings, cornerRadius: token.value };
    }
    if (binding === 'shadow' && typeof token.value === 'string') {
      return { ...object, tokenBindings: nextBindings };
    }
    if (binding === 'border' && typeof token.value === 'string') {
      return {
        ...object,
        tokenBindings: nextBindings,
        stroke: object.stroke ? { ...object.stroke, color: token.value } : { width: 1, color: token.value },
      };
    }
  }

  if (object.type === 'image') {
    if (binding === 'radius' && typeof token.value === 'number') {
      return { ...object, tokenBindings: nextBindings, cornerRadius: token.value };
    }
    if (binding === 'shadow' && typeof token.value === 'string') {
      return { ...object, tokenBindings: nextBindings };
    }
  }

  return {
    ...object,
    tokenBindings: nextBindings,
  };
}

export function getThemeTokenOptions(theme: ThemeEntity, groups: TokenGroupKey[]) {
  return groups.flatMap((group) => theme.tokens[group].map((token) => ({ value: token.id, label: `${token.name} (${token.id})` })));
}

export function getTokenValueLabel(token: TokenEntity): string {
  if (typeof token.value === 'number') {
    return `${token.value}`;
  }
  if (typeof token.value === 'string') {
    return token.value;
  }
  if (isTypographyTokenValue(token.value)) {
    return `${token.value.fontFamily} · ${token.value.fontSize}px`;
  }
  return JSON.stringify(token.value);
}

export function getPreviewTheme(projectFile: SlideScopeProjectFile) {
  return getActiveTheme(projectFile);
}

export function resolveBackgroundPreview(background: BackgroundModel, theme: ThemeEntity): string {
  if (background.mode === 'token') {
    return resolveColorToken(theme, background.surfaceToken, '#FFFFFF');
  }
  if (background.mode === 'color') {
    return background.color ?? '#FFFFFF';
  }
  return '#FFFFFF';
}
