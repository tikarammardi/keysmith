// TUI settings: line-number mode, language preference, arrow keys, popups,
// vimrc remaps (inline text editor), and progress reset. Esc backs out.

import { Box, Text, useInput, useApp } from 'ink';
import { useEffect, useState } from 'react';
import { parseVimrc } from '../engine/reducer';
import { progress, useProgress, type Settings } from '../store/progress';
import { LANGS } from '../data/documents';
import { C } from './theme';

const LINE_MODES: { id: Settings['lineNumberMode']; label: string }[] = [
  { id: 'none', label: 'off' },
  { id: 'absolute', label: 'absolute' },
  { id: 'relative', label: 'relative' },
  { id: 'hybrid', label: 'hybrid' },
  { id: 'absolute-relative', label: 'absolute + relative' },
];

interface Props {
  onBack: () => void;
}

type Row = 'lineNumbers' | 'langs' | 'arrows' | 'popups' | 'vimrc' | 'reset';

const ROWS: { id: Row; label: string }[] = [
  { id: 'lineNumbers', label: 'Line numbers' },
  { id: 'langs', label: 'Languages' },
  { id: 'arrows', label: 'Arrow keys' },
  { id: 'popups', label: 'Popups' },
  { id: 'vimrc', label: 'Key remaps' },
  { id: 'reset', label: 'Reset progress' },
];

export function SettingsView({ onBack }: Props): React.JSX.Element {
  const { settings } = useProgress();
  const { exit } = useApp();
  const [cursor, setCursor] = useState(0);
  const [editingVimrc, setEditingVimrc] = useState(false);
  const [buffer, setBuffer] = useState(settings.keymapText);
  const [resetArmed, setResetArmed] = useState(false);
  const [justReset, setJustReset] = useState(false);

  useEffect(() => {
    if (!justReset) return;
    const t = setTimeout(() => setJustReset(false), 2500);
    return () => clearTimeout(t);
  }, [justReset]);
  const [editingLangs, setEditingLangs] = useState(false);
  const [langsCursor, setLangsCursor] = useState(0);

  // re-sync buffer when entering edit mode
  useEffect(() => {
    if (editingVimrc) setBuffer(settings.keymapText);
  }, [editingVimrc, settings.keymapText]);

  const set = (patch: Partial<Settings>): void => progress.setSettings(patch);
  const keymap = parseVimrc(buffer);
  const toggleLang = (id: string): void => {
    const next = settings.langs.includes(id)
      ? settings.langs.filter((x) => x !== id)
      : [...settings.langs, id];
    set({ langs: next });
  };

  useInput((input, key) => {
    if (key.ctrl && input === 'k') {
      onBack();
      return;
    }
    if (input === 'q') {
      exit();
      return;
    }
    if (editingLangs) {
      if (key.escape) {
        setEditingLangs(false);
        return;
      }
      if (key.upArrow || input === 'k') {
        setLangsCursor((c) => Math.max(0, c - 1));
        return;
      }
      if (key.downArrow || input === 'j') {
        setLangsCursor((c) => Math.min(LANGS.length - 1, c + 1));
        return;
      }
      if (key.return || input === ' ' || input === 'x') {
        const l = LANGS[langsCursor];
        if (l) toggleLang(l.id);
        return;
      }
      return;
    }
    if (editingVimrc) {
      if (key.escape) {
        setEditingVimrc(false);
        return;
      }
      if (key.return) {
        set({ keymapText: buffer });
        setEditingVimrc(false);
        return;
      }
      if (key.backspace || key.delete) {
        setBuffer((b) => b.slice(0, -1));
        return;
      }
      if (key.tab) {
        setBuffer((b) => `${b}\t`);
        return;
      }
      if (input.length === 1 && !key.ctrl && !key.meta) {
        setBuffer((b) => b + input);
      }
      return;
    }
    if (key.escape) {
      onBack();
      return;
    }
    if (key.upArrow || input === 'k') {
      setCursor((c) => Math.max(0, c - 1));
      return;
    }
    if (key.downArrow || input === 'j') {
      setCursor((c) => Math.min(ROWS.length - 1, c + 1));
      return;
    }
    const row = ROWS[cursor];
    if (key.return || input === 'l' || key.rightArrow || key.leftArrow) {
      if (row?.id === 'lineNumbers') {
        const i = LINE_MODES.findIndex((m) => m.id === settings.lineNumberMode);
        const next = LINE_MODES[(i + (key.leftArrow ? LINE_MODES.length - 1 : 1)) % LINE_MODES.length];
        set({ lineNumberMode: next.id });
      } else if (row?.id === 'langs') {
        setEditingLangs(true);
      } else if (row?.id === 'arrows') {
        set({ arrowKeysEnabled: !settings.arrowKeysEnabled });
      } else if (row?.id === 'popups') {
        set({ popupsEnabled: !settings.popupsEnabled });
      } else if (row?.id === 'vimrc') {
        setEditingVimrc(true);
      } else if (row?.id === 'reset') {
        setResetArmed(true);
      }
      return;
    }
    if (resetArmed && (input === 'y' || input === 'Y')) {
      try {
        progress.resetProgress();
        setJustReset(true);
      } catch {
        // storage refused the write — nothing to surface beyond the row label
      }
      setResetArmed(false);
    }
  });

  const valueFor = (row: Row): string => {
    switch (row) {
      case 'lineNumbers':
        return LINE_MODES.find((m) => m.id === settings.lineNumberMode)?.label ?? settings.lineNumberMode;
      case 'langs':
        return settings.langs.length ? settings.langs.join(', ') : 'everything';
      case 'arrows':
        return settings.arrowKeysEnabled ? 'on' : 'off';
      case 'popups':
        return settings.popupsEnabled ? 'on' : 'off';
      case 'vimrc':
        return `${Object.keys(keymap.normal).length + keymap.insertSequences.length} mappings`;
      case 'reset':
        return justReset ? 'cleared ✓' : resetArmed ? 'type y to confirm' : 'enter to reset';
    }
  };

  return (
    <Box flexDirection="column">
      <Text color={C.fg} bold>
        Settings
      </Text>
      <Text color={C.smoke}>stored locally — nothing leaves this machine</Text>

      {ROWS.map((row, i) => {
        const selected = i === cursor;
        return (
          <Box key={row.id} marginTop={1}>
            <Text color={selected ? C.ink : C.parch} backgroundColor={selected ? C.acc : undefined} bold={selected}>
              {selected ? '> ' : '  '}
              {row.label.padEnd(18)}
            </Text>
            <Text color={row.id === 'reset' && !resetArmed ? C.rust : C.gold}>{valueFor(row.id)}</Text>
          </Box>
        );
      })}

      {editingLangs && (
        <Box flexDirection="column" marginTop={1} borderStyle="round" borderColor={C.edge} paddingX={1}>
          <Text color={C.mut}>challenge text follows your stack — j/k move · enter toggle · esc done</Text>
          {LANGS.map((l, i) => {
            const cur = i === langsCursor;
            const on = settings.langs.includes(l.id);
            return (
              <Text
                key={l.id}
                color={cur ? C.ink : C.parch}
                backgroundColor={cur ? C.acc : undefined}
                bold={cur}
              >
                {cur ? '> ' : '  '}
                {`[${on ? 'x' : ' '}] ${l.label}`}
              </Text>
            );
          })}
        </Box>
      )}

      {editingVimrc && (
        <Box flexDirection="column" marginTop={1} borderStyle="round" borderColor={C.edge} paddingX={1}>
          <Text color={C.mut}>vimrc mappings — enter saves · esc cancels</Text>
          <Text color={C.parch}>
            {buffer}
            <Text inverse> </Text>
          </Text>
          <Text color={C.smoke}>{`parsed: ${Object.entries(keymap.normal).map(([s, t]) => `n:${s}→${t}`).join(' ') || 'none'}`}</Text>
        </Box>
      )}

      <Box marginTop={1}>
        <Text color={C.iron}>
          {editingVimrc
            ? 'type to edit · backspace deletes · enter saves · esc cancels'
            : editingLangs
              ? 'j/k move · enter/space toggle · esc done'
              : 'j/k move · enter change · q quit · esc back'}
        </Text>
      </Box>
    </Box>
  );
}

// commit-136: feat(tui): Editor command-line rendering

// commit-145: feat(tui): SettingsView (themes, languages, reset)

// commit-162: fix(tui): visual-line mode selection rendering

// commit-163: feat(tui): copy/paste via OSC52

// commit-164: fix(tui): resize handling in Playground

// commit-166: fix(tui): streak display off-by-one

// commit-171: feat(tui): daily goal notification

// commit-176: feat(tui): lesson bookmark support

// commit-179: fix(tui): key repeat handling in Editor

// commit-184: fix(tui): settings migration on version change

// commit-135: feat(tui): Editor goal target indicator

// commit-142: feat(tui): SettingsView (themes, languages, reset)

// commit-149: fix(tui): theme switching without flicker

// commit-156: feat(tui): settings keymap editor

// commit-166: feat(tui): search in command palette

// commit-168: feat(tui): daily goal notification

// commit-181: fix(tui): settings migration on version change

// commit-259: fix: split count tokens in LineJumpsAdder

// c134: feat(tui): Editor bug rendering (on_long_lines)

// c142: feat(tui): SettingsView (themes, languages, reset)

// c151: fix(tui): language selection sync with web

// c162: feat(tui): lesson progress sync with web store

// c168: feat(tui): daily goal notification

// c175: feat(tui): practice history view

// c177: feat(tui): custom theme import/export

// c180: feat(tui): practice session summary

// c259: fix: split count tokens in LineJumpsAdder
