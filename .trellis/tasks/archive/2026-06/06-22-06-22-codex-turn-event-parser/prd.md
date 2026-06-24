# Turn Event Prompt Trace

## Goal
Structure each Session Turn so the workspace can distinguish user input, injected context, prompt-like instructions, agent response, tool execution, file impact, risk/test/commit insight, and auditable reasoning summary without exposing hidden chain-of-thought.

## Requirements
- Preserve existing Session/Turn loading behavior and legacy transcript compatibility.
- Keep fast/shell loading lightweight by returning event counts instead of long event text.
- Load full event text only through deep Turn detail.
- Redact sensitive transcript content and never expose hidden reasoning chains.
- Surface Prompt Trace in Turn details and AI Insight.

## Verification
See task notes for executed commands.
