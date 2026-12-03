// SPDX-License-Identifier: GPL-3.0-or-later
/** Reexportación compatible hacia `./activity` (Spec 023 §2.3). */

export {
  flushPendingWork,
  isActivityBusy,
  isAudioBusy,
  registerBeforeReloadFlush,
  resetActivityForTests,
  setActivityBusy,
  setAudioBusy,
  whenAudioIdle,
  whenIdle,
  type ActivityKind,
  type ReloadFlushFn,
} from './activity';
