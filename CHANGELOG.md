# Changelog

This project follows [Semantic Versioning](https://semver.org/).

## 0.3.0

### Added

- Bars, links and events can be created from the keyboard, through the menus of rows and bars and a button in the table header
- Read-only rows and bars are marked with a lock
- Undo and redo select what changed and bring it into view. A bar saved with new dates is brought into view too
- The label of a long bar stays visible while its start is scrolled out of view
- Type definitions for CommonJS with `module: "node16"`
- `"use client"` on the components, so they can be used from React Server Components. The date and diff functions still work on the server
- Labels: `linkFrom`, `unlink`, `locked`, `errorDate`, `errorLinkType`, `errorReadOnly`, `errorDeleteLocked`, `errorGone`, `hintLinkFrom`, `outsidePeriod`

### Changed

- Without `startDate`, the period starts one month earlier, so the first bar can be dragged back
- The "+" between rows adds the row right there. Just below an open parent, it becomes the first child
- Duplicating a read-only row or bar makes an editable one
- Returning the previous data from `onBeforeChange` cancels the change
- When the selected item is hidden, by closing its parent or hiding bars, the nearest visible row is treated as selected

### Fixed

- A change the host did not apply came back with undo and redo
- <kbd>Delete</kbd> removed a selected bar that was not on screen
- Text being typed in the table was lost when its row was scrolled away
- Closing the editor of a custom column without a change reported a change
- With `allowOverlap={false}`, bars that already overlapped could not be renamed or recolored
- Saving a bar or event deleted in the meantime brought it back
- Moving rows dropped tasks with a duplicate `id` from the data
- Several refusals gave no reason: dropping on a read-only row, deleting a row with read-only items, unavailable link types
- An empty date was reported as a wrong order of dates
- Repeated notices disappeared early
- Link mode did not work when `linkTypes` had only types that begin at the start of a bar
- `onBeforeChange` returning `null` caused an error
- A `barHeight` greater than `rowHeight` made bars overflow the row

## 0.2.0

Rewritten from the ground up. The data keeps its shape except for link types.

### Changed

- Link types are `"FS"`, `"SS"`, `"FF"` and `"SF"` instead of `"finish-to-start"` and so on
- `canMoveTask(task, parent)` replaces `taskMoveScope`
- The label `daysOne` is now `oneDay`, and the type `GanttDataDiff` is now `GanttDiff`
- `diffGanttData` reports the row order as `tasks.order` instead of `tasks.reordered`
- A row with overlapping bars grows taller. Bars are no longer squeezed into `rowHeight`
- Default column widths are 28 / 44 / 40 px for day / week / month
- CSS variables also work on `:root` and on parent elements. The styles now need `light-dark()`: Chrome 123, Edge 123, Firefox 120, Safari 17.5 or later

### Added

- `change.diff` has what changed, ready to send to a server
- `features` accept functions, to decide per row or bar
- `onBeforeChange` can return a string, shown as the reason for a refusal
- `columnsPerWeek` and `today`
- `end` of a bar can be omitted for a single day
- `--vox-bar-color` and `--vox-bar-text` for single bars
- `createElement` from the standalone build

### Removed

- The data functions other than `diffGanttData` (`addTask`, `updateBar` and so on). Update the arrays directly

## 0.1.0

First release.
