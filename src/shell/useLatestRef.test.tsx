// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act, useEffect, type RefObject } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useLatestRef } from './useLatestRef';

let container: HTMLDivElement;
let root: Root;
let lastRef: RefObject<number> | null = null;
let seenInEffect: number[] = [];

function Probe({ value }: { value: number }) {
  const ref = useLatestRef(value);
  useEffect(() => {
    lastRef = ref;
    seenInEffect.push(ref.current);
  }, [value, ref]);
  return null;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  root = createRoot(container);
  lastRef = null;
  seenInEffect = [];
});

afterEach(() => {
  act(() => root.unmount());
});

describe('useLatestRef', () => {
  it('arranca con el valor inicial', () => {
    act(() => root.render(<Probe value={3} />));
    expect(lastRef?.current).toBe(3);
  });

  it('conserva la misma ref y la actualiza en cada render confirmado', () => {
    act(() => root.render(<Probe value={1} />));
    const first = lastRef;
    act(() => root.render(<Probe value={2} />));
    expect(lastRef).toBe(first);
    expect(first?.current).toBe(2);
  });

  it('los efectos pasivos del mismo render ya leen el valor nuevo', () => {
    act(() => root.render(<Probe value={1} />));
    act(() => root.render(<Probe value={2} />));
    expect(seenInEffect).toEqual([1, 2]);
  });
});
