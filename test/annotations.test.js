import test from "node:test";
import assert from "node:assert/strict";
import {
  groupMarks,
  assignMarks,
  reviewSummary,
} from "../shared/annotations.js";

const marks = [
  { id: "a", color: "red", parts: ["plate", null] },
  { id: "b", color: "red", parts: ["plate", "bolt"] },
  { id: "c", color: "blue", parts: [] },
];
const notes = [
  { id: "first", text: "Check gap", color: "red", status: "open" },
  { id: "second", text: "Adjust", color: "red", status: "resolved" },
];

test("legacy marks remain pending and membership is independent of color", () => {
  assert.deepEqual(groupMarks(marks).pending.marks, marks);
  const linked = assignMarks(marks, ["a", "c"], notes[0]);
  const { groups, pending } = groupMarks(linked, notes);
  assert.deepEqual(
    groups[0].marks.map((m) => m.id),
    ["a", "c"],
  );
  assert.deepEqual(pending.marks, [marks[1]]);
  assert.equal(marks[0].annotation, undefined);
  const moved = assignMarks(linked, ["a"], notes[1]);
  assert.equal(groupMarks(moved, notes).groups[1].marks[0].id, "a");
  assert.equal(
    groupMarks(assignMarks(moved, ["a"]), notes).pending.marks.length,
    2,
  );
});
test("review summaries preserve resolved notes, deduplicate parts and omit null anchors", () => {
  const strokes = assignMarks(marks, ["a", "b"], notes[1]);
  const summary = reviewSummary({ strokes, annotations: notes });
  assert.deepEqual(summary[1], {
    ...notes[1],
    strokes: ["a", "b"],
    parts: ["plate", "bolt"],
  });
  assert.deepEqual(summary[0].strokes, []);
});
