import test from 'node:test';
import assert from 'node:assert/strict';
import { buildComparePreferencePatch, resolveCompareSelection } from '../src/features/compare/compare-state.ts';

function makeCompareProject() {
  const slideAId = 'slide_a';
  const slideBId = 'slide_b';
  const slideCId = 'slide_c';
  const groupId = 'variant_group_a';

  return {
    project: {
      slideOrder: [slideAId, slideBId, slideCId],
    },
    slides: {
      [slideAId]: { id: slideAId, name: 'Variant A', variantGroupId: groupId },
      [slideBId]: { id: slideBId, name: 'Variant B', variantGroupId: groupId },
      [slideCId]: { id: slideCId, name: 'Variant C', variantGroupId: groupId },
    },
    variantGroups: {
      [groupId]: {
        id: groupId,
        name: 'Variant Group A',
        slideIds: [slideAId, slideBId, slideCId],
        preferredSlideId: slideCId,
      },
    },
  } as any;
}

const defaultUiPreferences = {
  comparePrimarySlideId: null,
  compareSecondarySlideId: null,
} as any;

test('compare state prefers a distinct preferred sibling from the same variant group', () => {
  const project = makeCompareProject();
  const resolved = resolveCompareSelection(project, 'slide_a', {
    ...defaultUiPreferences,
    comparePrimarySlideId: 'slide_a',
    compareSecondarySlideId: null,
  });

  assert.equal(resolved.primarySlideId, 'slide_a');
  assert.equal(resolved.secondarySlideId, 'slide_c');
  assert.equal(resolved.sharedVariantGroup?.preferredSlideId, 'slide_c');
});

test('compare state does not force the same slide on both sides when only one slide exists', () => {
  const project = {
    project: {
      slideOrder: ['slide_only'],
    },
    slides: {
      slide_only: { id: 'slide_only', name: 'Only slide', variantGroupId: null },
    },
    variantGroups: {},
  } as any;

  const resolved = resolveCompareSelection(project, 'slide_only', {
    ...defaultUiPreferences,
    comparePrimarySlideId: 'slide_only',
    compareSecondarySlideId: 'slide_only',
  });

  assert.equal(resolved.primarySlideId, 'slide_only');
  assert.equal(resolved.secondarySlideId, null);
});

test('compare preference patch only persists normalized pair values', () => {
  const patch = buildComparePreferencePatch(
    {
      ...defaultUiPreferences,
      comparePrimarySlideId: 'slide_a',
      compareSecondarySlideId: 'slide_b',
    },
    {
      primarySlideId: 'slide_a',
      secondarySlideId: 'slide_c',
    },
  );

  assert.deepEqual(patch, { compareSecondarySlideId: 'slide_c' });
});
