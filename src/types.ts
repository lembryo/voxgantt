import type { ComponentType, CSSProperties, KeyboardEvent, ReactNode, Ref } from "react"

// ---------------------------------------------------------------------------
// データ
// ---------------------------------------------------------------------------

/** 日付。"YYYY-MM-DD" の文字列（時刻と時差を持たない）。 */
export type DateString = string

/** アプリが自由に使える付加情報。voxgantt は中を見ない。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type CustomData = Record<string, any>

/** 行（作業項目）。並び順は配列の順。 */
export type GanttTask = {
    id: string
    name: string
    /** 親の行の id。何段でも入れ子にできる。 */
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
    /** 終了日（この日を含む）。省略すると開始日の 1 日だけ。 */
    end?: DateString
    /** バーの中の文字。省略すると期間を出す。 */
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

/** 矢印の種類。F は終了、S は開始。"FS" は「終わったら始まる」。 */
export type GanttLinkType = "FS" | "SS" | "FF" | "SF"

/** バーからバーへの矢印（依存関係）。from / to はバーの id。 */
export type GanttLink = {
    id: string
    from: string
    to: string
    /** 既定は "FS"。 */
    type?: GanttLinkType
    color?: string
    className?: string
    data?: CustomData
}

/** 日付の見出しの下に出すイベント。 */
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
    /** 渡すと（空の配列でも）イベントの行が出る。 */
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

export type GanttEntityKind = "task" | "bar" | "link" | "event"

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
    | "link.update"
    | "link.delete"
    | "event.add"
    | "event.update"
    | "event.delete"
    | "undo"
    | "redo"

export type EntityDiff<T> = { added: T[]; updated: T[]; removed: T[] }

/** 2 つのデータの差。サーバーへ変わった分だけ送るときに使う。 */
export type GanttDiff = {
    tasks: EntityDiff<GanttTask> & {
        /** 並びが変わったときの、すべての行の id。追加分を末尾に足すだけで済むときは null。 */
        order: string[] | null
    }
    bars: EntityDiff<GanttBar>
    links: EntityDiff<GanttLink>
    events: EntityDiff<GanttEvent>
}

export type GanttChange = {
    type: GanttChangeType
    /** 対象の id（undo / redo には無い）。 */
    id?: string
    previous: GanttData
    /** previous からの差。読んだときに計算する。 */
    readonly diff: GanttDiff
}

// ---------------------------------------------------------------------------
// 表示と操作
// ---------------------------------------------------------------------------

export type GanttScale = "day" | "week" | "month"

/**
 * 操作モード。
 * - select: 通常。移動・伸縮・矢印・コピー（Ctrl+ドラッグ）がすべて使える
 * - link: バーのどこからドラッグしても矢印を引く
 * - copy: 選んだバーを、空きマスのダブルクリックで続けて貼る。ドラッグでもコピーになる
 */
export type GanttMode = "select" | "link" | "copy"

export type GanttSelection = { type: "task" | "bar" | "link"; id: string } | null

/**
 * 操作の対象。新しく作るときなど、対象がまだ無いものは undefined。
 * - taskAdd の task は、足す先の親（最上位なら undefined）
 * - 貼り付けのときの barCopy は、bar がコピー元、task が貼る先の行
 * - 矢印の操作の bar と task は、出発側のもの
 */
export type GanttFeatureTarget = {
    task?: GanttTask
    bar?: GanttBar
    link?: GanttLink
    event?: GanttEvent
}

/** 操作ごとの可否。関数にすると、対象ごとに決められる。 */
export type GanttFeature = boolean | ((target: GanttFeatureTarget) => boolean)

export type GanttFeatureName =
    | "taskAdd"
    | "taskEdit"
    | "taskMove"
    | "taskDuplicate"
    | "taskDelete"
    | "barCreate"
    | "barEdit"
    | "barMove"
    /** ドラッグで別の行へ移す。これだけは既定で false。 */
    | "barMoveRow"
    | "barResize"
    | "barCopy"
    | "barDelete"
    | "linkCreate"
    | "linkDelete"
    | "eventEdit"
    | "undo"

export type GanttFeatures = Partial<Record<GanttFeatureName, GanttFeature>>

export type ToolbarItem =
    "scale" | "mode" | "today" | "undo" | "collapse" | "addTask" | "bars" | "fullscreen"

export type BuiltInColumnId = "name" | "start" | "end" | "duration" | "progress"

export type ColumnContext = {
    task: GanttTask
    /** 0 が最上位。 */
    depth: number
    hasChildren: boolean
    /** この行のバー。 */
    bars: GanttBar[]
    /** この行のバーの期間。バーが無ければ子孫の期間。どちらも無ければ null。 */
    start: DateString | null
    end: DateString | null
}

/** 左の表の列。組み込みの id を使うと、書いた項目だけを上書きできる。 */
export type GanttColumn = {
    // `string & {}` は、組み込みの id を入力補完に出すための書き方。
    id: BuiltInColumnId | (string & {})
    header?: ReactNode
    width?: number
    align?: "left" | "center" | "right"
    /** 表示する値。編集するときの最初の文字にもなる。 */
    value?: (ctx: ColumnContext) => string | number | null | undefined
    /** 表示を丸ごと差し替える。 */
    render?: (ctx: ColumnContext) => ReactNode
    /**
     * 渡すと、ダブルクリックで編集できる。行に反映する差分を返す。
     * 文字列を返すと、それを理由として入力を受け付けない。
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
          /** 右端に出すキー操作の案内。表示だけで、キーは割り当てない。 */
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
    /** 保存する。受け付けられなければ理由、受け付けたら null を返す。閉じるのは呼び出し側。 */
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

/** 画面の部品の差し替え。 */
export type GanttComponents = {
    /** バーの中身。 */
    BarContent?: ComponentType<BarContentProps>
    /** バーの編集画面。null なら出さず、空きマスの操作でそのままバーを足す。 */
    BarEditor?: ComponentType<BarEditorProps> | null
    /** イベントの編集画面。null なら出さない。 */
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
    oneDay: string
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
    /** 行と行の間の「＋」。 */
    insertHere: string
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
    /** バーのメニューから矢印を引き始める。 */
    linkFrom: string
    /** バーのメニューから矢印を消す。{name} がつながる相手になる。 */
    unlink: string
    /** 矢印の種類を変える。{type} が linkFS などの文言になる。 */
    changeLinkType: string
    linkFS: string
    linkSS: string
    linkFF: string
    linkSF: string
    /** 編集できない行やバーに付ける印の説明。 */
    locked: string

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
    /** 既定の色の名前。読み上げと吹き出しに使う。 */
    colorBlue: string
    colorGreen: string
    colorYellow: string
    colorRed: string
    colorPurple: string
    colorOrange: string
    colorTeal: string
    colorGray: string
    save: string
    add: string
    cancel: string
    close: string

    confirmDelete: string
    /** {name} が行の名前になる。 */
    confirmDeleteTask: string
    errorDate: string
    errorDates: string
    errorOverlap: string
    errorLinkExists: string
    errorLinkCycle: string
    errorLinkType: string
    errorReadOnly: string
    errorDeleteLocked: string
    errorGone: string
    errorRequired: string
    copied: string
    hintLink: string
    hintCopy: string
    hintLinkFrom: string
    /** 表示する期間の外に置いたとき。 */
    outsidePeriod: string
    /** バーを隠している間に、バーを足そうとしたとき。 */
    barsHidden: string
    splitter: string
}

/** ref で受け取れる操作。 */
export type VoxGanttHandle = {
    getData: () => GanttData
    undo: () => void
    redo: () => void
    scrollToDate: (date: DateString) => void
    scrollToToday: () => void
    /** 行を見える位置に出す。たたまれた親は開く。 */
    scrollToTask: (taskId: string) => void
    scrollToBar: (barId: string) => void
    select: (selection: GanttSelection) => void
    /** バーの編集画面を開く。 */
    openBarEditor: (barId: string) => void
    expandAll: () => void
    collapseAll: () => void
}

/** 画面によらない設定。エンジンが読むのはここまで。 */
export type GanttOptions = {
    // --- データ ---
    /** 表示するデータ。onChange で受け取った値を戻す（controlled）。 */
    data?: GanttData
    /** data を渡さないときの最初のデータ。以後は voxgantt が自分で持つ。 */
    defaultData?: GanttData
    /** 操作の結果、新しいデータができたとき。 */
    onChange?: (next: GanttData, change: GanttChange) => void
    /**
     * 反映の直前。false で取り消し、文字列はその理由を出して取り消し、データを返すと差し替え。
     * 変更前のデータ（change.previous）を返しても取り消しになる。
     * undo / redo では呼ばれない。結果を待つ処理（async 関数）は使えない。
     */
    onBeforeChange?: (next: GanttData, change: GanttChange) => GanttData | boolean | string | void
    /** 表示専用の目安の枠。 */
    guides?: GanttGuide[]
    /** 新しく作るものの id。既定は UUID。 */
    createId?: (kind: GanttEntityKind) => string

    // --- 期間と目盛り ---
    /** 表示する期間。省略した側はデータから決め、前後に 1 か月の余裕を持たせる。 */
    startDate?: DateString
    endDate?: DateString
    /**
     * 最初に表示する日。既定は今日。
     * 今日が期間の外なら、最初のデータの日（startDate を渡したときは期間の先頭）。
     */
    initialDate?: DateString
    /** 今日とみなす日。既定は利用者の時計の日付。サーバー側でも描くなら渡す。 */
    today?: DateString
    scale?: GanttScale
    defaultScale?: GanttScale
    onScaleChange?: (scale: GanttScale) => void
    /** 週の始まり（0 = 日曜）。既定 1。 */
    weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6
    /** 週表示で 1 週間を何列に分けるか。既定 1。2 なら前半 3 日と後半 4 日。 */
    columnsPerWeek?: 1 | 2
    /** 月表示で 1 か月を何列に分けるか。既定 4（1・8・15・22 日始まり）。 */
    columnsPerMonth?: 1 | 2 | 4
    /** 1 列の幅(px)。目盛りごとに変えるときは表で渡す。 */
    columnWidth?: number | Partial<Record<GanttScale, number>>
    /** 移動と伸縮の刻み。既定 "day"。"column" は目盛りの列に合わせる。新しいバーは、いつも列に合わせる。 */
    snap?: "day" | "column"
    holidays?: GanttHoliday[]
    /** 色を付ける曜日。既定 [0, 6]。 */
    weekend?: number[]
    /** その行だけの休み。日表示で、当てはまるマスに色を付ける。 */
    isTaskDayOff?: (date: DateString, task: GanttTask) => boolean

    // --- 表示 ---
    /** 左の表の列。既定 ["name", "start", "end"]。 */
    columns?: (BuiltInColumnId | GanttColumn)[]
    /** 行の高さの最小値(px)。バーが収まらない行は、これより高くなる。既定 36。 */
    rowHeight?: number
    /** 既定 20。 */
    barHeight?: number
    /** false でバーと矢印を隠す（目安の枠は残る）。 */
    showBars?: boolean
    defaultShowBars?: boolean
    onShowBarsChange?: (show: boolean) => void
    /** バーの中の文字。既定は label、無ければ期間。 */
    barLabel?: (bar: GanttBar, task: GanttTask) => string
    /** 日付の書式と文言の言語。"ja" で始まれば日本語、ほかは英語の文言。既定 "en"。 */
    locale?: string
    labels?: Partial<GanttLabels>
    components?: GanttComponents

    // --- 操作 ---
    readOnly?: boolean
    /** 操作ごとの可否。 */
    features?: GanttFeatures
    mode?: GanttMode
    defaultMode?: GanttMode
    onModeChange?: (mode: GanttMode) => void
    /** false で、同じ行の重なる期間を受け付けない。既定 true。 */
    allowOverlap?: boolean
    /** 引ける矢印の種類。既定 ["FS", "SS", "FF"]。 */
    linkTypes?: GanttLinkType[]
    /** 行をその親（null は最上位）の下へ移してよいか。同じ親の中での並べ替えでも呼ばれる。 */
    canMoveTask?: (task: GanttTask, parent: GanttTask | null) => boolean
    /** 削除の前に確認するもの。既定 "task"。 */
    confirmDelete?: "always" | "task" | "never"
    /** 確認の出し方を差し替える。 */
    confirm?: (message: string) => boolean | Promise<boolean>
    /** 右クリックメニューの項目を足す・減らす。空の配列を返すと出さない。 */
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
}

export type VoxGanttProps = GanttOptions & {
    ref?: Ref<VoxGanttHandle>
    /** 左の表の最初の幅(px)。既定は列の幅の合計。境目のドラッグで変えられる。 */
    tableWidth?: number
    /** バーの無い親の行に、子孫全体の期間を示す線を出す。既定 true。 */
    showSummary?: boolean
    /** 今日の線。既定 true。 */
    showToday?: boolean
    /** 編集画面で選べる色。 */
    colors?: string[]
    /** 既定 "system"（OS に合わせる）。 */
    theme?: "light" | "dark" | "system"
    /** false で隠す。配列で、出すものと順番を選べる。 */
    toolbar?: boolean | ToolbarItem[]
    /** ツールバーの右端に足す部品。 */
    toolbarExtra?: ReactNode
    /** 下端の状態表示。既定 true。 */
    statusBar?: boolean
    /** 既定のキー操作の前に呼ぶ。preventDefault() で既定の動作を止める。 */
    onKeyDown?: (e: KeyboardEvent) => void
    className?: string
    style?: CSSProperties
}
