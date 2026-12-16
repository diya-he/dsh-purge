// TokenWorks (the school desktop) ships a repackaged Windows runtime and a
// different auth-token module. These fixtures are the installed 0.3.0-rc.2
// files that the runtime guard / patch #91 disposition must recognize.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { inspectRuntime } from "../lib/windows-runtime-check.mjs";
import { windowsRuntimeVariants } from "../lib/windows-runtime-releases.mjs";
import { signedSidecars } from "../lib/signed-sidecars.mjs";
import { patchStatusDetail, ALL_PATCHES } from "../lib/core.js";

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "tokenworks-0.3.0-rc.2");
const manifest = fs.readFileSync(path.join(FIXTURES, "runtime.json"));
const sha256 = value => createHash("sha256").update(value).digest("hex");
const VERSION = "0.3.0-rc.2";

function runtimeFixture(t, manifestBytes = manifest) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "purge-tokenworks-runtime-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const resources = path.join(root, "resources");
  const runtime = path.join(resources, "runtime");
  const primary = path.join(runtime, "primary-runtime");
  fs.mkdirSync(primary, { recursive: true });
  for (const rel of [
    "dependencies/pnpm/bin/pnpm.mjs", "dependencies/pnpm/dist/pnpm.mjs",
    "dependencies/node/bin/node.exe", "dependencies/python/python.exe",
    "dependencies/python/python312.dll",
  ]) {
    const file = path.join(primary, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, "fixture");
  }
  fs.writeFileSync(path.join(primary, "runtime.json"), manifestBytes);
  for (const rel of ["cli/bin/dsh.cmd", "bin/node.cmd"]) {
    const file = path.join(runtime, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, "fixture");
  }
  return { root, resources };
}

test("TokenWorks 0.3.0-rc.2 runtime manifest is an accepted reviewed variant", t => {
  const spec = windowsRuntimeVariants.get(VERSION)?.find(v => v.id === "tokenworks");
  assert.ok(spec, "TokenWorks variant must be registered");
  assert.equal(spec.metadata, sha256(manifest));
  assert.match(spec.tree, /^[a-f0-9]{64}$/);
  const f = runtimeFixture(t);
  assert.equal(inspectRuntime(f.resources, VERSION, null, "x64"), null);
});

test("a changed or foreign runtime manifest is still rejected", t => {
  const changed = Buffer.from(manifest.toString("utf8").replace('"node": "24.24.0"', '"node": "24.24.1"'));
  assert.notEqual(sha256(changed), sha256(manifest));
  const f = runtimeFixture(t, changed);
  const issue = inspectRuntime(f.resources, VERSION, null, "x64");
  assert.equal(issue.code, "wrong_runtime");
  assert.match(issue.error, /运行时清单与 Windows x64 桌面 0\.3\.0-rc\.2 不匹配/);
});

test("TokenWorks native cookie cleanup makes port-isolating patch 91 not applicable", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "purge-tokenworks-auth-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const aiBase = path.join(root, "resources", "app", "dsh", "node_modules", "@deepseek-ai");
  const put = (pkg, file) => {
    const dest = path.join(aiBase, pkg, "lib", "index.js");
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(FIXTURES, file), dest);
  };
  put("dsh-client-connection", "client-connection-index.js");
  put("dsh-host-authentication-token", "host-authentication-token-index.js");
  const out = await patchStatusDetail(aiBase, ALL_PATCHES.filter(p => p.id === 91), { dshHome: root, surface: "desktop" });
  assert.equal(out.status[91], "na");
  assert.match(JSON.stringify(out.files[91]), /原生清理过量登录 Cookie/);
});

test("TokenWorks ASAR header binds the three TokenWorks-signed native sidecars", () => {
  const table = signedSidecars.get("819b9d4918e7490a2a3198c97c7b8578f988de67507f330551092a7e9aa570db");
  assert.ok(table, "TokenWorks ASAR header digest must be registered");
  assert.deepEqual(Object.fromEntries(table), {
    "lib/native/win32-x64/frame-forwarding.node": "5e5ec256b184a55769367f26282f94695da1d43caa194bf36c1d04f19366e0d3",
    "lib/native/win32-x64/shared-texture-hop.node": "98c0055d3d81dc145045284e2c38c695ff4b99e967f152d1613a60251a4398f7",
    "lib/native/win32-x64/shared-texture-ingress.node": "871187a8fa9eb18de8779e857fbe74164bab857e80388cd4ad3a23cf97031a92",
  });
});
