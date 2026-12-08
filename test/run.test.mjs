import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  collectImageFiles,
  parseInputPaths,
  runAction,
} from "../scripts/run.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_CLI_BIN = path.resolve(
  __dirname,
  "../../../cli/npm/bin/biu.mjs",
);
const OPTIONAL_BIN_ENV = fs.existsSync(LOCAL_CLI_BIN)
  ? { BIU_BIN_PATH: LOCAL_CLI_BIN }
  : {};

function makeMinimalPng(width, height) {
  const bytes = new Uint8Array(24);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  bytes.set([0, 0, 0, 13, 73, 72, 68, 82], 8);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return bytes;
}

test("parseInputPaths splits comma and newline delimited paths cleanly", () => {
  assert.deepEqual(parseInputPaths("public/a.png, public/b.jpg\nassets/hero"), [
    "public/a.png",
    "public/b.jpg",
    "assets/hero",
  ]);
});

test("collectImageFiles scans recursively and ignores node_modules, .git, .next, and output-dir", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "biu-action-scan-"));
  try {
    fs.mkdirSync(path.join(tmpDir, "public", "nested"), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, "public", "node_modules"), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, "public", ".git"), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, "public", ".next"), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, "upscaled"), { recursive: true });

    fs.writeFileSync(
      path.join(tmpDir, "public", "banner.png"),
      makeMinimalPng(1200, 800),
    );
    fs.writeFileSync(
      path.join(tmpDir, "public", "nested", "thumb.webp"),
      new Uint8Array([1, 2, 3]),
    );
    fs.writeFileSync(path.join(tmpDir, "public", "readme.txt"), "ignore");
    fs.writeFileSync(
      path.join(tmpDir, "public", "node_modules", "skip.png"),
      makeMinimalPng(100, 100),
    );
    fs.writeFileSync(
      path.join(tmpDir, "public", ".git", "skip.png"),
      makeMinimalPng(100, 100),
    );
    fs.writeFileSync(
      path.join(tmpDir, "public", ".next", "skip.png"),
      makeMinimalPng(100, 100),
    );
    fs.writeFileSync(
      path.join(tmpDir, "upscaled", "already-done.png"),
      makeMinimalPng(4000, 3000),
    );

    const files = collectImageFiles(["public", "upscaled"], {
      cwd: tmpDir,
      excludeDir: "upscaled",
    });

    assert.equal(files.length, 2);
    assert.deepEqual(
      files.map((f) => path.basename(f)),
      ["banner.png", "thumb.webp"],
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("runAction validates command and missing api-key for upscale mode", () => {
  assert.throws(
    () => runAction({ INPUT_COMMAND: "invalid", INPUT_PATH: "." }),
    /Unsupported command/,
  );
  assert.throws(
    () => runAction({ INPUT_COMMAND: "upscale", INPUT_PATH: ".", INPUT_API_KEY: "" }),
    /Missing api-key/,
  );
});

test("runAction plan mode inspects 1x1 PNG, writes GITHUB_OUTPUT and GITHUB_STEP_SUMMARY, and honors fail-on-low-res", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "biu-action-plan-"));
  const assetsDir = path.join(tmpDir, "assets");
  const outputFile = path.join(tmpDir, "github_output.txt");
  const summaryFile = path.join(tmpDir, "github_summary.md");

  try {
    fs.mkdirSync(assetsDir, { recursive: true });
    fs.writeFileSync(path.join(assetsDir, "tiny.png"), makeMinimalPng(1, 1));
    fs.writeFileSync(path.join(assetsDir, "uhd.png"), makeMinimalPng(3840, 2160));
    fs.writeFileSync(outputFile, "", "utf8");
    fs.writeFileSync(summaryFile, "", "utf8");

    const passResult = runAction(
      {
        INPUT_COMMAND: "plan",
        INPUT_PATH: "assets",
        INPUT_TARGET: "4k",
        INPUT_MODE: "standard",
        INPUT_FAIL_ON_LOW_RES: "false",
        GITHUB_OUTPUT: outputFile,
        GITHUB_STEP_SUMMARY: summaryFile,
        ...OPTIONAL_BIN_ENV,
      },
      tmpDir,
    );

    assert.equal(passResult.exitCode, 0);
    assert.equal(passResult.checkedCount, 2);
    assert.equal(passResult.belowTargetCount, 1);

    const outputText = fs.readFileSync(outputFile, "utf8");
    assert.match(outputText, /checked-count=2/);
    assert.match(outputText, /below-target-count=1/);
    assert.match(outputText, /upscaled-count=0/);
    assert.match(outputText, /credits-used=0/);

    const summaryText = fs.readFileSync(summaryFile, "utf8");
    assert.match(summaryText, /tiny\.png/);
    assert.match(summaryText, /uhd\.png/);
    assert.match(summaryText, /Below target/);
    assert.match(summaryText, /https:\/\/www\.bulkimageupscaler\.com\/4k-image-upscaler/);

    const failResult = runAction(
      {
        INPUT_COMMAND: "plan",
        INPUT_PATH: "assets",
        INPUT_TARGET: "4k",
        INPUT_MODE: "standard",
        INPUT_FAIL_ON_LOW_RES: "true",
        ...OPTIONAL_BIN_ENV,
      },
      tmpDir,
    );

    assert.equal(failResult.exitCode, 1);
    assert.equal(failResult.belowTargetCount, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
