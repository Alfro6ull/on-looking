// Run with Node.js after rebuilding journal/swatches.js. No dependencies.
const assert = require("node:assert/strict");
global.window = {};
require("../data/catalog.js");
require("../journal/swatches.js");
require("../palette-colors.js");

const photos = window.MUSEUM_DATA.records.flatMap(r => r.photos).filter(p => p.hasImage);
const samples = window.FIELD_SWATCHES;
const modes = ["native", "muted", "vintage"];
assert.equal(Object.keys(samples).length, photos.length);
for (const photo of photos) {
  const {points, weights, crop} = samples[photo.key];
  assert.equal(Boolean(crop), Boolean(photo.wallCropped));
  const [l, t, r, b] = crop || [0, 0, 1, 1];
  assert.equal(points.length, 5);
  assert.equal(new Set(points.map(p => p[0])).size, 5);
  for (const [hex, x, y] of points) {
    assert.match(hex, /^#[0-9A-F]{6}$/);
    assert.ok(Number.isInteger(x) && x >= l * photo.displayWidth && x < r * photo.displayWidth);
    assert.ok(Number.isInteger(y) && y >= t * photo.displayHeight && y < b * photo.displayHeight);
  }
  assert.equal(weights.length, 3);
  assert.ok(weights.every(n => Number.isInteger(n) && n > 0));
  assert.equal(weights.reduce((a, b) => a + b, 0), 100);
  const variants = new Set();
  for (const mode of modes) {
    const colors = window.MuseumColors.scheme(photo.key, mode);
    assert.deepEqual(colors.map(c => c.weight), weights);
    assert.equal(new Set(colors.map(c => c.hex)).size, 3);
    colors.forEach(({hex, x, y}, i) => {
      assert.match(hex, /^#[0-9A-F]{6}$/);
      assert.deepEqual([x, y], points[i].slice(1));
      if (mode === "native") assert.equal(hex, points[i][0]);
    });
    variants.add(colors.map(c => c.hex).join(" "));
  }
  assert.equal(variants.size, modes.length, photo.key);
}
console.log("Verified", photos.length, "photos,", photos.length * modes.length, "palettes");
