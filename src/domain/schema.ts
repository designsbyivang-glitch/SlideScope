export type WorkspaceKey =
  | 'overview'
  | 'slides'
  | 'shells'
  | 'theme'
  | 'compare'
  | 'diagnostics'
  | 'export';

export type ThemeMode = 'light' | 'dark';
export type ObjectType = 'text' | 'image' | 'shape';
export type TokenGroupKey = 'color' | 'typography' | 'spacing' | 'radius' | 'shadow' | 'border' | 'surface';

export interface TypographyTokenValue {
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  lineHeight: number;
  letterSpacing: number;
}

export type TokenValue = string | number | Record<string, unknown> | TypographyTokenValue;

export interface ProjectMetadata {
  author?: string;
  notes?: string;
}

export interface ProjectEntity {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  appVersion: string;
  defaultSlideSizeId: string;
  activeThemeId: string;
  defaultShellId?: string;
  slideOrder: string[];
  shellOrder: string[];
  assetOrder: string[];
  variantGroupOrder: string[];
  metadata: ProjectMetadata;
}

export interface SlideSizeEntity {
  id: string;
  name: string;
  width: number;
  height: number;
  aspectRatio: string;
  source: string;
}

export interface BackgroundModel {
  mode: 'token' | 'color' | 'image';
  surfaceToken?: string;
  color?: string;
  assetId?: string;
}

export interface SlideEntity {
  id: string;
  name: string;
  index: number;
  slideSizeId: string;
  shellId: string | null;
  background: BackgroundModel;
  objectIds: string[];
  localOverrides: Record<string, unknown>;
  variantGroupId: string | null;
  metadata: {
    notes?: string;
    tags?: string[];
  };
  createdAt: string;
  updatedAt: string;
}

export interface VariantGroupEntity {
  id: string;
  name: string;
  slideIds: string[];
  preferredSlideId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ShellRegion {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  role: string;
  acceptsObjectTypes: string[];
  locked: boolean;
}

export interface ShellEntity {
  id: string;
  name: string;
  slideSizeId: string;
  objectIds: string[];
  regions: ShellRegion[];
  rules: {
    allowLocalOverrides: boolean;
    allowHideShellObjects: boolean;
  };
  createdAt: string;
  updatedAt: string;
}

export interface TokenEntity {
  id: string;
  group: TokenGroupKey;
  name: string;
  value: TokenValue;
  description?: string;
  mode?: 'shared' | ThemeMode;
}

export interface ThemeEntity {
  id: string;
  name: string;
  tokens: Record<TokenGroupKey, TokenEntity[]>;
  createdAt: string;
  updatedAt: string;
}

export interface AssetEntity {
  id: string;
  name: string;
  type: 'image' | 'icon';
  sourceType: 'local-upload' | 'embedded';
  pathOrUri: string;
  width?: number;
  height?: number;
  fileSize?: number;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface DiagnosticIssue {
  id: string;
  type: string;
  severity: 'info' | 'warning' | 'error';
  slideId: string;
  objectId: string | null;
  message: string;
  details?: string;
  createdAt: string;
}

export type TokenBindings = Record<string, string>;
export type ObjectStyleOverrides = Record<string, string | number | boolean | Record<string, unknown> | null>;

export interface ObjectBase {
  id: string;
  type: ObjectType;
  name: string;
  ownerType: 'slide' | 'shell';
  ownerId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  zIndex: number;
  visible: boolean;
  locked: boolean;
  opacity: number;
  tokenBindings: TokenBindings;
  styleOverrides: ObjectStyleOverrides;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface TextObject extends ObjectBase {
  type: 'text';
  content: string;
  textRole: 'heading' | 'body' | 'caption' | 'label';
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  lineHeight: number;
  letterSpacing: number;
  textAlign: 'left' | 'center' | 'right';
  verticalAlign: 'top' | 'middle' | 'bottom';
  color: string;
  padding: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
  maxLineLengthCh?: number;
}

export interface ImageObject extends ObjectBase {
  type: 'image';
  assetId: string;
  fitMode: 'fit' | 'fill' | 'stretch' | 'original';
  crop: {
    x: number;
    y: number;
    width: number;
    height: number;
    focalPointX: number;
    focalPointY: number;
  };
  cornerRadius: number;
  border: {
    width: number;
    color: string;
  } | null;
  shadow: {
    x: number;
    y: number;
    blur: number;
    spread: number;
    color: string;
  } | null;
  altText: string;
}

export type ShapeFillMode = 'solid' | 'gradient';
export type ShapeGradientDirection = 'topToBottom' | 'leftToRight' | 'diagonal';

export interface ShapeGradientFill {
  type: 'linear';
  startColor: string;
  endColor: string;
  direction: ShapeGradientDirection;
}

export interface ShapeObject extends ObjectBase {
  type: 'shape';
  shapeType: 'rectangle' | 'square' | 'roundedSquare' | 'circle';
  fillMode: ShapeFillMode;
  fill: string;
  gradient: ShapeGradientFill | null;
  stroke: {
    width: number;
    color: string;
  } | null;
  cornerRadius: number;
  shadow: {
    x: number;
    y: number;
    blur: number;
    spread: number;
    color: string;
  } | null;
}

export type SceneObject = TextObject | ImageObject | ShapeObject;

export interface SlideScopeProjectFile {
  project: ProjectEntity;
  slideSizes: Record<string, SlideSizeEntity>;
  slides: Record<string, SlideEntity>;
  shells: Record<string, ShellEntity>;
  themes: Record<string, ThemeEntity>;
  assets: Record<string, AssetEntity>;
  objects: Record<string, SceneObject>;
  variantGroups: Record<string, VariantGroupEntity>;
  diagnostics: DiagnosticIssue[];
  exports: Array<Record<string, unknown>>;
}

export interface UiPreferences {
  activeWorkspace: WorkspaceKey;
  leftPaneWidth: number;
  rightPaneWidth: number;
  leftPaneCollapsed: boolean;
  rightPaneCollapsed: boolean;
  leftPaneCollapsedByWorkspace?: Partial<Record<WorkspaceKey, boolean>>;
  rightPaneCollapsedByWorkspace?: Partial<Record<WorkspaceKey, boolean>>;
  zoomMode: 'fit' | 'custom';
  zoomLevel: number;
  shellZoomMode: 'fit' | 'custom';
  shellZoomLevel: number;
  compareZoomMode: 'fit' | 'custom';
  compareZoomLevel: number;
  comparePrimarySlideId: string | null;
  compareSecondarySlideId: string | null;
  diagnosticFilter: 'all' | 'outsideSafeRegion' | 'overflowRisk' | 'contrastRisk' | 'tinyText' | 'tokenDrift' | 'shellDrift';
  selectedDiagnosticIssueId: string | null;
  showGrid: boolean;
  showGuides: boolean;
  showRulers: boolean;
  lastOpenedProjectId: string | null;
  themeMode: ThemeMode;
  activeThemeTokenGroup: TokenGroupKey;
  selectedThemeTokenId: string | null;
  selectedShellId: string | null;
  recentColors?: string[];
}

export interface RecentProjectEntry {
  id: string;
  name: string;
  updatedAt: string;
  description?: string;
}

export interface SelectionState {
  selectedSlideId: string | null;
  selectedObjectIds: string[];
  selectionType: 'slide' | 'object' | 'none';
}
