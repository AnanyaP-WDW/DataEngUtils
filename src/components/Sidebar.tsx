import { groupToolsByCategory, isToolLocked, type ToolDefinition } from "../lib/tools";

interface SidebarProps {
  tools: ToolDefinition[];
  activeToolId: string | null;
  licensed: boolean;
  onSelectTool: (toolId: string) => void;
  open: boolean;
  onClose: () => void;
}

function LockIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 12 12"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M3.25 5V3.75C3.25 2.09315 4.59315 0.75 6.25 0.75C7.90685 0.75 9.25 2.09315 9.25 3.75V5H9.75C10.1642 5 10.5 5.33579 10.5 5.75V10.25C10.5 10.6642 10.1642 11 9.75 11H2.75C2.33579 11 2 10.6642 2 10.25V5.75C2 5.33579 2.33579 5 2.75 5H3.25ZM4.75 3.75C4.75 2.92157 5.42157 2.25 6.25 2.25C7.07843 2.25 7.75 2.92157 7.75 3.75V5H4.75V3.75Z"
      />
    </svg>
  );
}

export function Sidebar({
  tools,
  activeToolId,
  licensed,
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
                  const locked = isToolLocked(tool.id, licensed);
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
                        {locked && (
                          <LockIcon
                            className={`h-3 w-3 shrink-0 ${
                              active ? "opacity-80" : "text-[var(--text-muted)]"
                            }`}
                          />
                        )}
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
