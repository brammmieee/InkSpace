import { SelectionActions } from "./controls.jsx";
import React, { useState } from "react";
import {
  Box,
  Boxes,
  Layers3,
  ChevronDown,
  ChevronRight,
  Search,
  X,
} from "lucide-react";
import { Button, Visibility, DrawerSection } from "./controls.jsx";
import { icons } from "../../config/drawing.js";

export function Outliner({ items, hidden, selected, engine }) {
  const [query, search] = useState(""),
    [expanded, expand] = useState({}),
    [byLayer, setByLayer] = useState(false);
  const layers = new Set(items.map((m) => m.layer));
  const groups = Object.groupBy(
    items.filter((m) =>
      `${m.group} ${m.layer} ${m.name}`
        .toLowerCase()
        .includes(query.toLowerCase()),
    ),
    (m) => (byLayer ? m.layer : m.group),
  );
  function toggle(rows) {
    const ids = new Set(hidden),
      hide = rows.some((m) => !ids.has(m.id));
    for (const { id } of rows) {
      if (hide) ids.add(id);
      else ids.delete(id);
    }
    engine.setHidden(ids);
  }
  return (
    <DrawerSection
      name="Outliner"
      icon={Boxes}
      summary={`${items.length} parts`}
      className="outliner"
    >
      <div className="filter-row">
        {layers.size > 1 && (
          <Button
            title="Group by layer"
            icon={Layers3}
            active={byLayer}
            onClick={() => setByLayer(!byLayer)}
          >
            Layers
          </Button>
        )}
        <label className="search">
          <Search size={icons.section} />
          <input
            placeholder="Find a part…"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          {query && (
            <Button title="Clear search" icon={X} onClick={() => search("")} />
          )}
        </label>
      </div>
      <div className="tree">
        {Object.entries(groups).map(([name, rows]) => {
          const open = query || expanded[name],
            some = rows.some((m) => !hidden.has(m.id));
          return (
            <React.Fragment key={name}>
              <div className={"row " + (!some ? "dim" : "")}>
                <button
                  className="part"
                  onClick={() => expand({ ...expanded, [name]: !open })}
                >
                  {open ? <ChevronDown /> : <ChevronRight />}
                  <Boxes className="purple" />
                  <span>{name}</span>
                </button>
                <small>{rows.length}</small>
                <Visibility
                  title={`Toggle ${name}`}
                  visible={some}
                  onClick={() => toggle(rows)}
                />
              </div>
              {open &&
                rows.map((m) => (
                  <div
                    key={m.id}
                    className={`row child ${hidden.has(m.id) ? "dim" : ""} ${selected.has(m.id) ? "chosen" : ""}`}
                  >
                    <button
                      title={m.name}
                      className="part"
                      onClick={(e) => engine.select(m.id, e.shiftKey)}
                      onDoubleClick={() =>
                        engine.frame([engine.byId.get(m.id)])
                      }
                    >
                      <Box />
                      <span>{m.name}</span>
                    </button>
                    <Visibility
                      title={`Toggle ${m.name}`}
                      visible={!hidden.has(m.id)}
                      onClick={() => toggle([m])}
                    />
                  </div>
                ))}
            </React.Fragment>
          );
        })}
        {!Object.keys(groups).length && <p>No matching parts</p>}
      </div>
      <div className="layerbar">
        <SelectionActions {...{ engine, selected, hidden }} />
      </div>
    </DrawerSection>
  );
}
