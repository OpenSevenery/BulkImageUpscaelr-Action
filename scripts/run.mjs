import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const IGNORED_DIRECTORIES = new Set(["node_modules", ".git", ".next"]);
const VALID_CLI_VERSION_RE = /^[a-zA-Z0-9._-]+$/;

export function parseInputPaths(rawPath) {
  return String(rawPath ?? "")
    .split(/[\r\n,]+/)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

export function collectImageFiles(inputPaths, options = {}) {
  const cwd = options.cwd ?? process.cwd();
  const excludeDir = options.excludeDir
    ? path.resolve(cwd, options.excludeDir)
    : null;
  const collected = [];
  const seen = new Set();

  function walk(targetPath) {
    const resolved = path.resolve(cwd, targetPath);
    if (excludeDir && resolved === excludeDir) {
      return;
    }

    let stats;
    try {
      stats = fs.statSync(resolved);
    } catch {
      throw new Error(`Input path does not exist: ${targetPath}`);
    }

    if (stats.isFile()) {
      const ext = path.extname(resolved).toLowerCase();
      if (IMAGE_EXTENSIONS.has(ext) && !seen.has(resolved)) {
        seen.add(resolved);
        collected.push(resolved);
      }
      return;
    }

    if (stats.isDirectory()) {
      const entries = fs
        .readdirSync(resolved, { withFileTypes: true })
        .sort((a, b) => a.name.localeCompare(b.name));

      for (const entry of entries) {
        if (entry.isDirectory() && IGNORED_DIRECTORIES.has(entry.name)) {
          continue;
        }
        walk(path.join(resolved, entry.name));
      }
    }
  }

  for (const item of inputPaths) {
    walk(item);
  }

  return collected;
}

export function ensureCliScript(cliVersion, env = process.env) {
  if (env.BIU_BIN_PATH && fs.existsSync(env.BIU_BIN_PATH)) {
    return path.resolve(env.BIU_BIN_PATH);
  }

  if (!VALID_CLI_VERSION_RE.test(cliVersion)) {
    throw new Error(`Invalid cli-version "${cliVersion}".`);
  }

  const tempRoot = env.RUNNER_TEMP || os.tmpdir();
  const cacheDir = path.join(tempRoot, `biu-cli-${cliVersion}`);
  const binScript = path.join(
    cacheDir,
    "node_modules",
    "bulk-image-upscaler",
    "bin",
    "biu.mjs",
  );

  if (fs.existsSync(binScript)) {
    return binScript;
  }

  fs.mkdirSync(cacheDir, { recursive: true });
  const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
  const install = spawnSync(
    npmCmd,
    [
      "install",
      "--no-save",
      "--no-audit",
      "--no-fund",
      "--prefix",
      cacheDir,
      `bulk-image-upscaler@${cliVersion}`,
    ],
    {
      encoding: "utf8",
      shell: process.platform === "win32",
    },
  );

  if (install.status !== 0 || !fs.existsSync(binScript)) {
    const details = (install.stderr || install.stdout || "").trim();
    throw new Error(
      `Failed to install bulk-image-upscaler@${cliVersion}: ${details || "unknown error"}`,
    );
  }

  return binScript;
}

export function writeGithubOutputs(outputs, env = process.env) {
  const outputPath = env.GITHUB_OUTPUT;
  if (!outputPath) {
    return;
  }
  const lines = Object.entries(outputs).map(([key, value]) => `${key}=${value}`);
  fs.appendFileSync(outputPath, `${lines.join("\n")}\n`, "utf8");
}

export function appendStepSummary(markdown, env = process.env) {
  const summaryPath = env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) {
    return;
  }
  fs.appendFileSync(summaryPath, `${markdown}\n`, "utf8");
}

function escapeMarkdownCell(value) {
  return String(value ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

export function formatPlanSummary(plan, belowTargetCount) {
  const rows = plan.items.map((item) => {
    const longEdge = Math.max(item.inputWidth, item.inputHeight);
    const isBelow = longEdge < plan.targetLongEdge;
    const status = isBelow ? "Below target" : "OK";
    const scale =
      item.recommendedScale === null ? "auto" : `${item.recommendedScale}x`;
    const estOut = item.estimatedOutputWidth
      ? `${item.estimatedOutputWidth}x${item.estimatedOutputHeight} (${item.estimatedOutputMegapixels} MP)`
      : "auto";
    return `| ${escapeMarkdownCell(item.fileName)} | ${item.inputWidth}x${item.inputHeight} | ${status} | ${scale} | ${estOut} |`;
  });

  const linkLabel =
    plan.target === "4k" ? "4K image upscaler" : "online resolution scaler";

  return [
    `### Bulk Image Upscaler — Resolution Plan (${plan.targetLabel})`,
    "",
    `- **Mode**: \`${plan.mode}\` (${plan.modeName}, ${plan.creditHint})`,
    `- **Images checked**: ${plan.items.length}`,
    `- **Below target**: ${belowTargetCount}`,
    "",
    "| File | Input | Status | Suggested Scale | Estimated Output |",
    "| --- | --- | --- | --- | --- |",
    ...rows,
    "",
    `Need an interactive browser check? Try the [${linkLabel}](${plan.calculatorUrl}).`,
  ].join("\n");
}

export function formatUpscaleSummary(result) {
  const rows = result.results.map((item) => {
    const status = item.status === "done" ? "Done" : "Error";
    const detail =
      item.status === "done"
        ? `\`${item.outputPath ?? item.fileName ?? ""}\``
        : item.error ?? "Failed";
    const credits = item.credits !== null && item.credits !== undefined ? String(item.credits) : "-";
    return `| ${item.index + 1} | ${escapeMarkdownCell(item.fileName ?? "-")} | ${status} | ${credits} | ${escapeMarkdownCell(detail)} |`;
  });

  return [
    `### Bulk Image Upscaler — Batch Upscale Summary`,
    "",
    `- **Job ID**: \`${result.jobId ?? "n/a"}\``,
    `- **Mode**: \`${result.mode}\` (${result.modeName}) | **Scale**: ${result.scale === null ? "auto" : `${result.scale}x`}`,
    `- **Succeeded**: ${result.succeededCount} | **Failed**: ${result.failedCount} | **Credits charged**: ${result.creditsCharged}`,
    "",
    "| # | File | Status | Credits | Output / Error |",
    "| --- | --- | --- | --- | --- |",
    ...rows,
    "",
    "Powered by [Bulk Image Upscaler](https://www.bulkimageupscaler.com/).",
  ].join("\n");
}

export function runAction(env = process.env, cwd = process.cwd()) {
  const command = (env.INPUT_COMMAND || "plan").trim().toLowerCase();
  const rawPath = env.INPUT_PATH || "public";
  const target = (env.INPUT_TARGET || "4k").trim();
  const mode = (env.INPUT_MODE || "standard").trim();
  const scaleRaw = (env.INPUT_SCALE || "").trim();
  const outputDir = (env.INPUT_OUTPUT_DIR || "./upscaled").trim();
  const failOnLowRes =
    (env.INPUT_FAIL_ON_LOW_RES || "false").trim().toLowerCase() === "true";
  const apiKey = (env.INPUT_API_KEY || "").trim();
  const cliVersion = (env.INPUT_CLI_VERSION || "0.1.0").trim();

  if (apiKey.length > 0) {
    console.log(`::add-mask::${apiKey}`);
  }

  if (command !== "plan" && command !== "upscale") {
    throw new Error(
      `Unsupported command "${command}". Expected "plan" or "upscale".`,
    );
  }

  if (command === "upscale" && apiKey.length === 0) {
    throw new Error(
      'Missing api-key input. Pass secrets.BULK_UPSCALER_API_KEY when command is "upscale".',
    );
  }

  if (scaleRaw.length > 0 && !/^\d+$/.test(scaleRaw)) {
    throw new Error(`Invalid scale "${scaleRaw}". Expected a positive integer.`);
  }

  const inputPaths = parseInputPaths(rawPath);
  if (inputPaths.length === 0) {
    throw new Error("Input 'path' must specify at least one file or directory.");
  }

  const files = collectImageFiles(inputPaths, {
    cwd,
    excludeDir: command === "upscale" ? outputDir : null,
  });

  if (files.length === 0) {
    writeGithubOutputs(
      {
        "checked-count": 0,
        "below-target-count": 0,
        "upscaled-count": 0,
        "credits-used": 0,
      },
      env,
    );
    appendStepSummary(
      `### Bulk Image Upscaler\n\nNo JPG, PNG, or WebP images found under \`${inputPaths.join(", ")}\`.`,
      env,
    );
    console.log("No matching images found.");
    return {
      exitCode: 0,
      checkedCount: 0,
      belowTargetCount: 0,
      upscaledCount: 0,
      creditsUsed: 0,
    };
  }

  const biuScript = ensureCliScript(cliVersion, env);
  const cliArgs = [biuScript, command, ...files, "--mode", mode, "--json"];

  if (command === "plan") {
    cliArgs.push("--target", target);
  } else {
    cliArgs.push("--out", path.resolve(cwd, outputDir));
    if (scaleRaw.length > 0) {
      cliArgs.push("--scale", scaleRaw);
    }
  }

  const childEnv = { ...env };
  if (apiKey.length > 0) {
    childEnv.BULK_UPSCALER_API_KEY = apiKey;
  }
  delete childEnv.INPUT_API_KEY;

  const execResult = spawnSync(process.execPath, cliArgs, {
    cwd,
    env: childEnv,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });

  const stdout = (execResult.stdout || "").trim();
  const stderr = (execResult.stderr || "").trim();

  if (command === "plan") {
    if (execResult.status !== 0) {
      throw new Error(stderr || stdout || `biu plan failed with code ${execResult.status}`);
    }

    const plan = JSON.parse(stdout);
    const checkedCount = plan.items.length;
    const belowTargetItems = plan.items.filter(
      (item) => Math.max(item.inputWidth, item.inputHeight) < plan.targetLongEdge,
    );
    const belowTargetCount = belowTargetItems.length;

    writeGithubOutputs(
      {
        "checked-count": checkedCount,
        "below-target-count": belowTargetCount,
        "upscaled-count": 0,
        "credits-used": 0,
      },
      env,
    );
    appendStepSummary(formatPlanSummary(plan, belowTargetCount), env);

    console.log(
      `Checked ${checkedCount} image(s) against ${plan.targetLabel}: ${belowTargetCount} below target.`,
    );

    if (failOnLowRes && belowTargetCount > 0) {
      const names = belowTargetItems.map((i) => i.fileName).join(", ");
      console.log(
        `::error::${belowTargetCount} image(s) are below ${plan.targetLabel}: ${names}`,
      );
      return {
        exitCode: 1,
        checkedCount,
        belowTargetCount,
        upscaledCount: 0,
        creditsUsed: 0,
      };
    }

    return {
      exitCode: 0,
      checkedCount,
      belowTargetCount,
      upscaledCount: 0,
      creditsUsed: 0,
    };
  }

  // command === "upscale"
  if (!stdout) {
    throw new Error(
      stderr || `biu upscale failed with exit code ${execResult.status}`,
    );
  }

  const result = JSON.parse(stdout);
  const checkedCount = files.length;
  const upscaledCount = result.succeededCount ?? 0;
  const creditsUsed = result.creditsCharged ?? 0;

  writeGithubOutputs(
    {
      "checked-count": checkedCount,
      "below-target-count": 0,
      "upscaled-count": upscaledCount,
      "credits-used": creditsUsed,
    },
    env,
  );
  appendStepSummary(formatUpscaleSummary(result), env);

  console.log(
    `Upscaled ${upscaledCount}/${checkedCount} image(s). Credits charged: ${creditsUsed}.`,
  );

  if (execResult.status !== 0 || (result.failedCount ?? 0) > 0) {
    console.log(
      `::error::${result.failedCount ?? 1} image(s) failed to upscale. Check the job summary for details.`,
    );
    return {
      exitCode: 1,
      checkedCount,
      belowTargetCount: 0,
      upscaledCount,
      creditsUsed,
    };
  }

  return {
    exitCode: 0,
    checkedCount,
    belowTargetCount: 0,
    upscaledCount,
    creditsUsed,
  };
}

const isDirectExecution =
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectExecution) {
  try {
    const outcome = runAction(process.env, process.cwd());
    process.exitCode = outcome.exitCode;
  } catch (error) {
    console.log(
      `::error::${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  }
}
