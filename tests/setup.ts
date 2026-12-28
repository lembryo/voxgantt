import { afterEach } from "vitest"
import { cleanup } from "./helpers"

declare global {
    var IS_REACT_ACT_ENVIRONMENT: boolean
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

afterEach(cleanup)

// jsdom に無い機能のうち、voxgantt が使うものだけを補う。
const dialog = HTMLDialogElement.prototype
dialog.showModal ??= function (this: HTMLDialogElement) {
    this.open = true
}
dialog.close ??= function (this: HTMLDialogElement) {
    this.open = false
}
const element = HTMLElement.prototype
element.showPopover ??= () => {}
const { matches } = Element.prototype
Object.defineProperty(Element.prototype, "matches", {
    value(this: Element, selector: string) {
        return selector !== ":popover-open" && matches.call(this, selector)
    },
})
