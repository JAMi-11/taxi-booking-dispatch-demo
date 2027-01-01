// On Windows, `next build` with output "export" writes prefetch data as __next.a/b/__PAGE__.txt,
// but the browser asks for __next.a.b.__PAGE__.txt. Copy each file to the name that is requested.
// shortcut: remove once Next.js writes the dotted names on Windows.
import { copyFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

for (const d of readdirSync("out", { recursive: true, withFileTypes: true })) {
  if (!d.isDirectory() || !d.name.startsWith("__next.")) continue;
  const dir = join(d.parentPath, d.name);
  for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!f.isFile()) continue;
    const from = join(f.parentPath, f.name);
    copyFileSync(from, `${dir}.${relative(dir, from).split(sep).join(".")}`);
  }
}
