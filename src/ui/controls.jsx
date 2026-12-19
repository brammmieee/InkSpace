import React, { useState } from "react";
import { Eye, EyeOff, ChevronDown, ChevronRight } from "lucide-react";
import { icons } from "../../config/drawing.js";
import { toolKeys, keys } from "../../config/shortcuts.js";

export function SelectionActions({
  engine,
  selected,
  hidden,
  compact = false,
}) {
  return (
    <>
      <Button
        title={compact ? "Hide selection" : "Hide selected"}
        icon={compact ? EyeOff : null}
        shortcut={keys.hide}
        disabled={!selected.size}
        onClick={() => engine.hideSelection()}
      >
        {!compact && "Hide"}
      </Button>
      <Button
        title={compact ? "Isolate selection" : "Isolate selected"}
        shortcut={`Shift+${keys.hide}`}
        disabled={!selected.size}
        onClick={() => engine.hideSelection(true)}
      >
        Isolate
      </Button>
      {(!compact || hidden.size > 0) && (
        <Button
          title={compact ? "Reveal all" : "Show all parts"}
          icon={compact ? Eye : null}
          shortcut={`Alt+${keys.hide}`}
          disabled={!hidden.size}
          onClick={() => engine.setHidden([])}
        >
          {!compact && "All"}
        </Button>
      )}
    </>
  );
}

export function ToolButton({ tool, ui, engine, afterSelect, compact = false }) {
  const { id, label, icon } = tool;
  return (
    <Button
      title={compact ? label : `Use ${label}`}
      icon={icon}
      iconSize={compact ? icons.palette : icons.button}
      data-plane-hold={id === "plane" ? "" : undefined}
      shortcut={toolKeys[id]}
      disabled={!ui.ready}
      active={ui.tool === id}
      aria-pressed={ui.tool === id}
      onClick={() => {
        engine.setTool(id);
        afterSelect?.();
      }}
    >
      {!compact && label}
    </Button>
  );
}

export function Button({
  icon: Icon,
  iconSize = icons.button,
  title,
  shortcut,
  active,
  onClick,
  children,
  ...rest
}) {
  return (
    <button
      type="button"
      className={active ? "active" : ""}
      aria-label={title}
      aria-keyshortcuts={shortcut}
      title={title}
      onClick={onClick}
      {...rest}
    >
      {Icon && <Icon size={iconSize} />}
      {children}
      {shortcut && (
        <kbd className="keycap" aria-hidden="true">
          {shortcut.replace("Shift+", "⇧")}
        </kbd>
      )}
    </button>
  );
}
export function Visibility({ visible, onClick, title }) {
  return (
    <Button title={title} icon={visible ? Eye : EyeOff} onClick={onClick} />
  );
}
export function DrawerSection({
  name,
  icon: Icon,
  summary,
  actions,
  children,
  className = "",
}) {
  const key = `InkSpace.collapsed.${name}`;
  const [collapsed, setCollapsed] = useState(
    () =>
      (localStorage.getItem(key) ??
        localStorage.getItem(`3doodle.collapsed.${name}`)) === "true",
  );
  const Arrow = collapsed ? ChevronRight : ChevronDown;
  const heading = (
    <button
      className="section-toggle"
      aria-expanded={!collapsed}
      aria-label={`Toggle ${name}`}
      onClick={() => {
        setCollapsed(!collapsed);
        localStorage.setItem(key, String(!collapsed));
      }}
    >
      <Icon size={icons.section} />
      {name}
      <span className="spacer" />
      <small>{summary}</small>
      <Arrow size={icons.section} />
    </button>
  );
  return (
    <section
      className={`drawer-section ${className}`}
      data-collapsed={collapsed}
    >
      {actions ? (
        <div className="section-heading">
          {heading}
          {actions}
        </div>
      ) : (
        heading
      )}
      <div className="section-content" hidden={collapsed}>
        {children}
      </div>
    </section>
  );
}
