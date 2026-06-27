"use strict";

// ── State ────────────────────────────────────────────────────────────────────
const STATE = {
  targetName:       "UserService",
  moduleName:       "MyApp",
  testStyle:        "class",        // class | struct (structs can't use @MainActor easily)
  includeSetup:     true,
  includeMocks:     true,
  includeAsync:     true,
  includeThrows:    true,
  includePerf:      false,
  includeMainActor: false,
  methods: [
    { id: 1, name: "fetchUser",   kind: "async", throws: true,  description: "fetches a user by ID" },
    { id: 2, name: "saveUser",    kind: "async", throws: true,  description: "saves user to the repository" },
    { id: 3, name: "deleteUser",  kind: "sync",  throws: false, description: "removes user from local cache" },
  ],
};

let _uid = 4;
function uid() { return _uid++; }
function el(id)   { return document.getElementById(id); }
function bool(id) { const e = el(id); return e ? e.checked : false; }
function val(id)  { const e = el(id); return e ? e.value.trim() : ""; }

// ── Methods editor ────────────────────────────────────────────────────────────
function addMethod() {
  STATE.methods.push({ id: uid(), name: "myMethod", kind: "sync", throws: false, description: "" });
  renderMethods();
  generate();
}
function removeMethod(id) {
  STATE.methods = STATE.methods.filter(m => m.id !== id);
  renderMethods();
  generate();
}
function updateMethod(id, key, val) {
  const m = STATE.methods.find(x => x.id === id);
  if (m) { m[key] = val; generate(); }
}

function renderMethods() {
  const wrap = el("methodsList");
  if (!wrap) return;
  wrap.innerHTML = STATE.methods.map(m => `
    <div class="method-row">
      <input type="text" class="method-name" value="${esc(m.name)}"
        placeholder="methodName" oninput="updateMethod(${m.id},'name',this.value)" />
      <select onchange="updateMethod(${m.id},'kind',this.value)">
        <option value="sync"  ${m.kind==="sync"  ? "selected":""}>Sync</option>
        <option value="async" ${m.kind==="async" ? "selected":""}>Async</option>
      </select>
      <label class="throws-chk">
        <input type="checkbox" ${m.throws ? "checked" : ""} onchange="updateMethod(${m.id},'throws',this.checked)" />
        throws
      </label>
      <input type="text" class="method-desc" value="${esc(m.description)}"
        placeholder="description (optional)" oninput="updateMethod(${m.id},'description',this.value)" />
      <button class="rm-btn" onclick="removeMethod(${m.id})">✕</button>
    </div>`).join("");
}

function esc(s) { return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }

// ── Collect ──────────────────────────────────────────────────────────────────
function collect() {
  STATE.targetName       = val("inp_target") || "MyService";
  STATE.moduleName       = val("inp_module") || "MyApp";
  STATE.testStyle        = val("inp_style");
  STATE.includeSetup     = bool("chk_setup");
  STATE.includeMocks     = bool("chk_mocks");
  STATE.includeAsync     = bool("chk_async");
  STATE.includeThrows    = bool("chk_throws");
  STATE.includePerf      = bool("chk_perf");
  STATE.includeMainActor = bool("chk_mainactor");
}

// ── Code generation ──────────────────────────────────────────────────────────
let outputTab = "tests";
function switchOutputTab(tab) {
  outputTab = tab;
  ["tests","mocks"].forEach(t => el("otab_"+t).classList.toggle("active", t===tab));
  generate();
}

function generate() {
  collect();
  if (outputTab === "tests") el("output").textContent = generateTests();
  else                       el("output").textContent = generateMocks();
}

function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

function generateTests() {
  const n = STATE.targetName;
  const lines = [];

  lines.push(`import XCTest`);
  if (STATE.includeAsync) lines.push(`import Foundation`);
  lines.push(`@testable import ${STATE.moduleName}`);
  lines.push(``);

  // MARK: - Mock dependency
  if (STATE.includeMocks) {
    lines.push(`// MARK: - Mock`);
    lines.push(``);
    lines.push(`// See the "Mocks" tab for the full Mock${n}Repository implementation.`);
    lines.push(``);
  }

  // MARK: - Tests
  lines.push(`// MARK: - Tests`);
  lines.push(``);

  const mainActorAttr = STATE.includeMainActor ? "@MainActor\n" : "";
  const classOrFinal  = STATE.testStyle === "class" ? "final class" : "struct";
  lines.push(`${mainActorAttr}${classOrFinal} ${n}Tests: XCTestCase {`);
  lines.push(``);

  // Properties
  if (STATE.includeSetup) {
    if (STATE.includeMocks) {
      lines.push(`    private var sut: ${n}!`);
      lines.push(`    private var mockRepository: Mock${n}Repository!`);
    } else {
      lines.push(`    private var sut: ${n}!`);
    }
    lines.push(``);
    // setUp
    lines.push(`    override func setUp() {`);
    lines.push(`        super.setUp()`);
    if (STATE.includeMocks) {
      lines.push(`        mockRepository = Mock${n}Repository()`);
      lines.push(`        sut = ${n}(repository: mockRepository)`);
    } else {
      lines.push(`        sut = ${n}()`);
    }
    lines.push(`    }`);
    lines.push(``);
    // tearDown
    lines.push(`    override func tearDown() {`);
    lines.push(`        sut = nil`);
    if (STATE.includeMocks) lines.push(`        mockRepository = nil`);
    lines.push(`        super.tearDown()`);
    lines.push(`    }`);
    lines.push(``);
  }

  // Test methods
  STATE.methods.forEach(m => {
    const isAsync = m.kind === "async";
    const doesThrow = m.throws;
    const asyncKw  = isAsync ? " async" : "";
    const throwsKw = doesThrow ? " throws" : "";
    const awaitKw  = isAsync ? "try await" : doesThrow ? "try" : "";

    lines.push(`    // MARK: ${capitalize(m.name)}`);
    lines.push(``);

    // Happy path
    lines.push(`    func test_${m.name}_success()${asyncKw}${throwsKw} {`);
    if (doesThrow && !isAsync) lines.push(`        // Arrange`);
    else                       lines.push(`        // Arrange`);
    if (STATE.includeMocks) {
      lines.push(`        mockRepository.${m.name}Result = .success(/* expected value */)`);
    }
    lines.push(`        // Act`);
    lines.push(`        let result = ${awaitKw ? awaitKw + " " : ""}sut.${m.name}(/* params */)`);
    lines.push(`        // Assert`);
    lines.push(`        XCTAssertNotNil(result, "Expected non-nil result from ${m.name}")`);
    lines.push(`    }`);
    lines.push(``);

    // Failure path (if throws)
    if (doesThrow) {
      lines.push(`    func test_${m.name}_failure()${asyncKw} {`);
      if (isAsync) {
        lines.push(`        // Arrange`);
        if (STATE.includeMocks) lines.push(`        mockRepository.${m.name}Result = .failure(TestError.sample)`);
        lines.push(`        // Act & Assert`);
        lines.push(`        await XCTAssertThrowsErrorAsync(try await sut.${m.name}(/* params */)) { error in`);
        lines.push(`            XCTAssertEqual(error as? TestError, TestError.sample)`);
        lines.push(`        }`);
      } else {
        lines.push(`        // Arrange`);
        if (STATE.includeMocks) lines.push(`        mockRepository.${m.name}ShouldThrow = true`);
        lines.push(`        // Act & Assert`);
        lines.push(`        XCTAssertThrowsError(try sut.${m.name}(/* params */)) { error in`);
        lines.push(`            XCTAssertEqual(error as? TestError, TestError.sample)`);
        lines.push(`        }`);
      }
      lines.push(`    }`);
      lines.push(``);
    }
  });

  // Performance
  if (STATE.includePerf && STATE.methods.length > 0) {
    const m = STATE.methods[0];
    lines.push(`    // MARK: Performance`);
    lines.push(``);
    lines.push(`    func test_${m.name}_performance() {`);
    lines.push(`        measure {`);
    lines.push(`            // Synchronous measurement — wrap async code with an expectation`);
    lines.push(`            _ = try? /* sut.${m.name}() */`);
    lines.push(`        }`);
    lines.push(`    }`);
    lines.push(``);
  }

  lines.push(`}`);
  lines.push(``);

  // Async helper if needed
  if (STATE.includeAsync && STATE.methods.some(m => m.kind === "async" && m.throws)) {
    lines.push(`// MARK: - Async Test Helper`);
    lines.push(``);
    lines.push(`func XCTAssertThrowsErrorAsync<T>(
    _ expression: @autoclosure () async throws -> T,
    _ message: @autoclosure () -> String = "",
    file: StaticString = #filePath,
    line: UInt = #line,
    _ errorHandler: ((Error) -> Void) = { _ in }
) async {
    do {
        _ = try await expression()
        XCTFail("Expected error to be thrown. " + message(), file: file, line: line)
    } catch {
        errorHandler(error)
    }
}`);
    lines.push(``);
  }

  // TestError enum
  if (STATE.methods.some(m => m.throws)) {
    lines.push(`// MARK: - Test Helpers`);
    lines.push(``);
    lines.push(`enum TestError: Error, Equatable {
    case sample
    case network
    case decoding
}`);
  }

  return lines.join("\n");
}

function generateMocks() {
  if (!STATE.includeMocks) return "// Enable \"Include Mock\" in the config to generate mock code.";

  const n = STATE.targetName;
  const lines = [];

  lines.push(`import Foundation`);
  lines.push(`@testable import ${STATE.moduleName}`);
  lines.push(``);
  lines.push(`// MARK: - Mock${n}Repository`);
  lines.push(`// Conforms to the same protocol as ${n}'s real dependency.`);
  lines.push(`// Swap into ${n} in tests for full isolation.`);
  lines.push(``);
  lines.push(`final class Mock${n}Repository {`);
  lines.push(``);

  STATE.methods.forEach(m => {
    if (m.throws) {
      lines.push(`    // ${capitalize(m.name)}`);
      lines.push(`    var ${m.name}CallCount = 0`);
      lines.push(`    var ${m.name}Result: Result<Void, Error> = .success(())`);
      lines.push(``);
    } else {
      lines.push(`    // ${capitalize(m.name)}`);
      lines.push(`    var ${m.name}CallCount = 0`);
      lines.push(`    var ${m.name}WasCalled: Bool { ${m.name}CallCount > 0 }`);
      lines.push(``);
    }
  });

  lines.push(`}`);
  lines.push(``);

  // Protocol stubs
  lines.push(`// MARK: - Protocol Conformance`);
  lines.push(`extension Mock${n}Repository /* : ${n}Repositoring */ {`);
  lines.push(``);

  STATE.methods.forEach(m => {
    const isAsync = m.kind === "async";
    const asyncKw = isAsync ? " async" : "";
    const throwsKw = m.throws ? " throws" : "";
    const awaitKw  = isAsync && m.throws ? "try " : m.throws ? "try " : isAsync ? "await " : "";

    lines.push(`    func ${m.name}(/* params */)${asyncKw}${throwsKw} {`);
    lines.push(`        ${m.name}CallCount += 1`);
    if (m.throws) {
      lines.push(`        switch ${m.name}Result {`);
      lines.push(`        case .success: break`);
      lines.push(`        case .failure(let error): throw error`);
      lines.push(`        }`);
    }
    lines.push(`    }`);
    lines.push(``);
  });

  lines.push(`}`);

  return lines.join("\n");
}

// ── Copy / Download ──────────────────────────────────────────────────────────
function copyOutput() {
  navigator.clipboard.writeText(el("output").textContent).then(() => {
    const b = el("copyBtn");
    const orig = b.textContent;
    b.textContent = "Copied!";
    setTimeout(() => { b.textContent = orig; }, 1500);
  });
}

function downloadOutput() {
  collect();
  const text = el("output").textContent;
  const name = outputTab === "tests"
    ? STATE.targetName + "Tests.swift"
    : "Mock" + STATE.targetName + "Repository.swift";
  const blob = new Blob([text], { type: "text/plain" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
}

// ── Init ─────────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  renderMethods();
  generate();
});
