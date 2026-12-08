/* 测试总入口：先编译 core/storage，再运行全部 *.test.js，输出报告与退出码。 */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const PROJECT_ROOT = path.join(__dirname, "..", "..");
const TSC_CANDIDATES = [
  process.env.COCOS_TSC,
  path.join(PROJECT_ROOT, "node_modules", "typescript", "lib", "tsc.js"),
  path.join(
    "C:",
    "ProgramData",
    "cocos",
    "editors",
    "Creator",
    "3.8.6",
    "resources",
    "resources",
    "3d",
    "engine",
    "node_modules",
    "typescript",
    "lib",
    "tsc.js",
  ),
].filter(Boolean);
const TSC = TSC_CANDIDATES.find((candidate) => fs.existsSync(candidate));
if (!TSC) {
  throw new Error(
    "TypeScript compiler not found. Run `pnpm install` or set COCOS_TSC to tsc.js.",
  );
}

function compile(entry, outDir) {
  execFileSync(
    process.execPath,
    [
      TSC,
      entry,
      "--outDir",
      outDir,
      "--module",
      "commonjs",
      "--target",
      "ES2020",
      "--skipLibCheck",
      "--moduleResolution",
      "node",
    ],
    { cwd: PROJECT_ROOT, stdio: "inherit" },
  );
}

console.log("== 编译 core / storage ==");
compile("assets/scripts/core/index.ts", "_verify/core");
compile("assets/scripts/storage/StorageManager.ts", "_verify/storage");

const specs = fs
  .readdirSync(__dirname)
  .filter((file) => file.endsWith(".test.js"))
  .sort();

for (const spec of specs) {
  require(path.join(__dirname, spec));
}

const harness = require("./harness");

(async () => {
  const summary = await harness.run();

  console.log("\n== 测试结果 ==");
  for (const suite of summary.results) {
    console.log(`\n[${suite.name}] ${suite.pass} 通过 / ${suite.fail} 失败`);
    for (const test of suite.tests) {
      console.log(`  ${test.ok ? "PASS" : "FAIL"}  ${test.name}`);
      if (!test.ok) console.log(`        ↳ ${test.error}`);
    }
  }
  console.log(
    `\n合计：${summary.total} 条用例，${summary.pass} 通过，${summary.fail} 失败`,
  );

  const generatedAt = new Date().toISOString();
  const reportJson = { generatedAt, ...summary };
  fs.writeFileSync(
    path.join(__dirname, "report.json"),
    JSON.stringify(reportJson, null, 2),
  );

  const lines = [];
  lines.push("# 益智箭 · 自动化测试执行报告");
  lines.push("");
  lines.push(`- 生成时间：${generatedAt}`);
  lines.push(`- 运行环境：Node ${process.version}`);
  lines.push(
    `- 总计：**${summary.total}** 条用例，通过 **${summary.pass}**，失败 **${summary.fail}**`,
  );
  lines.push("");
  lines.push("| 测试套件 | 通过 | 失败 |");
  lines.push("| --- | --- | --- |");
  for (const suite of summary.results) {
    lines.push(`| ${suite.name} | ${suite.pass} | ${suite.fail} |`);
  }
  lines.push("");
  for (const suite of summary.results) {
    lines.push(`## ${suite.name}`);
    lines.push("");
    for (const test of suite.tests) {
      lines.push(`- ${test.ok ? "PASS" : "FAIL"} ${test.name}`);
      if (!test.ok) lines.push(`  - 原因：${test.error}`);
    }
    lines.push("");
  }
  fs.writeFileSync(path.join(__dirname, "report.md"), lines.join("\n"));

  process.exit(summary.fail === 0 ? 0 : 1);
})();
