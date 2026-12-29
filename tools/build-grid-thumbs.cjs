// Phone grid only. Keep the same framing, key and credits as the existing cover.
const fs = require("node:fs");
const path = require("node:path");
const run = require("node:util").promisify(require("node:child_process").execFile);
const root = path.join(__dirname, "..");
const out = path.join(root, "looking/grid");
const check = process.argv.includes("--check");
function catalogue(file) {
  const source = fs.readFileSync(path.join(root, file), "utf8");
  return JSON.parse(source.slice(source.indexOf("=") + 1).trim().replace(/;$/, ""));
}

// Cross-listed butterflies already have a catalogue thumbnail.
const covers = new Map();
for (const d of Object.values(catalogue("looking/catalog.js"))) {
  covers.set(d.sha256.slice(0, 20), d.cover || d.thumb);
}
for (const {photos: [photo]} of catalogue("data/catalog.js").records) {
  if (photo.hasImage && !covers.has(photo.key)) covers.set(photo.key, photo.wallSrc || photo.src);
}

async function build(key, source) {
  if (!/^[a-f0-9]{20}$/.test(key)) throw Error("Unexpected photo key " + key);
  const input = path.join(root, source);
  const output = path.join(out, key + ".webp");
  const {stdout: info} = await run("webpinfo", [input]);
  const w = Number(info.match(/Width:\s*(\d+)/)?.[1]);
  const h = Number(info.match(/Height:\s*(\d+)/)?.[1]);
  if (!w || !h) throw Error("Missing dimensions for " + source);
  // Fit inside a 1.32:1 card without cropping, stretching or enlarging a small source.
  const size = w / h > 1.32 ? ["432", "0"] : ["0", "327"];
  const {stdout} = await run("cwebp", ["-quiet", "-resize", ...size, "-resize_mode", "down_only",
    "-q", "80", input, "-o", "-"], {encoding: "buffer"});
  if (fs.existsSync(output) && fs.readFileSync(output).equals(stdout)) return;
  if (check) throw Error("Run node tools/build-grid-thumbs.cjs to update " + key);
  fs.writeFileSync(output, stdout);
}

async function main() {
  if (!check) fs.mkdirSync(out, {recursive: true});
  const queue = covers.entries();
  async function worker() {
    for (const [key, source] of queue) await build(key, source);
  }
  await Promise.all(Array.from({length: 4}, worker));
  console.log(covers.size, "phone grid thumbnails", check ? "checked" : "built");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
