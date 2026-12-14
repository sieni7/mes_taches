"use strict";

/**
 * Rapport structuré des scénarios D1 :
 * précondition / action / attendu / obtenu / statut (PASS|FAIL).
 *
 * Un scénario non exécuté (exception, erreur de harness) est compté FAIL :
 * il n'est jamais assimilé à PASS.
 */

const test = require("node:test");
const assert = require("node:assert/strict");

const records = [];

function truncate(text, width = 160) {
  const value = String(text).replace(/\s+/g, " ").trim();
  return value.length > width ? `${value.slice(0, width - 1)}…` : value;
}

async function scenario(id, title, meta, fn) {
  test(`${id} — ${title}`, async () => {
    const record = {
      id,
      title,
      precondition: meta.precondition,
      action: meta.action,
      expected: meta.expected,
      actual: "",
      status: "FAIL",
      failure: "",
    };
    records.push(record);

    try {
      const outcome = (await fn()) || {};
      record.actual = String(outcome.actual === undefined ? "" : outcome.actual);
      record.status = outcome.ok ? "PASS" : "FAIL";
      record.failure = outcome.ok ? "" : String(outcome.reason || "");
      if (!outcome.ok) {
        assert.fail(
          `[${id}] attendu : ${meta.expected} | obtenu : ${record.actual}` +
            (record.failure ? ` | motif : ${record.failure}` : "")
        );
      }
    } catch (error) {
      record.status = "FAIL";
      if (!record.actual) {
        record.actual = `${error.constructor.name}: ${error.message}`;
      }
      record.failure = error.message;
      throw error;
    }
  });
}

function printReport() {
  const line = "═".repeat(96);
  const output = [];
  output.push("");
  output.push(line);
  output.push(
    `RAPPORT D1 — ${records.length} scénarios (précondition / action / attendu / obtenu / statut)`
  );
  output.push(line);

  for (const record of records) {
    output.push("");
    output.push(`[${record.id}] ${record.title}  →  ${record.status}`);
    output.push(`  Précondition : ${truncate(record.precondition, 220)}`);
    output.push(`  Action       : ${truncate(record.action, 220)}`);
    output.push(`  Attendu      : ${truncate(record.expected, 220)}`);
    output.push(`  Obtenu       : ${truncate(record.actual, 220)}`);
    if (record.status !== "PASS" && record.failure) {
      output.push(`  Motif        : ${truncate(record.failure, 220)}`);
    }
  }

  const passed = records.filter((record) => record.status === "PASS").length;
  const failed = records.length - passed;
  output.push("");
  output.push(line);
  output.push(
    `TOTAL : ${records.length} scénarios exécutés — PASS ${passed} / FAIL ${failed}` +
      (failed > 0 ? "  (un scénario non exécuté vaut FAIL)" : "")
  );
  output.push(line);
  output.push("");

  for (const row of output) console.log(row);
}

test.after(() => {
  if (records.length > 0) printReport();
});

module.exports = { scenario, records, printReport };
