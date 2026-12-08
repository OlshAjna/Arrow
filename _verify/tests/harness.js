/* 极简 Node 测试框架：describe/it/expect，支持异步用例，输出结构化结果。 */
const suites = [];
let current = null;

function describe(name, fn) {
  current = { name, tests: [] };
  suites.push(current);
  fn();
  current = null;
}

function it(name, fn) {
  if (!current) throw new Error("it() 必须在 describe() 内调用");
  current.tests.push({ name, fn });
}

function show(value) {
  if (typeof value === "string") return `"${value}"`;
  if (value === undefined) return "undefined";
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function expect(actual) {
  return {
    toBe(expected) {
      if (actual !== expected) {
        throw new Error(`期望 ${show(expected)}，实际 ${show(actual)}`);
      }
    },
    toEqual(expected) {
      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        throw new Error(
          `期望深度等于 ${show(expected)}，实际 ${show(actual)}`,
        );
      }
    },
    toBeTruthy() {
      if (!actual) throw new Error(`期望真值，实际 ${show(actual)}`);
    },
    toBeFalsy() {
      if (actual) throw new Error(`期望假值，实际 ${show(actual)}`);
    },
    toBeNull() {
      if (actual !== null) throw new Error(`期望 null，实际 ${show(actual)}`);
    },
    toBeCloseTo(expected, tolerance = 1e-6) {
      if (Math.abs(actual - expected) > tolerance) {
        throw new Error(
          `期望接近 ${expected}（±${tolerance}），实际 ${actual}`,
        );
      }
    },
    toContain(item) {
      const ok = Array.isArray(actual)
        ? actual.includes(item)
        : typeof actual === "string" && actual.includes(item);
      if (!ok) throw new Error(`期望包含 ${show(item)}，实际 ${show(actual)}`);
    },
    toBeGreaterThan(expected) {
      if (!(actual > expected)) {
        throw new Error(`期望 ${show(actual)} 大于 ${show(expected)}`);
      }
    },
    toBeLessThan(expected) {
      if (!(actual < expected)) {
        throw new Error(`期望 ${show(actual)} 小于 ${show(expected)}`);
      }
    },
    toThrow() {
      let threw = false;
      try {
        actual();
      } catch {
        threw = true;
      }
      if (!threw) throw new Error("期望函数抛出异常，但没有");
    },
  };
}

async function run() {
  const results = [];
  let pass = 0;
  let fail = 0;

  for (const suite of suites) {
    const suiteResult = { name: suite.name, tests: [], pass: 0, fail: 0 };
    for (const test of suite.tests) {
      try {
        await test.fn();
        suiteResult.tests.push({ name: test.name, ok: true });
        suiteResult.pass += 1;
        pass += 1;
      } catch (error) {
        suiteResult.tests.push({
          name: test.name,
          ok: false,
          error: error instanceof Error ? error.message : String(error),
        });
        suiteResult.fail += 1;
        fail += 1;
      }
    }
    results.push(suiteResult);
  }
  return { results, pass, fail, total: pass + fail };
}

module.exports = { describe, it, expect, run };
