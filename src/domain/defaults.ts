import { nowIso } from '../lib/date';
import { createStableId } from '../lib/id';
import type {
  AssetEntity,
  ImageObject,
  ProjectEntity,
  SceneObject,
  ShellEntity,
  ShapeObject,
  SlideEntity,
  SlideScopeProjectFile,
  SlideSizeEntity,
  TextObject,
  ThemeEntity,
  TokenEntity,
  TokenGroupKey,
  TypographyTokenValue,
  UiPreferences,
  WorkspaceKey,
} from './schema';

export const APP_VERSION = '0.10.0';

export const SLIDE_SIZE_PRESETS: SlideSizeEntity[] = [
  {
    id: 'size_16_9_hd',
    name: '16:9 HD',
    width: 1280,
    height: 720,
    aspectRatio: '16:9',
    source: 'preset',
  },
  {
    id: 'size_4_3_standard',
    name: '4:3 Standard',
    width: 1024,
    height: 768,
    aspectRatio: '4:3',
    source: 'preset',
  },
];

function token(
  id: string,
  group: TokenGroupKey,
  name: string,
  value: TokenEntity['value'],
  mode: TokenEntity['mode'] = 'shared',
): TokenEntity {
  return { id, group, name, value, mode };
}

function typographyValue(
  fontFamily: string,
  fontSize: number,
  fontWeight: number,
  lineHeight: number,
  letterSpacing = 0,
): TypographyTokenValue {
  return {
    fontFamily,
    fontSize,
    fontWeight,
    lineHeight,
    letterSpacing,
  };
}

function buildStarterImageUri(): string {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900" fill="none">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1200" y2="900" gradientUnits="userSpaceOnUse">
          <stop stop-color="#DCE7FF"/>
          <stop offset="1" stop-color="#B8D0FF"/>
        </linearGradient>
        <linearGradient id="card" x1="200" y1="160" x2="900" y2="760" gradientUnits="userSpaceOnUse">
          <stop stop-color="#0F172A" stop-opacity="0.88"/>
          <stop offset="1" stop-color="#1D4ED8" stop-opacity="0.74"/>
        </linearGradient>
      </defs>
      <rect width="1200" height="900" rx="48" fill="url(#bg)"/>
      <circle cx="930" cy="280" r="190" fill="#EEF4FF"/>
      <circle cx="960" cy="300" r="150" fill="#C7DAFF"/>
      <rect x="140" y="110" width="520" height="680" rx="40" fill="url(#card)"/>
      <rect x="210" y="220" width="370" height="34" rx="17" fill="#FFFFFF" fill-opacity="0.82"/>
      <rect x="210" y="286" width="292" height="22" rx="11" fill="#D7E4FF" fill-opacity="0.88"/>
      <rect x="210" y="336" width="320" height="22" rx="11" fill="#D7E4FF" fill-opacity="0.68"/>
      <rect x="210" y="386" width="266" height="22" rx="11" fill="#D7E4FF" fill-opacity="0.58"/>
      <rect x="210" y="580" width="164" height="54" rx="27" fill="#FFFFFF" fill-opacity="0.94"/>
      <rect x="730" y="176" width="300" height="420" rx="36" fill="#FFFFFF" fill-opacity="0.78"/>
      <rect x="770" y="226" width="220" height="220" rx="110" fill="#9FBFFF"/>
      <rect x="790" y="490" width="180" height="22" rx="11" fill="#7BA4FF" fill-opacity="0.7"/>
      <rect x="790" y="532" width="140" height="22" rx="11" fill="#7BA4FF" fill-opacity="0.45"/>
    </svg>
  `;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export function createDefaultTheme(): ThemeEntity {
  const timestamp = nowIso();

  return {
    id: 'theme_default',
    name: 'Default Workstation Theme',
    createdAt: timestamp,
    updatedAt: timestamp,
    tokens: {
      color: [
        token('background.canvas', 'color', 'Canvas Background', '#F4F6FB'),
        token('surface.panel', 'color', 'Panel Surface', '#FFFFFF'),
        token('surface.subtle', 'color', 'Subtle Surface', '#F8FAFC'),
        token('text.primary', 'color', 'Primary Text', '#111827'),
        token('text.secondary', 'color', 'Secondary Text', '#4B5563'),
        token('accent.primary', 'color', 'Accent', '#2563EB'),
        token('focus.ring', 'color', 'Focus Ring', '#3B82F6'),
      ],
      typography: [
        token('type.display', 'typography', 'Display', typographyValue('Inter, system-ui, sans-serif', 40, 700, 1.12, -0.6)),
        token('type.title', 'typography', 'Title', typographyValue('Inter, system-ui, sans-serif', 24, 600, 1.25)),
        token('type.body', 'typography', 'Body', typographyValue('Inter, system-ui, sans-serif', 18, 400, 1.5)),
        token('type.label', 'typography', 'Label', typographyValue('Inter, system-ui, sans-serif', 12, 600, 1.4)),
      ],
      spacing: [
        token('space.4', 'spacing', '4', 4),
        token('space.8', 'spacing', '8', 8),
        token('space.12', 'spacing', '12', 12),
        token('space.16', 'spacing', '16', 16),
        token('space.24', 'spacing', '24', 24),
        token('space.32', 'spacing', '32', 32),
        token('space.40', 'spacing', '40', 40),
      ],
      radius: [
        token('radius.sm', 'radius', 'Small Radius', 6),
        token('radius.md', 'radius', 'Medium Radius', 10),
        token('radius.lg', 'radius', 'Large Radius', 14),
      ],
      shadow: [token('shadow.card', 'shadow', 'Card Shadow', '0 8px 24px rgba(15, 23, 42, 0.08)')],
      border: [token('border.subtle', 'border', 'Subtle Border', '#D7DEEA')],
      surface: [
        token('surface.canvas', 'surface', 'Canvas Surface', '#FFFFFF'),
        token('surface.stage', 'surface', 'Stage Surface', '#E9EEF8'),
      ],
    },
  };
}

export function createStarterShell(slideSizeId: string): ShellEntity {
  const timestamp = nowIso();
  return {
    id: 'shell_blank',
    name: 'Blank Shell',
    slideSizeId,
    objectIds: [],
    regions: [
      {
        id: 'region_content_main',
        name: 'Main Content',
        x: 96,
        y: 88,
        width: 1088,
        height: 544,
        role: 'content',
        acceptsObjectTypes: ['text', 'image', 'shape'],
        locked: false,
      },
    ],
    rules: {
      allowLocalOverrides: true,
      allowHideShellObjects: false,
    },
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function createStarterAsset(): AssetEntity {
  const timestamp = nowIso();
  return {
    id: createStableId('asset_'),
    name: 'starter-hero.svg',
    type: 'image',
    sourceType: 'embedded',
    pathOrUri: buildStarterImageUri(),
    width: 1200,
    height: 900,
    metadata: {
      tags: ['starter', 'hero'],
    },
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function createStarterObjects(slideId: string, assetId: string): SceneObject[] {
  const timestamp = nowIso();

  const cardShape: ShapeObject = {
    id: createStableId('obj_'),
    type: 'shape',
    name: 'Primary Card',
    ownerType: 'slide',
    ownerId: slideId,
    x: 72,
    y: 72,
    width: 1136,
    height: 576,
    rotation: 0,
    zIndex: 1,
    visible: true,
    locked: false,
    opacity: 1,
    tokenBindings: {
      fill: 'surface.canvas',
      border: 'border.subtle',
      shadow: 'shadow.card',
      radius: 'radius.lg',
    },
    styleOverrides: {},
    metadata: {
      regionId: 'region_content_main',
    },
    shapeType: 'rectangle',
    fillMode: 'solid',
    fill: '#FFFFFF',
    gradient: null,
    stroke: {
      width: 1,
      color: '#D7DEEA',
    },
    cornerRadius: 18,
    shadow: {
      x: 0,
      y: 16,
      blur: 48,
      spread: 0,
      color: 'rgba(15, 23, 42, 0.10)',
    },
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  const heading: TextObject = {
    id: createStableId('obj_'),
    type: 'text',
    name: 'Hero Heading',
    ownerType: 'slide',
    ownerId: slideId,
    x: 124,
    y: 134,
    width: 460,
    height: 90,
    rotation: 0,
    zIndex: 10,
    visible: true,
    locked: false,
    opacity: 1,
    tokenBindings: {
      color: 'text.primary',
      typography: 'type.display',
    },
    styleOverrides: {},
    metadata: {
      regionId: 'region_content_main',
    },
    content: 'Build faster before Storyline.',
    textRole: 'heading',
    fontFamily: 'Inter, system-ui, sans-serif',
    fontSize: 40,
    fontWeight: 700,
    lineHeight: 1.12,
    letterSpacing: -0.6,
    textAlign: 'left',
    verticalAlign: 'top',
    color: '#0F172A',
    padding: {
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    },
    maxLineLengthCh: 22,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  const body: TextObject = {
    id: createStableId('obj_'),
    type: 'text',
    name: 'Body Copy',
    ownerType: 'slide',
    ownerId: slideId,
    x: 124,
    y: 262,
    width: 430,
    height: 128,
    rotation: 0,
    zIndex: 11,
    visible: true,
    locked: false,
    opacity: 1,
    tokenBindings: {
      color: 'text.secondary',
      typography: 'type.body',
    },
    styleOverrides: {},
    metadata: {
      regionId: 'region_content_main',
    },
    content:
      'This seeded slide proves the Phase 2 canvas engine. Text, image, and shape objects now render from saved project data instead of placeholder chrome.',
    textRole: 'body',
    fontFamily: 'Inter, system-ui, sans-serif',
    fontSize: 18,
    fontWeight: 400,
    lineHeight: 1.5,
    letterSpacing: 0,
    textAlign: 'left',
    verticalAlign: 'top',
    color: '#475467',
    padding: {
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    },
    maxLineLengthCh: 34,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  const image: ImageObject = {
    id: createStableId('obj_'),
    type: 'image',
    name: 'Starter Image',
    ownerType: 'slide',
    ownerId: slideId,
    x: 744,
    y: 126,
    width: 360,
    height: 420,
    rotation: 0,
    zIndex: 8,
    visible: true,
    locked: false,
    opacity: 1,
    tokenBindings: {
      radius: 'radius.lg',
      shadow: 'shadow.card',
    },
    styleOverrides: {},
    metadata: {
      regionId: 'region_content_main',
    },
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
    cornerRadius: 28,
    border: null,
    shadow: {
      x: 0,
      y: 14,
      blur: 34,
      spread: 0,
      color: 'rgba(29, 78, 216, 0.18)',
    },
    altText: 'Starter illustration tile',
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  return [cardShape, heading, body, image];
}

export function createStarterSlide(slideSizeId: string, objectIds: string[]): SlideEntity {
  const timestamp = nowIso();
  return {
    id: createStableId('slide_'),
    name: 'Slide 1',
    index: 1,
    slideSizeId,
    shellId: null,
    background: {
      mode: 'token',
      surfaceToken: 'surface.canvas',
    },
    objectIds,
    localOverrides: {},
    variantGroupId: null,
    metadata: {
      notes: 'Starter slide for the project foundation.',
      tags: ['starter'],
    },
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function createProjectRecord(input: {
  name: string;
  description?: string;
  slideSizeId: string;
}): SlideScopeProjectFile {
  const timestamp = nowIso();
  const theme = createDefaultTheme();
  const shell = createStarterShell(input.slideSizeId);
  const asset = createStarterAsset();
  const provisionalSlideId = createStableId('slide_');
  const objects = createStarterObjects(provisionalSlideId, asset.id);
  const slide = createStarterSlide(
    input.slideSizeId,
    objects.map((object) => object.id),
  );

  const normalizedObjects = objects.map((object) => ({ ...object, ownerId: slide.id }));

  const project: ProjectEntity = {
    id: createStableId('project_'),
    name: input.name.trim() || 'Untitled SlideScope Project',
    description: input.description?.trim() || '',
    createdAt: timestamp,
    updatedAt: timestamp,
    version: 1,
    appVersion: APP_VERSION,
    defaultSlideSizeId: input.slideSizeId,
    activeThemeId: theme.id,
    defaultShellId: shell.id,
    slideOrder: [slide.id],
    shellOrder: [shell.id],
    assetOrder: [asset.id],
    variantGroupOrder: [],
    metadata: {
      author: '',
      notes: '',
    },
  };

  return {
    project,
    slideSizes: Object.fromEntries(SLIDE_SIZE_PRESETS.map((size) => [size.id, size])),
    slides: {
      [slide.id]: slide,
    },
    shells: {
      [shell.id]: shell,
    },
    themes: {
      [theme.id]: theme,
    },
    assets: {
      [asset.id]: asset,
    },
    objects: Object.fromEntries(normalizedObjects.map((object) => [object.id, object])),
    variantGroups: {},
    diagnostics: [],
    exports: [],
  };
}

export const DEFAULT_UI_PREFERENCES: UiPreferences = {
  activeWorkspace: 'slides',
  leftPaneWidth: 256,
  rightPaneWidth: 360,
  leftPaneCollapsed: false,
  rightPaneCollapsed: false,
  leftPaneCollapsedByWorkspace: {},
  rightPaneCollapsedByWorkspace: {},
  zoomMode: 'fit',
  zoomLevel: 1,
  shellZoomMode: 'fit',
  shellZoomLevel: 1,
  compareZoomMode: 'fit',
  compareZoomLevel: 1,
  comparePrimarySlideId: null,
  compareSecondarySlideId: null,
  diagnosticFilter: 'all',
  selectedDiagnosticIssueId: null,
  showGrid: true,
  showGuides: true,
  showRulers: false,
  lastOpenedProjectId: null,
  themeMode: 'light',
  activeThemeTokenGroup: 'color',
  selectedThemeTokenId: null,
  selectedShellId: null,
  recentColors: [],
};

export const WORKSPACE_LABELS: Record<WorkspaceKey, string> = {
  overview: 'Overview',
  slides: 'Slides',
  shells: 'Shells',
  theme: 'Theme',
  compare: 'Compare',
  diagnostics: 'Diagnostics',
  export: 'Export',
};
