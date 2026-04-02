import type { SlideEntity, SlideScopeProjectFile, UiPreferences, VariantGroupEntity } from '../../domain/schema';

export interface ResolvedCompareSelection {
  primarySlideId: string | null;
  secondarySlideId: string | null;
  primarySlide: SlideEntity | null;
  secondarySlide: SlideEntity | null;
  sharedVariantGroup: VariantGroupEntity | null;
}

function isValidSlideId(projectFile: SlideScopeProjectFile, slideId: string | null | undefined): slideId is string {
  return Boolean(slideId && projectFile.slides[slideId]);
}

function getOrderedValidSlideIds(projectFile: SlideScopeProjectFile): string[] {
  return projectFile.project.slideOrder.filter((slideId) => Boolean(projectFile.slides[slideId]));
}

function getPreferredComparableSibling(projectFile: SlideScopeProjectFile, primarySlideId: string | null): string | null {
  if (!primarySlideId) {
    return null;
  }

  const primarySlide = projectFile.slides[primarySlideId];
  if (!primarySlide?.variantGroupId) {
    return null;
  }

  const group = projectFile.variantGroups[primarySlide.variantGroupId];
  if (!group) {
    return null;
  }

  if (isValidSlideId(projectFile, group.preferredSlideId) && group.preferredSlideId !== primarySlideId) {
    return group.preferredSlideId;
  }

  return group.slideIds.find((slideId) => slideId !== primarySlideId && isValidSlideId(projectFile, slideId)) ?? null;
}

function getNextDistinctSlideId(projectFile: SlideScopeProjectFile, primarySlideId: string | null): string | null {
  const orderedIds = getOrderedValidSlideIds(projectFile);
  if (!primarySlideId) {
    return orderedIds[1] ?? orderedIds[0] ?? null;
  }

  const preferredSibling = getPreferredComparableSibling(projectFile, primarySlideId);
  if (preferredSibling) {
    return preferredSibling;
  }

  return orderedIds.find((slideId) => slideId !== primarySlideId) ?? null;
}

export function resolveCompareSelection(
  projectFile: SlideScopeProjectFile,
  selectedSlideId: string | null,
  uiPreferences: UiPreferences,
): ResolvedCompareSelection {
  const orderedIds = getOrderedValidSlideIds(projectFile);
  const firstSlideId = orderedIds[0] ?? null;

  const primarySlideId =
    (isValidSlideId(projectFile, uiPreferences.comparePrimarySlideId) ? uiPreferences.comparePrimarySlideId : null) ??
    (isValidSlideId(projectFile, selectedSlideId) ? selectedSlideId : null) ??
    firstSlideId;

  const secondarySlideId =
    (isValidSlideId(projectFile, uiPreferences.compareSecondarySlideId) && uiPreferences.compareSecondarySlideId !== primarySlideId
      ? uiPreferences.compareSecondarySlideId
      : null) ?? getNextDistinctSlideId(projectFile, primarySlideId);

  const primarySlide = isValidSlideId(projectFile, primarySlideId) ? projectFile.slides[primarySlideId] : null;
  const secondarySlide = isValidSlideId(projectFile, secondarySlideId) ? projectFile.slides[secondarySlideId] : null;
  const sharedVariantGroupId =
    primarySlide &&
    secondarySlide &&
    primarySlide.variantGroupId &&
    primarySlide.variantGroupId === secondarySlide.variantGroupId
      ? primarySlide.variantGroupId
      : null;

  return {
    primarySlideId,
    secondarySlideId,
    primarySlide,
    secondarySlide,
    sharedVariantGroup: sharedVariantGroupId ? projectFile.variantGroups[sharedVariantGroupId] ?? null : null,
  };
}

export function buildComparePreferencePatch(
  current: UiPreferences,
  resolved: Pick<ResolvedCompareSelection, 'primarySlideId' | 'secondarySlideId'>,
): Partial<UiPreferences> {
  const patch: Partial<UiPreferences> = {};

  if (resolved.primarySlideId !== current.comparePrimarySlideId) {
    patch.comparePrimarySlideId = resolved.primarySlideId;
  }
  if (resolved.secondarySlideId !== current.compareSecondarySlideId) {
    patch.compareSecondarySlideId = resolved.secondarySlideId;
  }

  return patch;
}
