import { useState, type FormEvent } from "react";

import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import { useAgentWorkspace } from "./AgentWorkspaceProvider";

export function AgentTemplateDialog({
  onClose,
  text,
}: {
  onClose(): void;
  text: V2Copy;
}) {
  const { actions } = useAgentWorkspace();
  const [name, setName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [executable, setExecutable] = useState("");
  const [argumentsText, setArgumentsText] = useState("");
  const [capabilities, setCapabilities] = useState("review");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || !displayName.trim() || !executable.trim()) return;
    setSaving(true);
    setError("");
    try {
      await actions.addAgent(
        {
          name: name.trim(),
          description: "",
          executable: executable.trim(),
          arguments: splitLines(argumentsText),
          capabilities: splitValues(capabilities),
        },
        displayName.trim(),
      );
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setSaving(false);
    }
  }

  return (
    <Dialog title={text.agent.addAgent} onClose={onClose} className="max-w-lg">
      <form
        className="w-full"
        onSubmit={submit}
      >
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label={text.agent.templateName} onChange={setName} value={name} />
          <Field label={text.agent.displayName} onChange={setDisplayName} value={displayName} />
          <div className="sm:col-span-2">
            <Field label={text.agent.executable} mono onChange={setExecutable} value={executable} />
          </div>
          <Field
            label={text.agent.arguments}
            mono
            onChange={setArgumentsText}
            value={argumentsText}
          />
          <Field
            label={text.agent.capabilities}
            onChange={setCapabilities}
            placeholder="review, summarize"
            value={capabilities}
          />
        </div>
        {error ? <p className="mt-3 text-xs text-danger">{error}</p> : null}
        <div className="mt-5 flex justify-end gap-2">
          <Button disabled={saving} onClick={onClose} variant="ghost">
            {text.agent.cancel}
          </Button>
          <Button disabled={saving || !name.trim() || !displayName.trim() || !executable.trim()} type="submit">
            {text.agent.save}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function Field({
  label,
  mono,
  onChange,
  placeholder,
  value,
}: {
  label: string;
  mono?: boolean;
  onChange(value: string): void;
  placeholder?: string;
  value: string;
}) {
  return (
    <label className="block text-xs text-muted-foreground">
      <span>{label}</span>
      <input
        className={"workbench-input mt-1 " + (mono ? "font-mono" : "")}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        value={value}
      />
    </label>
  );
}

function splitLines(value: string) {
  return value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
}

function splitValues(value: string) {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}
