// SPDX-License-Identifier: GPL-3.0-or-later
import { writeTestTones } from './fixtures/audio';

/** Genera los `.wav` del micrófono simulado antes de lanzar los navegadores (Spec 028 §2.3). */
export default function globalSetup(): void {
  writeTestTones();
}
