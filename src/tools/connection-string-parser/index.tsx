import { useMemo, useState } from "react";
import { ToolShell } from "../../components/ToolShell";
import { useToolInput } from "../../hooks/useToolInput";
import type { ToolComponentProps } from "../../lib/tool-types";
import { SAMPLE_CONNECTION } from "./config";
import {
  formatConnectionOutput,
  parseConnectionString,
  rebuildConnectionString,
} from "./format";

export function ConnectionStringParserTool(props: ToolComponentProps) {
  const { input, setInput, clear, history } = useToolInput({
    toolId: "connection-string-parser",
    initialValue: SAMPLE_CONNECTION,
    initialInput: props.initialInput,
    // Connection strings carry passwords; never keep them in recent-input storage.
    enableHistory: false,
  });
  const [revealPassword, setRevealPassword] = useState(false);
  const [editedHost, setEditedHost] = useState<string | null>(null);
  const [editedPort, setEditedPort] = useState<string | null>(null);
  const [editedDatabase, setEditedDatabase] = useState<string | null>(null);

  const parsed = useMemo(() => parseConnectionString(input), [input]);

  const rebuilt = useMemo(() => {
    if (!parsed.fields) return "";
    const fields = {
      ...parsed.fields,
      host: editedHost ?? parsed.fields.host,
      port: editedPort ?? parsed.fields.port,
      database: editedDatabase ?? parsed.fields.database,
    };
    return rebuildConnectionString(fields);
  }, [editedDatabase, editedHost, editedPort, parsed.fields]);

  const output = parsed.fields
    ? formatConnectionOutput(
        {
          ...parsed.fields,
          host: editedHost ?? parsed.fields.host,
          port: editedPort ?? parsed.fields.port,
          database: editedDatabase ?? parsed.fields.database,
        },
        parsed.warnings,
        rebuilt,
        revealPassword,
      )
    : "";

  return (
    <ToolShell
      {...props}
      toolId="connection-string-parser"
      history={history}
      title="Connection String Parser"
      description="Parse, inspect, mask passwords, and rebuild database connection strings."
      input={input}
      output={output}
      error={parsed.error ?? null}
      onInputChange={(value) => {
        setInput(value);
        setEditedHost(null);
        setEditedPort(null);
        setEditedDatabase(null);
      }}
      onClear={clear}
      inputLanguage="plain"
      outputLanguage="plain"
      options={
        <>
          <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={revealPassword}
              onChange={(event) => setRevealPassword(event.target.checked)}
            />
            Reveal password
          </label>
          {parsed.fields && (
            <>
              <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                Host
                <input
                  value={editedHost ?? parsed.fields.host}
                  onChange={(event) => setEditedHost(event.target.value)}
                  className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
                />
              </label>
              <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                Port
                <input
                  value={editedPort ?? parsed.fields.port}
                  onChange={(event) => setEditedPort(event.target.value)}
                  className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
                />
              </label>
              <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                Database
                <input
                  value={editedDatabase ?? parsed.fields.database}
                  onChange={(event) => setEditedDatabase(event.target.value)}
                  className="rounded-md border border-[var(--border)] bg-[var(--bg-input)] px-2 py-1"
                />
              </label>
            </>
          )}
        </>
      }
    />
  );
}
