# Changelog

This project follows [Semantic Versioning](https://semver.org/).

## 0.4.0

### Added

- <kbd>Shift</kbd>+<kbd>Enter</kbd> adds a row below, also while naming a row
- The menu of a link changes its type, reported as `link.update`
- `features` functions also receive `link` and `event`. When pasting, `barCopy` receives the copied bar and the row it goes to
- <kbd>Esc</kbd> returns to select mode when nothing is selected
- Bars open their editor on double-click in every mode
- Undo keys work right after pressing a toolbar button
- Dragging a narrow bar shows its dates above it. Dates in the table show the year in a tooltip
- Screen readers get the names of colors and the table header
- Labels: `insertHere`, `barsHidden`, `changeLinkType`, `linkFS`, `linkSS`, `linkFF`, `linkSF`, and `colorBlue`, `colorGreen`, `colorYellow`, `colorRed`, `colorPurple`, `colorOrange`, `colorTeal`, `colorGray`

### Changed

- Firefox 125 or later is required. 0.3.0 already needed it, but the documentation said 120
- <kbd>Esc</kbd> while naming a row just added removes that row. Adding and naming are undone in one step
- In the bar editor, moving the start past the end moves the end too
- Green, red and teal in `DEFAULT_COLORS` are darker, and text on orange is dark, so that text is easier to read
- Table columns that do not fit are hidden instead of being cut off
- Scrolling past the top or bottom of the chart scrolls the page
- A row cannot be deleted if `features.barDelete` refuses one of its bars
- “⋮” appears only on rows whose menu may have items
- When several bars have the same `id`, only the first is drawn
- When the data spans more than 100 years, the automatic period leaves out dates more than 50 years from today
- Undo still works when `data` is a new object holding the same arrays

### Fixed

Bars and links

- The dots of neighboring bars covered their edges
- Scrolling during a drag put the bar in the wrong place
- A bar could be resized from a side that continues outside the period
- Bars could be added while bars were hidden, or on top of the last bar of the row
- Right-clicking the delete button of a selected link opened another menu

Reasons and notices

- No reason was given for dragging something read-only, or for placing something outside the period
- The reason for refusing a name disappeared when clicking elsewhere
- `onNotice` was called twice for a reason from `onBeforeChange`
- `onCollapsedChange` was called when nothing changed

Editing

- The editors could save after editing had been turned off, or move a bar to a read-only row
- An `onBeforeChange` that returned something other than data, such as a promise, broke the chart. It now cancels the change
- Undo reached back 99 steps instead of 100

Display

- The initial date was ignored when the chart was created in a hidden element
- The table could not be resized while text on the page was selected, such as after double-clicking the empty area below the rows
- Full screen did not fill the window inside an element with `transform`
- The menu opened from the keyboard was misplaced when the selected item was off screen
- <kbd>Alt</kbd>+<kbd>←</kbd> with nothing selected left the page
- Events in the same column were not in date order
- A `locale` such as `"ja_JP"` caused an error

Packaging

- Standalone build: methods called one after another saw old data, and `setOptions` after `destroy` caused an error
- Menu items did not work inside a shadow root
- The types of `styles.css` failed in CommonJS with `module: "node16"`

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
