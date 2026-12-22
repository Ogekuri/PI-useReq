/**
 * @file
 * @brief Verifies Verilog and SystemVerilog analyzer, Doxygen, compression, renumbering, and lint integration.
 * @satisfies CTN-003, REQ-012, REQ-013, REQ-927, REQ-965, REQ-967, REQ-972, TST-305, TST-306, TST-308
 */

import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { compressSource } from "../src/core/compress.js";
import { parseDoxygenComment, structureDoxygenFields } from "../src/core/doxygen-parser.js";
import { searchConstructsInFiles } from "../src/core/find-constructs.js";
import { detectLanguage, generateMarkdown } from "../src/core/generate-markdown.js";
import { rewriteSatisfiesTagsInBuffer } from "../src/core/req-renumber-command.js";
import { ElementType, SourceAnalyzer } from "../src/core/source-analyzer.js";
import { STATIC_CHECK_EXT_TO_LANG, STATIC_CHECK_LANG_CANONICAL } from "../src/core/static-check.js";
import { SUPPORTED_EXTENSIONS } from "../src/core/tool-runner.js";

const FIXTURE_V = path.resolve("tests/fixtures/fixture_verilog.v");
const FIXTURE_SV = path.resolve("tests/fixtures/fixture_systemverilog.sv");

test("extension maps keep .vh/.svh analyzer-only while registering .v/.sv for static-check", () => {
  assert.equal(STATIC_CHECK_LANG_CANONICAL.verilog, "Verilog");
  assert.equal(STATIC_CHECK_LANG_CANONICAL.v, "Verilog");
  assert.equal(STATIC_CHECK_LANG_CANONICAL.systemverilog, "SystemVerilog");
  assert.equal(STATIC_CHECK_LANG_CANONICAL.sv, "SystemVerilog");

  assert.equal(STATIC_CHECK_EXT_TO_LANG[".v"], "Verilog");
  assert.equal(STATIC_CHECK_EXT_TO_LANG[".sv"], "SystemVerilog");
  assert.equal(Object.hasOwn(STATIC_CHECK_EXT_TO_LANG, ".vh"), false);
  assert.equal(Object.hasOwn(STATIC_CHECK_EXT_TO_LANG, ".svh"), false);

  for (const ext of [".v", ".vh", ".sv", ".svh"]) {
    assert.equal(SUPPORTED_EXTENSIONS.has(ext), true, `SUPPORTED_EXTENSIONS must include ${ext}`);
  }
  assert.equal(detectLanguage("top.v"), "verilog");
  assert.equal(detectLanguage("defs.vh"), "verilog");
  assert.equal(detectLanguage("top.sv"), "systemverilog");
  assert.equal(detectLanguage("defs.svh"), "systemverilog");
});

test("doxygen-parser handles param directions, postfix comments, and @satisfies", () => {
  const blockFields = parseDoxygenComment(`/**
   * @brief Bus controller.
   * @param[in] clk_i {logic} Clock input.
   * @param[out] valid_o {logic} Valid output.
   * @param[in,out] data_io {logic [7:0]} Bidirectional data bus.
   * @return Status code.
   * @retval 0 Success.
   * @satisfies REQ-012, REQ-013
   */`);
  const structured = structureDoxygenFields(blockFields);
  assert.deepEqual(structured.brief, ["Bus controller."]);
  assert.equal(structured.params?.length, 3);
  assert.equal(structured.params?.[0]?.direction, "in");
  assert.equal(structured.params?.[1]?.direction, "out");
  assert.equal(structured.params?.[2]?.direction, "in,out");
  assert.equal(structured.params?.[2]?.parameter_name, "data_io");
  assert.deepEqual(structured.returns, ["Status code."]);
  assert.deepEqual(structured.retvals, ["0 Success."]);
  assert.deepEqual(structured.satisfies_requirement_ids, ["REQ-012", "REQ-013"]);

  assert.deepEqual(parseDoxygenComment("/**< @brief Postfix block comment. */"), {
    brief: ["Postfix block comment."],
  });
  assert.deepEqual(parseDoxygenComment("/*!< @brief Postfix bang block comment. */"), {
    brief: ["Postfix bang block comment."],
  });
  assert.deepEqual(parseDoxygenComment("///< @brief Postfix triple-slash comment."), {
    brief: ["Postfix triple-slash comment."],
  });
  assert.deepEqual(parseDoxygenComment("//!< @brief Postfix bang-slash comment."), {
    brief: ["Postfix bang-slash comment."],
  });
});

test("source-analyzer extracts Verilog and SystemVerilog constructs with keyword-pair spans", () => {
  const analyzer = new SourceAnalyzer();
  const vElements = analyzer.analyze(FIXTURE_V, "verilog");
  analyzer.enrich(vElements, "verilog", FIXTURE_V);
  const vMod = vElements.find((el) => el.elementType === ElementType.MODULE && el.name === "fixture_verilog");
  const vFn = vElements.find((el) => el.elementType === ElementType.FUNCTION && el.name === "next_count");
  assert.ok(vMod);
  assert.ok(vFn);
  assert.ok(vMod.lineEnd > vFn.lineEnd, "module block span must enclose inner function");
  assert.ok(vElements.some((el) => el.elementType === ElementType.MACRO && el.name === "FIXTURE_VERILOG_MAX_COUNT"));
  assert.ok(vElements.some((el) => el.elementType === ElementType.CONSTANT && el.name === "Width"));
  assert.ok(vElements.some((el) => el.elementType === ElementType.CONSTANT && el.name === "InitVal"));
  assert.ok(vElements.some((el) => el.elementType === ElementType.SIGNAL && el.name === "clk_i"));
  assert.ok(vElements.some((el) => el.elementType === ElementType.SIGNAL && el.name === "count_o"));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-sv-span-"));
  try {
    const svPath = path.join(tmpDir, "demo.sv");
    fs.writeFileSync(svPath, [
      "`include \"defs.svh\"",
      "package demo_pkg;",
      "  typedef enum logic [1:0] {",
      "    Idle = 2'b00,",
      "    Run  = 2'b01",
      "  } mode_e;",
      "  typedef struct packed {",
      "    logic valid;",
      "    logic [7:0] data;",
      "  } frame_t;",
      "  typedef logic [7:0] byte_t;",
      "  class helper_c;",
      "    function automatic logic [7:0] pass(input logic [7:0] x);",
      "      return x ^ 8'hFF;",
      "    endfunction",
      "    task automatic tick();",
      "      /* module endmodule ignored inside comment */",
      "    endtask",
      "  endclass",
      "endpackage",
      "interface demo_if(input logic clk_i);",
      "  logic valid;",
      "endinterface",
      "module demo_top(input logic clk_i);",
      "  property p_ok;",
      "    @(posedge clk_i) 1'b1;",
      "  endproperty",
      "  a_ok: assert property (p_ok);",
      "endmodule",
      "",
    ].join("\n"), "utf8");

    const svElements = analyzer.analyze(svPath, "systemverilog");
    analyzer.enrich(svElements, "systemverilog", svPath);
    const pkg = svElements.find((el) => el.elementType === ElementType.NAMESPACE && el.name === "demo_pkg");
    const cls = svElements.find((el) => el.elementType === ElementType.CLASS && el.name === "helper_c");
    const iface = svElements.find((el) => el.elementType === ElementType.INTERFACE && el.name === "demo_if");
    const mod = svElements.find((el) => el.elementType === ElementType.MODULE && el.name === "demo_top");
    const enumEl = svElements.find((el) => el.elementType === ElementType.ENUM && el.name === "mode_e");
    const structEl = svElements.find((el) => el.elementType === ElementType.STRUCT && el.name === "frame_t");
    const prop = svElements.find((el) => el.elementType === ElementType.PROPERTY && el.name === "p_ok");
    assert.equal(pkg?.lineStart, 2);
    assert.equal(pkg?.lineEnd, 20);
    assert.equal(cls?.lineStart, 12);
    assert.equal(cls?.lineEnd, 19);
    assert.equal(iface?.lineStart, 21);
    assert.equal(iface?.lineEnd, 23);
    assert.equal(mod?.lineStart, 24);
    assert.equal(mod?.lineEnd, 29);
    assert.equal(enumEl?.lineStart, 3);
    assert.equal(enumEl?.lineEnd, 6);
    assert.equal(structEl?.lineStart, 7);
    assert.equal(structEl?.lineEnd, 10);
    assert.equal(prop?.lineStart, 25);
    assert.equal(prop?.lineEnd, 27);
    assert.ok(svElements.some((el) => el.elementType === ElementType.TYPEDEF && el.name === "byte_t"));
    assert.ok(svElements.some((el) => el.elementType === ElementType.IMPORT && el.extract.includes("defs.svh")));
    assert.ok(svElements.some((el) => el.elementType === ElementType.PROPERTY && el.name === "a_ok"));

    const markdown = generateMarkdown([svPath]);
    assert.match(markdown, /defs\.svh/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("find-constructs searches Verilog and SystemVerilog files", () => {
  const vResult = searchConstructsInFiles([FIXTURE_V], "MODULE|FUNCTION", "fixture_verilog|next_count");
  assert.match(vResult, /fixture_verilog/);
  assert.match(vResult, /next_count/);

  const svResult = searchConstructsInFiles([FIXTURE_SV], "MODULE|ENUM|STRUCT|PROPERTY", "fixture_systemverilog|state_e|packet_t|p_reset");
  assert.match(svResult, /fixture_systemverilog/);
  assert.match(svResult, /state_e/);
  assert.match(svResult, /packet_t/);
  assert.match(svResult, /p_reset_clears_valid/);
});

test("compress preserves HDL code after apostrophe literals", () => {
  const source = [
    "module m(input logic [7:0] a, output logic [7:0] b);",
    "  // strip this comment",
    "  localparam logic [7:0] Mask = 8'hFF;",
    "  assign b = (a == '0) ? 8'h00 : (a & Mask) + 8'(1); // trailing comment",
    "endmodule",
  ].join("\n");
  const compressed = compressSource(source, "systemverilog");
  assert.match(compressed, /8'hFF/);
  assert.match(compressed, /'0/);
  assert.match(compressed, /8'\(1\)/);
  assert.match(compressed, /endmodule/);
  assert.doesNotMatch(compressed, /strip this comment/);
  assert.doesNotMatch(compressed, /trailing comment/);
});

test("req-renumber rewrites @satisfies tags after HDL apostrophe literals", () => {
  const idMap = new Map([["REQ-010", "REQ-001"]]);
  const svContent = [
    "module top(output logic [7:0] y);",
    "  localparam logic [7:0] K = 8'hFF;",
    "  assign y = K & '1; // @satisfies REQ-010",
    "endmodule",
    "",
  ].join("\n");
  const updatedSv = rewriteSatisfiesTagsInBuffer(Buffer.from(svContent, "utf8"), "/tmp/top.sv", idMap);
  assert.ok(updatedSv);
  assert.match(updatedSv, /@satisfies REQ-001/);
  assert.match(updatedSv, /8'hFF/);
  assert.match(updatedSv, /'1/);

  const vHeaderContent = [
    "`define MASK 8'hAA",
    "/** @brief Header macro. @satisfies REQ-010 */",
    "`define VAL 1'b0",
    "",
  ].join("\n");
  const updatedVh = rewriteSatisfiesTagsInBuffer(Buffer.from(vHeaderContent, "utf8"), "/tmp/defs.vh", idMap);
  assert.ok(updatedVh);
  assert.match(updatedVh, /@satisfies REQ-001/);
  assert.match(updatedVh, /8'hAA/);
});

test("verilator and verible-verilog-lint pass cleanly on HDL fixtures when installed", () => {
  const hasVerilator = spawnSync("which", ["verilator"], { encoding: "utf8" }).status === 0;
  const hasVerible = spawnSync("which", ["verible-verilog-lint"], { encoding: "utf8" }).status === 0;
  if (hasVerilator) {
    const vRes = spawnSync("verilator", ["--lint-only", "-Wall", "--language", "1364-2005", "--relative-includes", FIXTURE_V], { encoding: "utf8" });
    assert.equal(vRes.status, 0, vRes.stderr || vRes.stdout);
    const svRes = spawnSync("verilator", ["--lint-only", "-Wall", "-sv", "--relative-includes", FIXTURE_SV], { encoding: "utf8" });
    assert.equal(svRes.status, 0, svRes.stderr || svRes.stdout);
  }
  if (hasVerible) {
    const vRes = spawnSync("verible-verilog-lint", ["--rules_config_search", FIXTURE_V], { encoding: "utf8" });
    assert.equal(vRes.status, 0, vRes.stderr || vRes.stdout);
    const svRes = spawnSync("verible-verilog-lint", ["--rules_config_search", FIXTURE_SV], { encoding: "utf8" });
    assert.equal(svRes.status, 0, svRes.stderr || svRes.stdout);
  }
});
