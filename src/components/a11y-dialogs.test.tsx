// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getFactoryExamples } from '../core/tabs/factory-examples';
import { KeyboardShortcutsModal } from './KeyboardShortcutsModal';
import { TuningEditor } from './TuningEditor';
import { BendEditorModal } from './tabs/BendEditorModal';
import { DiffViewer } from './tabs/DiffViewer';
import { ExportScorePanel } from './tabs/ExportScorePanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function FocusTrapHarness({
  renderDialog,
}: {
  renderDialog: (onClose: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        type="button"
        data-testid="open-trigger"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        Abrir diálogo
      </button>
      {open && renderDialog(() => setOpen(false))}
    </div>
  );
}

function focusableInside(dialog: Element): HTMLElement[] {
  return [
    ...dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    ),
  ];
}

function assertDialogBehavior(renderDialog: (onClose: () => void) => React.ReactNode): void {
  act(() => {
    root.render(<FocusTrapHarness renderDialog={renderDialog} />);
  });

  const trigger = container.querySelector('[data-testid="open-trigger"]') as HTMLButtonElement;
  act(() => {
    trigger.focus();
    trigger.click();
  });

  const dialog = document.body.querySelector('[role="dialog"][aria-modal="true"]') as HTMLElement | null;
  expect(dialog).not.toBeNull();

  // Al abrir, el foco debe haber entrado en el diálogo
  expect(dialog!.contains(document.activeElement)).toBe(true);

  const focusables = focusableInside(dialog!);
  expect(focusables.length).toBeGreaterThanOrEqual(2);

  // Tab en el último elemento vuelve al primero
  const first = focusables[0]!;
  const last = focusables[focusables.length - 1]!;
  act(() => {
    last.focus();
    dialog!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
  });
  expect(document.activeElement).toBe(first);

  // Shift+Tab en el primero vuelve al último
  act(() => {
    first.focus();
    dialog!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })
    );
  });
  expect(document.activeElement).toBe(last);

  // Esc cierra el diálogo y devuelve el foco al disparador
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  });
  expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  expect(document.activeElement).toBe(trigger);
}

describe('Diálogos accesibles: trampa de foco, Esc y retorno al disparador (Spec 024 §2.6)', () => {
  const sampleDoc = getFactoryExamples()[0]!;

  it('TuningEditor atrapa foco, cierra con Esc y devuelve foco al botón disparador', () => {
    assertDialogBehavior((onClose) => (
      <TuningEditor
        mode="create"
        initialInstrument="guitar6"
        families={['guitar', 'bass']}
        customTunings={[]}
        a4Hz={440}
        onSave={() => {}}
        onCancel={onClose}
      />
    ));
  });

  it('BendEditorModal atrapa foco, cierra con Esc y devuelve foco al botón disparador', () => {
    assertDialogBehavior((onClose) => (
      <BendEditorModal
        title="Curva Bend de Nota"
        initialPoints={[]}
        onApply={onClose}
        onClose={onClose}
      />
    ));
  });

  it('ExportScorePanel atrapa foco, cierra con Esc y devuelve foco al botón disparador', () => {
    assertDialogBehavior((onClose) => (
      <ExportScorePanel doc={sampleDoc} activeTrackIndex={0} onClose={onClose} />
    ));
  });

  it('DiffViewer atrapa foco, cierra con Esc y devuelve foco al botón disparador', () => {
    assertDialogBehavior((onClose) => (
      <DiffViewer
        currentDoc={sampleDoc}
        revisions={[]}
        onSaveSnapshot={async () => {}}
        onDeleteRevision={async () => {}}
        onRestoreRevision={() => {}}
        onClose={onClose}
      />
    ));
  });

  it('DiffViewer pregunta antes de borrar una versión (auditoría U7)', () => {
    const deleted: string[] = [];
    act(() =>
      root.render(
        <DiffViewer
          currentDoc={sampleDoc}
          revisions={[
            { id: 'r1', docId: sampleDoc.id, label: 'Versión 1', createdAt: '2026-12-24T10:00:00Z', document: sampleDoc },
          ]}
          onSaveSnapshot={async () => {}}
          onDeleteRevision={async (id) => {
            deleted.push(id);
          }}
          onRestoreRevision={() => {}}
        />
      )
    );
    const click = (text: string) =>
      act(() =>
        [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!.click()
      );
    click('Borrar');
    click('No borrar');
    expect(deleted).toEqual([]);
    click('Borrar');
    click('Borrar versión');
    expect(deleted).toEqual(['r1']);
  });

  it('KeyboardShortcutsModal atrapa foco, cierra con Esc y devuelve foco al botón disparador', () => {
    assertDialogBehavior((onClose) => (
      <KeyboardShortcutsModal route={{ section: 'tabs', subRoute: 'practice' }} onClose={onClose} />
    ));
  });
});
