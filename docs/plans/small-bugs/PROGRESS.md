# Small bug fixes progress

Format: `SNN status | files N | focused result | suite result | types result | gap …`

S01 done | files 6 | focused 331 pass | suite 2166 pass | types pass | gap device: uiautomator node size/NAF, TalkBack "Encrypt backups, switch, off", toggle opens form, Reminder rows unchanged. Queue fit: named code where exec.md says, nothing moved.
D1 S01: docs/brand-voice-inventory.json gains src/ui/SwitchRow.tsx (operation-consent-error); brand-voice test requires it, not on Files list.
D2 S01: ReminderSection leaves the raw-interactive allowlist (no raw element left); comments say "issue 126", since "#126" trips the hex check.
D3 S01: Encrypt label now uses the shared row style (flex 1, lineHeight 21); inner Switch also gets disabled for a dimmed look while busy.
