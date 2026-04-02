import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptySelectionState,
  createSlideSelectionState,
  createObjectSelectionState,
  filterSelectedObjectIdsForSlide,
  filterShellSelectionIds,
} from '../src/state/selection-state.ts';
import type { SlideScopeProjectFile, SlideEntity, ShellEntity } from '../src/domain/schema.ts';

function makeProject(): SlideScopeProjectFile {
  const slide: SlideEntity = {
    id: 'slide_1',
    name: 'Slide 1',
    index: 1,
    slideSizeId: 'size_1',
    shellId: 'shell_1',
    background: { mode: 'token', surfaceToken: 'surface.canvas' },
    objectIds: ['obj_slide_a', 'obj_slide_b'],
    localOverrides: {},
    variantGroupId: null,
    metadata: { notes: '', tags: [] },
    createdAt: '2026-04-01T00:00:00.000Z',
    updatedAt: '2026-04-01T00:00:00.000Z',
  };

  const shell: ShellEntity = {
    id: 'shell_1',
    name: 'Shell 1',
    slideSizeId: 'size_1',
    objectIds: ['obj_shell_a'],
    regions: [],
    rules: { allowLocalOverrides: true, allowHideShellObjects: false },
    createdAt: '2026-04-01T00:00:00.000Z',
    updatedAt: '2026-04-01T00:00:00.000Z',
  };

  return {
    project: {
      id: 'project_1',
      name: 'Test',
      description: '',
      createdAt: '2026-04-01T00:00:00.000Z',
      updatedAt: '2026-04-01T00:00:00.000Z',
      version: 1,
      appVersion: '0.1.0',
      defaultSlideSizeId: 'size_1',
      activeThemeId: 'theme_1',
      defaultShellId: 'shell_1',
      slideOrder: ['slide_1'],
      shellOrder: ['shell_1'],
      assetOrder: [],
      variantGroupOrder: [],
      metadata: { author: '', notes: '' },
    },
    slideSizes: {
      size_1: { id: 'size_1', name: '16:9', width: 1280, height: 720, aspectRatio: '16:9', source: 'custom' },
    },
    slides: { slide_1: slide },
    shells: { shell_1: shell },
    objects: {} as SlideScopeProjectFile['objects'],
    themes: {
      theme_1: {
        id: 'theme_1',
        name: 'Default',
        tokens: { color: [], typography: [], spacing: [], radius: [], shadow: [], border: [], surface: [] },
        createdAt: '2026-04-01T00:00:00.000Z',
        updatedAt: '2026-04-01T00:00:00.000Z',
      },
    },
    assets: {},
    variantGroups: {},
  };
}

test('selection state factories return expected shapes', () => {
  assert.deepEqual(createEmptySelectionState(), {
    selectedSlideId: null,
    selectedObjectIds: [],
    selectionType: 'none',
  });

  assert.deepEqual(createSlideSelectionState('slide_1'), {
    selectedSlideId: 'slide_1',
    selectedObjectIds: [],
    selectionType: 'slide',
  });

  assert.deepEqual(createObjectSelectionState('slide_1', ['obj_a', 'obj_b']), {
    selectedSlideId: 'slide_1',
    selectedObjectIds: ['obj_a', 'obj_b'],
    selectionType: 'object',
  });

  assert.equal(createObjectSelectionState('slide_1', []).selectionType, 'slide');
});

test('slide object filtering only keeps ids that belong to the selected slide', () => {
  const project = makeProject();
  assert.deepEqual(
    filterSelectedObjectIdsForSlide(project, 'slide_1', ['obj_slide_a', 'obj_shell_a', 'missing']),
    ['obj_slide_a'],
  );
  assert.deepEqual(filterSelectedObjectIdsForSlide(project, 'missing', ['obj_slide_a']), []);
});

test('shell object filtering only keeps ids that belong to the selected shell', () => {
  const project = makeProject();
  assert.deepEqual(filterShellSelectionIds(project, 'shell_1', ['obj_slide_a', 'obj_shell_a']), ['obj_shell_a']);
  assert.deepEqual(filterShellSelectionIds(project, 'missing', ['obj_shell_a']), []);
});
