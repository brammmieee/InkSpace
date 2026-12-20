import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import {
  Eye,
  EyeOff,
  Settings,
  FolderOpen,
  Unplug,
  Orbit,
  Boxes,
  SquarePen,
  MessageSquare,
  Minus,
} from "lucide-react";
import { icons } from "../../config/drawing.js";
import { DrawerFrame } from "./DrawerFrame.jsx";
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

export function ToolButton({ tool, ui, engine, afterSelect }) {
  const { id, label, icon } = tool;
  return (
    <Button
      title={label}
      icon={icon}
      iconSize={icons.palette}
      data-plane-hold={id === "plane" ? "" : undefined}
      shortcut={toolKeys[id]}
      disabled={!ui.ready}
      active={ui.tool === id}
      aria-pressed={ui.tool === id}
      onClick={() => {
        engine.setTool(id);
        afterSelect?.();
      }}
    />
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
const drawers = {
  Project: FolderOpen,
  Camera: Orbit,
  Outliner: Boxes,
  Review: SquarePen,
  Connection: Unplug,
  Chat: MessageSquare,
  Settings,
};
const DrawerContext = createContext(null);
export function Sidebar({
  children,
  tools,
  side,
  updateAvailable,
  chat,
  agent,
}) {
  const title = (name) =>
    name === "Connection" ? agent || "Connection" : name;
  const [shown, setShown] = useState(null);
  const sidebar = useRef(null);
  const panels = useRef(null);
  function collapse() {
    setShown(null);
  }
  function toggle(name) {
    setShown((current) => (current === name ? null : name));
  }
  useEffect(() => {
    if (!shown) return;
    function outside(event) {
      if (
        !sidebar.current?.contains(event.target) &&
        !event.target.closest(".shade")
      )
        collapse();
    }
    document.addEventListener("pointerdown", outside, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
    };
  }, [shown]);
  useLayoutEffect(() => {
    if (!side || (shown === "Chat" && !chat)) collapse();
    if (panels.current) panels.current.scrollTop = 0;
  }, [shown, side, !!chat]);
  return (
    <>
      <div className="bottom-bar dock">{tools}</div>
      {side && (
        <aside
          id="workspace-sidebar"
          ref={sidebar}
          className={
            ["Review", "Chat", "Outliner"].includes(shown)
              ? "large-drawer"
              : undefined
          }
        >
          <nav className="drawer-rail" aria-label="Workspace menus">
            {Object.entries(drawers)
              .filter(([name]) => name !== "Chat" || chat)
              .map(([name, Icon]) => (
                <button
                  key={name}
                  title={title(name)}
                  aria-label={`Toggle ${title(name)}`}
                  aria-expanded={shown === name}
                  aria-controls={`drawer-${name}`}
                  data-update={
                    (name === "Settings" && updateAvailable) || undefined
                  }
                  onClick={() => toggle(name)}
                >
                  <Icon size={18} />
                </button>
              ))}
          </nav>
          <DrawerFrame panels={panels} hidden={!shown} chat={shown === "Chat"}>
            <DrawerContext.Provider value={{ shown, toggle }}>
              {chat && shown === "Chat" && (
                <DrawerSection name="Chat">{chat}</DrawerSection>
              )}
              {children}
            </DrawerContext.Provider>
          </DrawerFrame>
        </aside>
      )}
    </>
  );
}

export function DrawerSection({
  name,
  title = name,
  summary,
  children,
  className = "",
}) {
  const { shown, toggle } = useContext(DrawerContext);
  const collapsed = shown !== name;
  return (
    <section
      id={`drawer-${name}`}
      hidden={collapsed}
      className={`drawer-section ${className}`}
      data-collapsed={collapsed}
    >
      <button
        className="section-toggle"
        aria-label={`Collapse ${title}`}
        onClick={() => toggle(name)}
      >
        {title}
        <span className="spacer" />
        {summary && <small>{summary}</small>}
        <Minus size={icons.section} />
      </button>
      <div className="section-content" hidden={collapsed}>
        {typeof children === "function" ? children(!collapsed) : children}
      </div>
    </section>
  );
}
