// A stroke belongs to at most one annotation. Unassigned strokes form the
// current draft, including marks saved before annotations were introduced.
export function groupMarks(strokes, annotations = []) {
  const groups = new Map(
    annotations.map((note) => [note.id, { ...note, marks: [] }]),
  );
  const pending = { text: "Pending", marks: [] };
  for (const stroke of strokes)
    (groups.get(stroke.annotation) ?? pending).marks.push(stroke);
  return { groups: [...groups.values()], pending };
}

export function reviewSummary(sketch) {
  return groupMarks(sketch.strokes, sketch.annotations).groups.map(
    ({ marks, ...note }) => ({
      ...note,
      strokes: marks.map((mark) => mark.id),
      parts: [...new Set(marks.flatMap((mark) => mark.parts).filter(Boolean))],
    }),
  );
}

export function assignMarks(strokes, ids, group) {
  const selected = new Set(ids);
  return strokes.map((mark) =>
    selected.has(mark.id) ? { ...mark, annotation: group?.id } : mark,
  );
}
