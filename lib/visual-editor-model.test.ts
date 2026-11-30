import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_VISUAL_EDITS_DOC,
  buildTranslateTransform,
  computeResizedGeometry,
  countPageEdits,
  countTotalEdits,
  createInitialHistory,
  mergeElementPatch,
  normalizeRoutePath,
  pushHistoryState,
  redoHistory,
  removeElementPatch,
  resetPageEdits,
  sanitizeVisualEditsDocument,
  snapOffset,
  undoHistory,
} from './visual-editor-model';

test('normalizeRoutePath strips query params, hashes, and trailing slashes', () => {
  assert.equal(normalizeRoutePath('/'), '/');
  assert.equal(normalizeRoutePath('/stationery/?tc_designer=1#top'), '/stationery');
  assert.equal(normalizeRoutePath('print/'), '/print');
  assert.equal(normalizeRoutePath(''), '/');
});

test('mergeElementPatch saves text and dragged coordinates, and cleans empty patches', () => {
  let doc = mergeElementPatch(EMPTY_VISUAL_EDITS_DOC, '/', 'header>nav>a:nth-of-type(1)', {
    text: 'Stationary Customer',
    originalText: 'Stationery',
    dx: 140,
    dy: -12,
  });

  assert.equal(countPageEdits(doc, '/'), 1);
  assert.equal(doc.pages['/']['header>nav>a:nth-of-type(1)'].text, 'Stationary Customer');
  assert.equal(doc.pages['/']['header>nav>a:nth-of-type(1)'].dx, 140);

  // Reverting text to originalText and offsets to 0 removes the empty patch completely
  doc = mergeElementPatch(doc, '/', 'header>nav>a:nth-of-type(1)', {
    text: 'Stationery',
    dx: 0,
    dy: 0,
  });
  assert.equal(countTotalEdits(doc), 0);
});

test('removeElementPatch and resetPageEdits isolate changes per route', () => {
  let doc = mergeElementPatch(EMPTY_VISUAL_EDITS_DOC, '/', 'h1:nth-of-type(1)', {
    text: 'Custom Heading',
  });
  doc = mergeElementPatch(doc, '/stationery', 'h1:nth-of-type(1)', {
    text: 'Stationary Customer',
  });

  assert.equal(countTotalEdits(doc), 2);
  doc = removeElementPatch(doc, '/', 'h1:nth-of-type(1)');
  assert.equal(countPageEdits(doc, '/'), 0);
  assert.equal(countPageEdits(doc, '/stationery'), 1);

  doc = resetPageEdits(doc, '/stationery');
  assert.equal(countTotalEdits(doc), 0);
});

test('sanitizeVisualEditsDocument rejects unsafe colors, shopkeeper routes, and clamps bounds', () => {
  const dirty = {
    version: 1,
    pages: {
      '/shopkeeper': {
        'button:nth-of-type(1)': { text: 'Injected' },
      },
      '/': {
        'a:nth-of-type(1)': {
          text: 'Stationary Customer',
          dx: 99999,
          fontSize: 400,
          color: 'javascript:alert(1)',
          backgroundColor: '#D9F238',
          borderRadius: 16,
          textAlign: 'center',
        },
      },
    },
  };

  const clean = sanitizeVisualEditsDocument(dirty);
  assert.equal(clean.pages['/shopkeeper'], undefined);
  const patch = clean.pages['/']['a:nth-of-type(1)'];
  assert.equal(patch.text, 'Stationary Customer');
  assert.equal(patch.dx, 2400);
  assert.equal(patch.fontSize, undefined);
  assert.equal(patch.color, undefined);
  assert.equal(patch.backgroundColor, '#D9F238');
  assert.equal(patch.borderRadius, 16);
  assert.equal(patch.textAlign, 'center');
});

test('snapOffset snaps when enabled and preserves precision when disabled', () => {
  assert.equal(snapOffset(19, 8, true), 16);
  assert.equal(snapOffset(21, 8, true), 24);
  assert.equal(snapOffset(19.4, 8, false), 19);
  assert.equal(buildTranslateTransform(120, -8), 'translate3d(120px, -8px, 0)');
  assert.equal(buildTranslateTransform(0, 0), '');
});

test('undo and redo history restores exact snapshots', () => {
  let hist = createInitialHistory(EMPTY_VISUAL_EDITS_DOC);
  const doc1 = mergeElementPatch(hist.present, '/', 'h1', { text: 'First' });
  hist = pushHistoryState(hist, doc1);
  const doc2 = mergeElementPatch(hist.present, '/', 'h1', { text: 'Second' });
  hist = pushHistoryState(hist, doc2);

  assert.equal(hist.present.pages['/']['h1'].text, 'Second');
  hist = undoHistory(hist);
  assert.equal(hist.present.pages['/']['h1'].text, 'First');
  hist = undoHistory(hist);
  assert.equal(countTotalEdits(hist.present), 0);
  hist = redoHistory(hist);
  assert.equal(hist.present.pages['/']['h1'].text, 'First');
  hist = redoHistory(hist);
  assert.equal(hist.present.pages['/']['h1'].text, 'Second');
});

test('computeResizedGeometry handles east/south resize, west/north edge anchoring, clamping, and snap', () => {
  // Dragging right edge wider
  const east = computeResizedGeometry({
    direction: 'e',
    startWidth: 200,
    startHeight: 48,
    startDx: 0,
    startDy: 0,
    deltaX: 65,
    deltaY: 20,
  });
  assert.equal(east.width, 265);
  assert.equal(east.height, undefined);
  assert.equal(east.dx, 0);
  assert.equal(east.dy, 0);

  // Dragging left edge leftwards grows width and shifts dx left to anchor the right edge
  const west = computeResizedGeometry({
    direction: 'w',
    startWidth: 200,
    startHeight: 48,
    startDx: 10,
    startDy: 0,
    deltaX: -40,
    deltaY: 0,
  });
  assert.equal(west.width, 240);
  assert.equal(west.dx, -30);

  // Dragging top-left corner clamps to minimum dimensions and anchors bottom-right edge
  const nwClamped = computeResizedGeometry({
    direction: 'nw',
    startWidth: 100,
    startHeight: 40,
    startDx: 0,
    startDy: 0,
    deltaX: 500,
    deltaY: 500,
  });
  assert.equal(nwClamped.width, 24);
  assert.equal(nwClamped.height, 20);
  assert.equal(nwClamped.dx, 76);
  assert.equal(nwClamped.dy, 20);

  // Dragging bottom-right corner with 8px snap enabled
  const seSnap = computeResizedGeometry({
    direction: 'se',
    startWidth: 160,
    startHeight: 44,
    startDx: 0,
    startDy: 0,
    deltaX: 19,
    deltaY: 11,
    snapGrid: 8,
    snapEnabled: true,
  });
  assert.equal(seSnap.width, 176);
  assert.equal(seSnap.height, 56);
});

test('mergeElementPatch and sanitizer persist and clean width/height values', () => {
  let doc = mergeElementPatch(EMPTY_VISUAL_EDITS_DOC, '/', 'a:nth-of-type(1)', {
    width: 310,
    height: 62,
  });
  assert.equal(doc.pages['/']['a:nth-of-type(1)'].width, 310);
  assert.equal(doc.pages['/']['a:nth-of-type(1)'].height, 62);

  // Resetting width and height clears the patch cleanly
  doc = mergeElementPatch(doc, '/', 'a:nth-of-type(1)', {
    width: undefined,
    height: undefined,
  });
  assert.equal(countTotalEdits(doc), 0);

  // Sanitizer clamps extreme dimensions
  const clean = sanitizeVisualEditsDocument({
    version: 1,
    pages: {
      '/': {
        'div:nth-of-type(1)': { width: 5, height: 99999 },
      },
    },
  });
  assert.equal(clean.pages['/']['div:nth-of-type(1)'].width, 24);
  assert.equal(clean.pages['/']['div:nth-of-type(1)'].height, 2400);
});

