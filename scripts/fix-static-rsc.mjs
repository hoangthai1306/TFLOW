// Next.js 16 static export writes nested RSC segment files
// (e.g. out/settings/__next.!KGFwcCk/settings/__PAGE__.txt) while the client
// router requests dot-joined filenames (out/settings/__next.!KGFwcCk.settings.__PAGE__.txt).
// Copy nested __next.*/*.txt files to their dot-joined siblings so Tauri's static
// asset server resolves client-side <Link> transitions without falling back to index.html.
import { copyFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

const outDir = join(process.cwd(), "out");

function walk(dir, callback) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath, callback);
    } else if (entry.isFile() && entry.name.endsWith(".txt")) {
      callback(fullPath);
    }
  }
}

let copied = 0;
walk(outDir, (filePath) => {
  const relParts = relative(outDir, filePath).split(sep);
  const nextIdx = relParts.findIndex(
    (part, i) => i < relParts.length - 1 && part.startsWith("__next."),
  );
  if (nextIdx === -1) return;

  const baseDir = join(outDir, ...relParts.slice(0, nextIdx));
  const flatName = relParts.slice(nextIdx).join(".");
  copyFileSync(filePath, join(baseDir, flatName));
  copied += 1;
});

console.log(`[fix-static-rsc] aliased ${copied} nested RSC segment file(s).`);
