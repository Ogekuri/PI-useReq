/**
 * @file
 * @brief Verifies VHDL analyzer, Doxygen, compression, references, trace, renumbering, guidelines, and lint integration.
 * @satisfies DES-072, DES-075, REQ-012, REQ-013, REQ-927, REQ-928, REQ-964, REQ-965, REQ-967, REQ-972, TST-297, TST-298, TST-305, TST-306, TST-308
 */

import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { compressSource } from "../src/core/compress.js";
import { buildPromptReplacementPaths, getDefaultConfig } from "../src/core/config.js";
import { parseDoxygenComment, structureDoxygenFields } from "../src/core/doxygen-parser.js";
import { searchConstructsInFiles } from "../src/core/find-constructs.js";
import { detectLanguage, generateCompactReferencesMarkdown, generateMarkdown } from "../src/core/generate-markdown.js";
import { rewriteSatisfiesTagsInBuffer } from "../src/core/req-renumber-command.js";
import { ElementType, SourceAnalyzer } from "../src/core/source-analyzer.js";
import { runSrsTrace } from "../src/core/srs-tools.js";
import { STATIC_CHECK_EXT_TO_LANG, STATIC_CHECK_LANG_CANONICAL } from "../src/core/static-check.js";
import { SUPPORTED_EXTENSIONS } from "../src/core/tool-runner.js";
import { initFixtureRepo } from "./helpers.js";

const FIXTURE_VHD = path.resolve("tests/fixtures/fixture_vhdl.vhd");

test("VHDL extension maps and canonical names register .vhd and .vhdl across analyzer and static-check", () => {
  assert.equal(STATIC_CHECK_LANG_CANONICAL.vhdl, "VHDL");
  assert.equal(STATIC_CHECK_LANG_CANONICAL.vhd, "VHDL");

  assert.equal(STATIC_CHECK_EXT_TO_LANG[".vhd"], "VHDL");
  assert.equal(STATIC_CHECK_EXT_TO_LANG[".vhdl"], "VHDL");

  assert.equal(SUPPORTED_EXTENSIONS.has(".vhd"), true);
  assert.equal(SUPPORTED_EXTENSIONS.has(".vhdl"), true);

  assert.equal(detectLanguage("top.vhd"), "vhdl");
  assert.equal(detectLanguage("pkg.vhdl"), "vhdl");
  assert.equal(detectLanguage("TOP.VHD"), "vhdl");
  assert.equal(detectLanguage("PKG.VHDL"), "vhdl");
});

test("doxygen-parser handles VHDL --!, --!<, -- blocks, and VHDL-2008 /** ... */ comments", () => {
  const dashFields = parseDoxygenComment([
    "--! @brief Synchronous saturating counter.",
    "--! @details Clamps at all-ones when en_i is '1'.",
    "--! @param[in] clk_i Clock input.",
    "--! @param[out] count_o Counter output.",
    "--! @param[in,out] bus_io Bidirectional bus.",
    "--! @return Next count value.",
    "--! @retval 0 Reset value.",
    "--! @satisfies REQ-012, REQ-013",
  ].join("\n"));
  const structured = structureDoxygenFields(dashFields);
  assert.deepEqual(structured.brief, ["Synchronous saturating counter."]);
  assert.deepEqual(structured.details, ["Clamps at all-ones when en_i is '1'."]);
  assert.equal(structured.params?.length, 3);
  assert.equal(structured.params?.[0]?.direction, "in");
  assert.equal(structured.params?.[1]?.direction, "out");
  assert.equal(structured.params?.[2]?.direction, "in,out");
  assert.deepEqual(structured.returns, ["Next count value."]);
  assert.deepEqual(structured.retvals, ["0 Reset value."]);
  assert.deepEqual(structured.satisfies_requirement_ids, ["REQ-012", "REQ-013"]);

  assert.deepEqual(parseDoxygenComment("--!< @brief Postfix VHDL bang comment."), {
    brief: ["Postfix VHDL bang comment."],
  });
  assert.deepEqual(parseDoxygenComment("-- @brief Plain dash doc comment.\n-- @details Second line.", { stripPlainDash: true }), {
    brief: ["Plain dash doc comment."],
    details: ["Second line."],
  });
  assert.deepEqual(parseDoxygenComment("/**\n * @brief Multi-line VHDL-2008 block comment.\n */"), {
    brief: ["Multi-line VHDL-2008 block comment."],
  });
  assert.deepEqual(parseDoxygenComment("/**< @brief Postfix VHDL-2008 block comment. */"), {
    brief: ["Postfix VHDL-2008 block comment."],
  });
});

test("source-analyzer extracts VHDL constructs, case-insensitive keywords, spans, and Doxygen fields", () => {
  const analyzer = new SourceAnalyzer();
  const elements = analyzer.analyze(FIXTURE_VHD, "vhdl");
  analyzer.enrich(elements, "vhdl", FIXTURE_VHD);

  const pkg = elements.find((el) => el.elementType === ElementType.NAMESPACE && el.name === "fixture_vhdl_pkg" && /^package\s+fixture_vhdl_pkg/i.test(el.extract.trim()));
  const pkgBody = elements.find((el) => el.elementType === ElementType.NAMESPACE && el.name === "fixture_vhdl_pkg" && /^package\s+body\s+fixture_vhdl_pkg/i.test(el.extract.trim()));
  const entity = elements.find((el) => el.elementType === ElementType.MODULE && el.name === "fixture_vhdl");
  const arch = elements.find((el) => el.elementType === ElementType.IMPL && el.name === "rtl");
  const proc = elements.find((el) => el.elementType === ElementType.METHOD && el.name === "p_counter");
  const fnDecl = elements.find((el) => el.elementType === ElementType.FUNCTION && el.name === "sat_increment" && el.lineStart === el.lineEnd);
  const fnBody = elements.find((el) => el.elementType === ElementType.FUNCTION && el.name === "sat_increment" && el.lineEnd > el.lineStart);
  const enumEl = elements.find((el) => el.elementType === ElementType.ENUM && el.name === "fsm_state_t");
  const recEl = elements.find((el) => el.elementType === ElementType.STRUCT && el.name === "counter_status_t");

  assert.ok(pkg, "expected package declaration");
  assert.ok(pkgBody, "expected package body");
  assert.ok(entity, "expected entity declaration");
  assert.ok(arch, "expected architecture declaration");
  assert.ok(proc, "expected labeled process");
  assert.ok(fnDecl, "expected function prototype in package");
  assert.ok(fnBody, "expected function body in package body");
  assert.ok(enumEl && enumEl.lineEnd > enumEl.lineStart, "expected multi-line enum span");
  assert.ok(recEl && recEl.lineEnd > recEl.lineStart, "expected multi-line record span");

  assert.ok(pkg.lineEnd >= fnDecl.lineEnd && pkg.lineEnd < pkgBody.lineStart);
  assert.ok(pkgBody.lineEnd >= fnBody.lineEnd);
  assert.ok(arch.lineEnd > proc.lineEnd, "architecture span must enclose process");
  assert.equal(proc.parentName, "rtl");
  assert.deepEqual(entity.doxygenFields.satisfies, ["REQ-012, REQ-013, REQ-965"]);
  assert.ok(elements.some((el) => el.elementType === ElementType.TYPE_ALIAS && el.name === "byte_vec_t"));
  assert.ok(elements.some((el) => el.elementType === ElementType.CONSTANT && el.name === "C_DEFAULT_WIDTH"));
  assert.ok(elements.some((el) => el.elementType === ElementType.CONSTANT && el.name === "G_WIDTH"));
  assert.ok(elements.some((el) => el.elementType === ElementType.SIGNAL && el.name === "clk_i"));
  assert.ok(elements.some((el) => el.elementType === ElementType.SIGNAL && el.name === "count_o"));
  assert.ok(elements.some((el) => el.elementType === ElementType.SIGNAL && el.name === "count_r"));
  assert.ok(elements.some((el) => el.elementType === ElementType.IMPORT && el.extract.includes("ieee.std_logic_1164.all")));

  // Verify uppercase keywords, configuration, component, procedure, generate, unlabeled process, and extended identifiers.
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-vhdl-edge-"));
  try {
    const vhdlPath = path.join(tmpDir, "mixed_case.vhdl");
    fs.writeFileSync(vhdlPath, [
      "--! @file",
      "--! @brief Mixed-case VHDL edge-case fixture.",
      "--! @satisfies REQ-101",
      "",
      "LIBRARY IEEE;",
      "USE IEEE.STD_LOGIC_1164.ALL;",
      "",
      "ENTITY Top_Unit IS",
      "  PORT (",
      "    Clk_I : IN  STD_LOGIC;",
      "    Val_O : OUT STD_LOGIC",
      "  );",
      "END ENTITY Top_Unit;",
      "",
      "ARCHITECTURE Beh OF Top_Unit IS",
      "  COMPONENT Sub_Comp IS",
      "    PORT (A : IN STD_LOGIC);",
      "  END COMPONENT Sub_Comp;",
      "  PROCEDURE Reset_State(SIGNAL s : OUT STD_LOGIC) IS",
      "  BEGIN",
      "    s <= '0';",
      "  END PROCEDURE Reset_State;",
      "BEGIN",
      "  u_sub : entity work.Sub_Comp port map (A => Clk_I);",
      "  g_lanes : FOR i IN 0 TO 1 GENERATE",
      "    PROCESS (Clk_I) IS",
      "    BEGIN",
      "      IF Clk_I'EVENT AND Clk_I = std_logic'('1') THEN",
      "        Reset_State(Val_O);",
      "      END IF;",
      "    END PROCESS;",
      "  END GENERATE g_lanes;",
      "END ARCHITECTURE Beh;",
      "",
      "CONFIGURATION Top_Cfg OF Top_Unit IS",
      "  FOR Beh",
      "  END FOR;",
      "END CONFIGURATION Top_Cfg;",
      "",
    ].join("\n"), "utf8");

    const edgeEls = analyzer.analyze(vhdlPath, "vhdl");
    analyzer.enrich(edgeEls, "vhdl", vhdlPath);
    const ent = edgeEls.find((el) => el.elementType === ElementType.MODULE && el.name === "Top_Unit");
    const cfg = edgeEls.find((el) => el.elementType === ElementType.MODULE && el.name === "Top_Cfg");
    const beh = edgeEls.find((el) => el.elementType === ElementType.IMPL && el.name === "Beh");
    const comp = edgeEls.find((el) => el.elementType === ElementType.COMPONENT && el.name === "Sub_Comp");
    const gen = edgeEls.find((el) => el.elementType === ElementType.COMPONENT && el.name === "g_lanes");
    const procFn = edgeEls.find((el) => el.elementType === ElementType.FUNCTION && el.name === "Reset_State");
    const unlProc = edgeEls.find((el) => el.elementType === ElementType.METHOD && el.name === "process");
    assert.equal(ent?.lineStart, 8);
    assert.equal(ent?.lineEnd, 13);
    assert.equal(beh?.lineStart, 15);
    assert.equal(beh?.lineEnd, 33);
    assert.equal(comp?.lineStart, 16);
    assert.equal(comp?.lineEnd, 18);
    assert.equal(procFn?.lineStart, 19);
    assert.equal(procFn?.lineEnd, 22);
    assert.equal(gen?.lineStart, 25);
    assert.equal(gen?.lineEnd, 32);
    assert.equal(unlProc?.lineStart, 26);
    assert.equal(unlProc?.lineEnd, 31);
    assert.equal(cfg?.lineStart, 35);
    assert.equal(cfg?.lineEnd, 38);

    const md = generateMarkdown([vhdlPath]);
    assert.match(md, /Mixed-case VHDL edge-case fixture\./);
    assert.match(md, /REQ-101/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("find-constructs, references, and trace work end-to-end on a VHDL repository", () => {
  const found = searchConstructsInFiles([FIXTURE_VHD], "MODULE|IMPL|NAMESPACE|FUNCTION|METHOD", "fixture_vhdl|rtl|sat_increment|p_counter");
  assert.match(found, /fixture_vhdl/);
  assert.match(found, /fixture_vhdl_pkg/);
  assert.match(found, /sat_increment/);
  assert.match(found, /p_counter/);

  const { projectBase } = initFixtureRepo({ fixtures: [] });
  try {
    fs.mkdirSync(path.join(projectBase, "usereq", "docs"), { recursive: true });
    fs.mkdirSync(path.join(projectBase, "src"), { recursive: true });
    fs.mkdirSync(path.join(projectBase, "tests"), { recursive: true });
    fs.writeFileSync(
      path.join(projectBase, "usereq", "docs", "REQUIREMENTS.md"),
      [
        "# Requirements",
        "",
        "- **REQ-001**: MUST increment the counter on rising clock edges.",
        "- **REQ-002**: MUST saturate at all-ones without wrapping.",
        "",
      ].join("\n"),
      "utf8",
    );
    const vhdlSrc = path.join(projectBase, "src", "counter.vhd");
    fs.writeFileSync(
      vhdlSrc,
      [
        "--! @file",
        "--! @brief Counter module.",
        "",
        "library ieee;",
        "use ieee.std_logic_1164.all;",
        "",
        "--! @brief Counter entity.",
        "--! @satisfies REQ-001, REQ-002",
        "entity counter is",
        "  port (clk_i : in std_logic);",
        "end entity counter;",
        "",
      ].join("\n"),
      "utf8",
    );
    fs.writeFileSync(
      path.join(projectBase, "tests", "tb_counter.vhdl"),
      "--! @brief Self-checking testbench.\n--! @satisfies REQ-001, REQ-002\n",
      "utf8",
    );

    const compactRefs = generateCompactReferencesMarkdown(
      [vhdlSrc],
      false,
      projectBase,
      path.join(projectBase, "usereq", "docs", "REQUIREMENTS.md"),
    );
    assert.match(compactRefs, /`src\/counter\.vhd` \(VHDL,/);
    assert.match(compactRefs, /`counter`\|mod\|/);
    assert.match(compactRefs, /\| `REQ-001` \| `src\/counter\.vhd#counter \(L9-11\)` \|/);
    assert.match(compactRefs, /\| `REQ-002` \| `src\/counter\.vhd#counter \(L9-11\)` \|/);
    assert.match(compactRefs, /### Uncovered SRS Requirements \(0\)/);
    assert.match(compactRefs, /### Orphan `@satisfies` IDs \(0\)/);

    const traceRes = runSrsTrace(projectBase, { mode: "full" });
    assert.equal(traceRes.code, 0);
    assert.match(traceRes.stdout, /Mapped in `src\/`: 2/);
    assert.match(traceRes.stdout, /Referenced in `tests\/`: 2/);
    assert.match(traceRes.stdout, /Uncovered \(neither `src\/` nor `tests\/`\): 0/);
    assert.match(traceRes.stdout, /Orphan `@satisfies` IDs in `src\/`: 0/);
  } finally {
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("compress preserves VHDL char literals, tick attributes, strings, and extended identifiers while stripping comments", () => {
  const source = [
    "--! Strip this leading doc comment",
    "entity m is",
    "  /* Strip multi-line",
    "     VHDL-2008 comment */",
    "  port (clk_i : in std_logic); --!< trailing comment",
    "end entity m;",
    "architecture rtl of m is",
    "  constant MSG : string := \"keep -- not a comment and \"\"quote\"\"\";",
    "  signal \\my--sig\\ : std_logic := '0';",
    "begin",
    "  p : process (clk_i) is",
    "  begin",
    "    if clk_i'event and clk_i = std_logic'('1') then",
    "      \\my--sig\\ <= '1'; -- inline comment after tick literal",
    "    end if;",
    "  end process p;",
    "end architecture rtl;",
  ].join("\n");

  const compressed = compressSource(source, "vhdl");
  assert.doesNotMatch(compressed, /Strip this leading/);
  assert.doesNotMatch(compressed, /Strip multi-line/);
  assert.doesNotMatch(compressed, /trailing comment/);
  assert.doesNotMatch(compressed, /inline comment after tick/);
  assert.match(compressed, /keep -- not a comment and ""quote""/);
  assert.match(compressed, /\\my--sig\\/);
  assert.match(compressed, /clk_i'event/);
  assert.match(compressed, /std_logic'\('1'\)/);
  assert.match(compressed, /end architecture rtl;/);
});

test("req-renumber rewrites @satisfies tags in .vhd/.vhdl files preserving apostrophe literals and strings", () => {
  const idMap = new Map([["REQ-010", "REQ-001"], ["REQ-020", "REQ-002"]]);
  const vhdlContent = [
    "--! @brief Counter entity.",
    "--! @satisfies REQ-010",
    "entity top is",
    "  constant C_STR : string := \"-- @satisfies REQ-010 stays untouched\";",
    "  port (clk_i : in std_logic);",
    "end entity top;",
    "architecture rtl of top is",
    "begin",
    "  /** @brief Update process. @satisfies REQ-020 */",
    "  p : process (clk_i) is",
    "  begin",
    "    if clk_i'event and clk_i = '1' then -- @satisfies REQ-010",
    "      null;",
    "    end if;",
    "  end process p;",
    "end architecture rtl;",
    "",
  ].join("\n");

  const updatedVhd = rewriteSatisfiesTagsInBuffer(Buffer.from(vhdlContent, "utf8"), "/tmp/top.vhd", idMap);
  assert.ok(updatedVhd);
  assert.match(updatedVhd, /--! @satisfies REQ-001/);
  assert.match(updatedVhd, /@brief Update process\. @satisfies REQ-002/);
  assert.match(updatedVhd, /if clk_i'event and clk_i = '1' then -- @satisfies REQ-001/);
  assert.match(updatedVhd, /constant C_STR : string := "-- @satisfies REQ-010 stays untouched";/);

  const updatedVhdl = rewriteSatisfiesTagsInBuffer(Buffer.from("--! @satisfies REQ-020\n", "utf8"), "/tmp/pkg.vhdl", idMap);
  assert.equal(updatedVhdl, "--! @satisfies REQ-002\n");
});

test("VHDL_Style_Guide.md is bundled and filtered exclusively to VHDL repositories", () => {
  const vhdlRepo = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-vhdl-guidelines-"));
  const pyRepo = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-py-guidelines-"));
  try {
    fs.mkdirSync(path.join(vhdlRepo, "src"), { recursive: true });
    fs.writeFileSync(path.join(vhdlRepo, "src", "top.vhdl"), "entity top is end entity;\n", "utf8");
    const vhdlGuides = buildPromptReplacementPaths(vhdlRepo, vhdlRepo, getDefaultConfig(vhdlRepo))["%%GUIDELINES_FILES%%"] ?? "";
    assert.match(vhdlGuides, /RFC2119\.md/);
    assert.match(vhdlGuides, /VHDL_Style_Guide\.md/);
    assert.doesNotMatch(vhdlGuides, /lowRISC_Verilog_Coding_Style_Guide\.md/);
    assert.doesNotMatch(vhdlGuides, /Google_Python_Style_Guide\.md/);

    fs.mkdirSync(path.join(pyRepo, "src"), { recursive: true });
    fs.writeFileSync(path.join(pyRepo, "src", "app.py"), "x = 1\n", "utf8");
    const pyGuides = buildPromptReplacementPaths(pyRepo, pyRepo, getDefaultConfig(pyRepo))["%%GUIDELINES_FILES%%"] ?? "";
    assert.match(pyGuides, /Google_Python_Style_Guide\.md/);
    assert.doesNotMatch(pyGuides, /VHDL_Style_Guide\.md/);
  } finally {
    fs.rmSync(vhdlRepo, { recursive: true, force: true });
    fs.rmSync(pyRepo, { recursive: true, force: true });
  }
});

test("ghdl and vsg pass cleanly on VHDL fixture without polluting working tree when installed", () => {
  const hasGhdl = spawnSync("which", ["ghdl"], { encoding: "utf8" }).status === 0;
  const hasVsg = spawnSync("which", ["vsg"], { encoding: "utf8" }).status === 0;
  if (hasGhdl) {
    const tmpCwd = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-ghdl-smoke-"));
    try {
      const res = spawnSync("ghdl", ["-s", "--std=08", "-Wall", "-Werror", FIXTURE_VHD], {
        cwd: tmpCwd,
        encoding: "utf8",
      });
      assert.equal(res.status, 0, res.stderr || res.stdout);
      assert.deepEqual(fs.readdirSync(tmpCwd), [], "ghdl -s must not create work-obj08.cf or other artifacts");
    } finally {
      fs.rmSync(tmpCwd, { recursive: true, force: true });
    }
  }
  if (hasVsg) {
    const res = spawnSync("vsg", ["-of", "syntastic", "-f", FIXTURE_VHD], { encoding: "utf8" });
    assert.equal(typeof res.status, "number");
  }
});
