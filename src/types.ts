import type { ComponentType, CSSProperties, KeyboardEvent, ReactNode, Ref } from "react"

/** 日付。"YYYY-MM-DD" 形式の文字列（時刻・時差を持たない）。 */
export type DateString = string

// ---------------------------------------------------------------------------
// データ
// ---------------------------------------------------------------------------

/** ホストが自由に使える付加情報。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type CustomData = Record<string, any>

/** 行（作業項目）。parentId で何階層でも入れ子にできる。並び順は配列の順。 */
export type GanttTask = {
    id: string
    name: string
    parentId?: string | null
    /** この行のバーの既定色。 */
    color?: string
    /** この行と、この行のバーを編集させない。 */
    readOnly?: boolean
    className?: string
    data?: CustomData
}

/** 期間を表すバー。1 行に何本でも置ける。 */
export type GanttBar = {
    id: string
    taskId: string
    /** 開始日（この日を含む）。 */
    start: DateString
    /** 終了日（この日を含む）。 */
    end: DateString
    /** バーの中の文字。省略時は期間を出す。 */
    label?: string
    /** バーの上に出す短い補足。 */
    note?: string
    color?: string
    /** 塗り（既定）または破線の枠。 */
    variant?: "solid" | "dashed"
    /** 進捗（0〜100）。 */
    progress?: number
    /** ひし形の印にする。位置は start で決まる。 */
    milestone?: boolean
    readOnly?: boolean
    className?: string
    data?: CustomData
}

export type GanttLinkType =
    "finish-to-start" | "start-to-start" | "finish-to-finish" | "start-to-finish"

/** バーとバーの依存関係（矢印）。from / to はバーの id。 */
export type GanttLink = {
    id: string
    from: string
    to: string
    /** 既定は "finish-to-start"。 */
    type?: GanttLinkType
    color?: string
    className?: string
    data?: CustomData
}

/** 日付見出しの下に出す行事。 */
export type GanttEvent = {
    id: string
    date: DateString
    title: string
    color?: string
    className?: string
    data?: CustomData
}

export type GanttData = {
    tasks: GanttTask[]
    bars: GanttBar[]
    links?: GanttLink[]
    /** 渡すと（空配列でも）行事の行を表示する。 */
    events?: GanttEvent[]
}

/** 表示専用の目安の枠。バーの後ろに破線で描く。 */
export type GanttGuide = {
    id?: string
    taskId: string
    start: DateString
    end: DateString
    label?: string
    color?: string
    className?: string
}

export type GanttHoliday = DateString | { date: DateString; name?: string }

// ---------------------------------------------------------------------------
// 変更の通知
// ---------------------------------------------------------------------------

export type GanttChangeType =
    | "task.add"
    | "task.update"
    | "task.move"
    | "task.duplicate"
    | "task.delete"
    | "bar.add"
    | "bar.update"
    | "bar.delete"
    | "link.add"
    | "link.delete"
    | "event.add"
    | "event.update"
    | "event.delete"
    | "undo"
    | "redo"

export type GanttChange = {
    type: GanttChangeType
    /** 対象の id（undo / redo では無い）。 */
    id?: string
    /** 変更前のデータ。diffGanttData(previous, next) で差分を取り出せる。 */
    previous: GanttData
}

export type EntityDiff<T> = { added: T[]; updated: T[]; removed: T[] }

export type GanttDataDiff = {
    tasks: EntityDiff<GanttTask> & {
        /** 残っている行の並び順が変わったか。 */
        reordered: boolean
    }
    bars: EntityDiff<GanttBar>
    links: EntityDiff<GanttLink>
    events: EntityDiff<GanttEvent>
}

// ---------------------------------------------------------------------------
// 表示と操作
// ---------------------------------------------------------------------------

export type GanttScale = "day" | "week" | "month"

/**
 * 操作モード。
 * - select: 通常。移動・伸縮・矢印・コピー（Ctrl+ドラッグ）がすべて使える
 * - link: バーのどこからドラッグしても矢印を引く
 * - copy: ドラッグでコピー。選んだバーを空きマスのダブルクリックで続けて貼れる
 */
export type GanttMode = "select" | "link" | "copy"

export type GanttSelection = { type: "task" | "bar" | "link"; id: string } | null

export type GanttFeatures = {
    taskAdd: boolean
    taskEdit: boolean
    taskMove: boolean
    taskDuplicate: boolean
    taskDelete: boolean
    barCreate: boolean
    barEdit: boolean
    barMove: boolean
    /** ドラッグで別の行へ移せるようにする。既定 false。 */
    barMoveRow: boolean
    barResize: boolean
    barCopy: boolean
    barDelete: boolean
    linkCreate: boolean
    linkDelete: boolean
    eventEdit: boolean
    undo: boolean
}

export type ToolbarItem =
    "scale" | "mode" | "today" | "undo" | "collapse" | "addTask" | "bars" | "fullscreen"

export type BuiltInColumnId = "name" | "start" | "end" | "duration" | "progress"

export type ColumnContext = {
    task: GanttTask
    depth: number
    /** この行のバー。 */
    bars: GanttBar[]
    /** この行（バーが無ければ子孫）の期間。どちらにも無ければ null。 */
    start: DateString | null
    end: DateString | null
    hasChildren: boolean
}

/** 左の表の列。組み込みの id を使うと、書いた項目だけを上書きできる。 */
export type GanttColumn = {
    // `string & {}` にすると、組み込みの id が入力補完に出る。

    id: BuiltInColumnId | (string & {})
    header?: ReactNode
    width?: number
    align?: "left" | "center" | "right"
    value?: (ctx: ColumnContext) => string | number | null | undefined
    /** 表示を丸ごと差し替える。 */
    render?: (ctx: ColumnContext) => ReactNode
    /**
     * 渡すと、ダブルクリックで編集できるようになる。
     * 行に反映する差分を返す。文字列を返すと、それを理由として入力を受け付けない。
     */
    parse?: (text: string, ctx: ColumnContext) => Partial<GanttTask> | string
}

export type GanttMenuItem =
    | {
          id: string
          label: string
          onSelect: () => void
          danger?: boolean
          disabled?: boolean
          /** 右端に出すキー操作の案内。 */
          shortcut?: string
      }
    | { id: string; separator: true }

export type GanttMenuTarget =
    | { type: "task"; task: GanttTask }
    | { type: "bar"; bar: GanttBar; task: GanttTask }
    | { type: "link"; link: GanttLink }
    | { type: "cell"; task: GanttTask; date: DateString }

export type BarContentProps = { bar: GanttBar; task: GanttTask; label: string }

export type BarEditorProps = {
    bar: GanttBar
    task: GanttTask
    isNew: boolean
    /** 保存する。受け付けられなければ理由の文字列、受け付けたら null を返す。 */
    onSave: (bar: GanttBar) => string | null
    /** 削除できないときは undefined。 */
    onDelete?: () => void
    onClose: () => void
}

export type EventEditorProps = {
    event: GanttEvent
    isNew: boolean
    onSave: (event: GanttEvent) => string | null
    onDelete?: () => void
    onClose: () => void
}

export type GanttComponents = {
    /** バーの中身。 */
    BarContent?: ComponentType<BarContentProps>
    /** バーの編集画面。null なら出さず、空きマスの操作ではそのままバーを足す。 */
    BarEditor?: ComponentType<BarEditorProps> | null
    /** 行事の編集画面。null なら出さない。 */
    EventEditor?: ComponentType<EventEditorProps> | null
}

export type GanttLabels = {
    chart: string
    taskList: string
    timeline: string
    columnName: string
    columnStart: string
    columnEnd: string
    columnDuration: string
    columnProgress: string
    events: string
    newTask: string
    /** 複製した行の名前。{name} が元の名前になる。 */
    copyOf: string
    /** 日数。{count} が数になる。 */
    days: string
    /** 1 日のとき。 */
    daysOne: string
    empty: string

    scaleGroup: string
    scaleDay: string
    scaleWeek: string
    scaleMonth: string
    modeGroup: string
    modeSelect: string
    modeLink: string
    modeCopy: string
    today: string
    undo: string
    redo: string
    expandAll: string
    collapseAll: string
    expand: string
    collapse: string
    showBars: string
    fullscreen: string

    menu: string
    addTask: string
    addChild: string
    insertBelow: string
    rename: string
    duplicate: string
    moveUp: string
    moveDown: string
    indent: string
    outdent: string
    dragToMove: string
    delete: string
    edit: string
    copy: string
    paste: string
    addBar: string
    addEvent: string

    barEditorNew: string
    barEditorEdit: string
    eventEditorNew: string
    eventEditorEdit: string
    fieldStart: string
    fieldEnd: string
    fieldDate: string
    fieldLabel: string
    fieldNote: string
    fieldTitle: string
    fieldColor: string
    fieldVariant: string
    fieldProgress: string
    fieldMilestone: string
    variantSolid: string
    variantDashed: string
    defaultColor: string
    save: string
    add: string
    cancel: string
    close: string

    confirmDelete: string
    /** {name} が行の名前になる。 */
    confirmDeleteTask: string
    errorDates: string
    errorOverlap: string
    errorLinkExists: string
    errorLinkCycle: string
    errorRequired: string
    copied: string
    hintLink: string
    hintCopy: string
    splitter: string
}

/** ref で受け取れる操作。 */
export type VoxGanttHandle = {
    getData: () => GanttData
    undo: () => void
    redo: () => void
    scrollToDate: (date: DateString) => void
    scrollToToday: () => void
    /** 行を見える位置に出す（たたまれた親は開く）。 */
    scrollToTask: (taskId: string) => void
    scrollToBar: (barId: string) => void
    select: (selection: GanttSelection) => void
    /** バーの編集画面を開く。 */
    openBarEditor: (barId: string) => void
    expandAll: () => void
    collapseAll: () => void
}

export type VoxGanttProps = {
    ref?: Ref<VoxGanttHandle>

    // --- データ ---
    /** 表示するデータ。onChange で受け取った値を戻す（controlled）。 */
    data?: GanttData
    /** data を渡さないときの初期データ（uncontrolled）。 */
    defaultData?: GanttData
    /** 操作の結果、新しいデータができたとき。 */
    onChange?: (next: GanttData, change: GanttChange) => void
    /** 反映の直前。false で取り消し、データを返すと差し替え。undo / redo では呼ばれない。 */
    onBeforeChange?: (next: GanttData, change: GanttChange) => GanttData | boolean | void
    /** 表示専用の目安の枠。 */
    guides?: GanttGuide[]
    /** 新しく作るものの id。既定は UUID。 */
    createId?: (kind: "task" | "bar" | "link" | "event") => string

    // --- 期間と目盛り ---
    /** 表示する期間。省略した側はデータから決める。 */
    startDate?: DateString
    endDate?: DateString
    /** 最初に表示する日。既定は今日（期間外なら先頭）。 */
    initialDate?: DateString
    scale?: GanttScale
    defaultScale?: GanttScale
    onScaleChange?: (scale: GanttScale) => void
    /** 週の始まり（0 = 日曜）。既定 1。 */
    weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6
    /** 月表示で 1 か月を何列に分けるか。既定 4（1・8・15・22 日始まり）。 */
    columnsPerMonth?: 1 | 2 | 4
    /** 1 列の幅(px)。目盛りごとに変えたいときは表で渡す。 */
    columnWidth?: number | Partial<Record<GanttScale, number>>
    /** ドラッグの刻み。既定 "day"。"column" は目盛りの列に合わせる。 */
    snap?: "day" | "column"
    holidays?: GanttHoliday[]
    /** 色を付ける曜日。既定 [0, 6]。 */
    weekend?: number[]
    /** その行だけの休み。日表示で、該当するマスに色を付ける。 */
    isTaskDayOff?: (date: DateString, task: GanttTask) => boolean
    /** 今日の線。既定 true。 */
    showToday?: boolean

    // --- 見た目 ---
    /** 左の表の列。既定 ["name", "start", "end"]。 */
    columns?: (BuiltInColumnId | GanttColumn)[]
    /** 左の表の最初の幅(px)。既定は列幅の合計。境目のドラッグで変えられる。 */
    tableWidth?: number
    /** 既定 36。 */
    rowHeight?: number
    /** 既定 20。 */
    barHeight?: number
    /** バーの無い親の行に、子孫全体の期間を示す線を出す。既定 true。 */
    showSummary?: boolean
    /** false でバーと矢印を隠す（目安の枠は残る）。 */
    showBars?: boolean
    defaultShowBars?: boolean
    onShowBarsChange?: (show: boolean) => void
    /** バーの中の文字。既定は label、無ければ期間。 */
    barLabel?: (bar: GanttBar, task: GanttTask) => string
    /** 編集画面で選べる色。 */
    colors?: string[]
    /** 既定 "system"（OS に合わせる）。 */
    theme?: "light" | "dark" | "system"
    /** 日付の書式と文言の言語。"ja" で始まれば日本語、ほかは英語。既定 "en"。 */
    locale?: string
    labels?: Partial<GanttLabels>
    /** false で隠す。配列で出すものと順番を選べる。 */
    toolbar?: boolean | ToolbarItem[]
    /** ツールバーの右端に足す部品。 */
    toolbarExtra?: ReactNode
    /** 下端の状態表示。既定 true。 */
    statusBar?: boolean
    components?: GanttComponents
    className?: string
    style?: CSSProperties

    // --- 操作 ---
    readOnly?: boolean
    /** 操作ごとの可否。 */
    features?: Partial<GanttFeatures>
    mode?: GanttMode
    defaultMode?: GanttMode
    onModeChange?: (mode: GanttMode) => void
    /** false で、同じ行の重なる期間を受け付けない。既定 true（重なりは段に分けて描く）。 */
    allowOverlap?: boolean
    /** 引ける矢印の種類。既定は finish-to-start / start-to-start / finish-to-finish。 */
    linkTypes?: GanttLinkType[]
    /** 行を移せる範囲。"siblings" は同じ親の中だけ。既定 "any"。 */
    taskMoveScope?: "any" | "siblings"
    /** 削除の前に確認するもの。既定 "task"。 */
    confirmDelete?: "always" | "task" | "never"
    /** 確認の出し方を差し替える。 */
    confirm?: (message: string) => boolean | Promise<boolean>
    /** 右クリックメニューの項目を足す・減らす。空配列を返すと出さない。 */
    menuItems?: (target: GanttMenuTarget, defaults: GanttMenuItem[]) => GanttMenuItem[]

    // --- 状態と通知 ---
    collapsedIds?: string[]
    defaultCollapsedIds?: string[]
    onCollapsedChange?: (ids: string[]) => void
    selection?: GanttSelection
    defaultSelection?: GanttSelection
    onSelectionChange?: (selection: GanttSelection) => void
    onTaskClick?: (task: GanttTask) => void
    onBarClick?: (bar: GanttBar) => void
    onEventClick?: (event: GanttEvent) => void
    /** 操作を受け付けなかった理由など。状態表示にも出る。 */
    onNotice?: (message: string) => void
    /** 既定のキー操作の前。preventDefault() で既定の動作を止める。 */
    onKeyDown?: (e: KeyboardEvent) => void
}
