import { groupToolsByCategory, type ToolDefinition } from "../lib/tools";

interface SidebarProps {
  tools: ToolDefinition[];
  activeToolId: string | null;
  onSelectTool: (toolId: string) => void;
  open: boolean;
  onClose: () => void;
}

export function Sidebar({
  tools,
  activeToolId,
  onSelectTool,
  open,
  onClose,
}: SidebarProps) {
  const groups = groupToolsByCategory(tools);

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={onClose}
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
        />
      )}
      <aside
        aria-label="Tools"
        className={`z-40 h-full w-60 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--bg-sidebar)] backdrop-blur-xl max-lg:fixed max-lg:inset-y-0 max-lg:left-0 ${
          open ? "flex" : "hidden"
        } lg:static lg:flex`}
      >
        <nav className="flex-1 overflow-y-auto px-2.5 py-3">
          {groups.map((group) => (
            <section key={group.category} className="mb-4">
              <h2 className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                {group.label}
              </h2>
              <ul className="space-y-px">
                {group.tools.map((tool) => {
                  const active = tool.id === activeToolId;
                  return (
                    <li key={tool.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTool(tool.id);
                          onClose();
                        }}
                        className={`flex h-7 w-full items-center gap-1.5 rounded-md px-2 text-left text-[13px] transition ${
                          active
                            ? "bg-[var(--accent-soft)] font-medium text-[var(--text-primary)]"
                            : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <span className="min-w-0 flex-1 truncate">{tool.name}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>
      </aside>
    </>
  );
}
