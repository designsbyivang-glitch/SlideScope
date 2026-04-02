import type { SlideScopeProjectFile } from './schema';
import { normalizeTheme } from './theme';

export function isProjectFile(value: unknown): value is SlideScopeProjectFile {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const file = value as Partial<SlideScopeProjectFile>;

  return Boolean(
    file.project &&
      file.project.id &&
      file.project.name &&
      file.project.defaultSlideSizeId &&
      file.slides &&
      file.slideSizes &&
      file.themes,
  );
}

export function normalizeProjectFile(projectFile: SlideScopeProjectFile): SlideScopeProjectFile {
  const normalizedThemes = Object.fromEntries(
    Object.entries(projectFile.themes ?? {}).map(([themeId, theme]) => [themeId, normalizeTheme(theme)]),
  );

  return {
    ...projectFile,
    slideSizes: projectFile.slideSizes ?? {},
    slides: projectFile.slides ?? {},
    shells: projectFile.shells ?? {},
    themes: normalizedThemes,
    assets: projectFile.assets ?? {},
    objects: Object.fromEntries(
      Object.entries(projectFile.objects ?? {}).map(([objectId, object]) => {
        const baseObject = {
          ...object,
          tokenBindings: object.tokenBindings ?? {},
          styleOverrides: object.styleOverrides ?? {},
          metadata: object.metadata ?? {},
        };

        if (baseObject.type === 'shape') {
          return [
            objectId,
            {
              ...baseObject,
              fillMode: baseObject.fillMode ?? 'solid',
              gradient: baseObject.gradient
                ? {
                    type: 'linear',
                    startColor: baseObject.gradient.startColor ?? baseObject.fill ?? '#DBEAFE',
                    endColor: baseObject.gradient.endColor ?? baseObject.fill ?? '#93C5FD',
                    direction: baseObject.gradient.direction ?? 'topToBottom',
                  }
                : null,
            },
          ];
        }

        return [objectId, baseObject];
      }),
    ),
    variantGroups: projectFile.variantGroups ?? {},
    diagnostics: projectFile.diagnostics ?? [],
    exports: projectFile.exports ?? [],
    project: {
      ...projectFile.project,
      slideOrder: projectFile.project.slideOrder ?? [],
      shellOrder: projectFile.project.shellOrder ?? [],
      assetOrder: projectFile.project.assetOrder ?? [],
      variantGroupOrder: projectFile.project.variantGroupOrder ?? [],
      metadata: projectFile.project.metadata ?? {},
    },
  };
}
