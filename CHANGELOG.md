# Changelog

This project follows [Semantic Versioning](https://semver.org/).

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
