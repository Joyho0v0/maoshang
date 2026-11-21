import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/pages/UiHarnessPage.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { ref } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import Dialog from "/src/ui/Dialog.vue";
import Drawer from "/src/ui/Drawer.vue";
import CapabilityGate from "/src/ui/CapabilityGate.vue";
import FormErrorSummary from "/src/ui/FormErrorSummary.vue";
import RecoveryFixturePanel from "/src/ui/RecoveryFixturePanel.vue";
import { formErrorId } from "/src/ui/form-error.ts";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "UiHarnessPage",
  setup(__props, { expose: __expose }) {
    __expose();
    const dialogOpen = ref(false);
    const drawerOpen = ref(false);
    const errors = ref([]);
    const capabilityAttempts = ref(0);
    function submitForm() {
      errors.value = [{ field: "customer-name", message: "\u8BF7\u8F93\u5165\u5BA2\u6237\u540D\u79F0" }];
    }
    function attemptCapabilityAction() {
      capabilityAttempts.value += 1;
    }
    const __returned__ = { dialogOpen, drawerOpen, errors, capabilityAttempts, submitForm, attemptCapabilityAction, Dialog, Drawer, CapabilityGate, FormErrorSummary, RecoveryFixturePanel, get formErrorId() {
      return formErrorId;
    } };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
import { createElementVNode as _createElementVNode, withCtx as _withCtx, createVNode as _createVNode, toDisplayString as _toDisplayString, withModifiers as _withModifiers, openBlock as _openBlock, createElementBlock as _createElementBlock } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
const _hoisted_1 = { class: "page ui-harness-page" };
const _hoisted_2 = { class: "ui-harness-page__actions" };
const _hoisted_3 = ["disabled", "aria-describedby"];
const _hoisted_4 = {
  "data-testid": "capability-attempts",
  "aria-live": "polite"
};
const _hoisted_5 = ["aria-invalid", "aria-describedby"];
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return _openBlock(), _createElementBlock("div", _hoisted_1, [
    _cache[7] || (_cache[7] = _createElementVNode(
      "section",
      { class: "page-intro" },
      [
        _createElementVNode("div", null, [
          _createElementVNode("p", { class: "eyebrow" }, " \u5171\u4EAB\u7EC4\u4EF6\u68C0\u67E5\u53F0 "),
          _createElementVNode("h1", null, "\u53EF\u8BBF\u95EE\u4EA4\u4E92\u57FA\u7EBF"),
          _createElementVNode("p", null, " \u4EC5\u4F9B\u672C\u5730 component/browser harness \u4F7F\u7528\uFF0C\u4E0D\u627F\u8F7D\u4E1A\u52A1\u6570\u636E\u3002 ")
        ])
      ],
      -1
      /* CACHED */
    )),
    _createElementVNode("div", _hoisted_2, [
      _createElementVNode("button", {
        class: "button",
        type: "button",
        "data-testid": "open-dialog",
        onClick: _cache[0] || (_cache[0] = ($event) => $setup.dialogOpen = true)
      }, " \u6253\u5F00\u5BF9\u8BDD\u6846 "),
      _createElementVNode("button", {
        class: "button button--quiet",
        type: "button",
        "data-testid": "open-drawer",
        onClick: _cache[1] || (_cache[1] = ($event) => $setup.drawerOpen = true)
      }, " \u6253\u5F00\u62BD\u5C49 "),
      _createElementVNode("button", {
        class: "button button--quiet",
        type: "button",
        "data-testid": "submit-form",
        onClick: $setup.submitForm
      }, " \u63D0\u4EA4\u8868\u5355 ")
    ]),
    _createVNode($setup["CapabilityGate"], {
      capabilities: [],
      capability: "customer.update",
      display: "disable",
      reason: "\u5F53\u524D\u8EAB\u4EFD\u4E0D\u80FD\u7F16\u8F91\u5BA2\u6237"
    }, {
      default: _withCtx(({ disabled, reasonId }) => [
        _createElementVNode("button", {
          class: "button button--quiet",
          type: "button",
          "data-testid": "capability-action",
          disabled,
          "aria-describedby": reasonId,
          onClick: $setup.attemptCapabilityAction
        }, " \u7981\u7528\u7684\u5BA2\u6237\u64CD\u4F5C ", 8, _hoisted_3)
      ]),
      _: 1
      /* STABLE */
    }),
    _createElementVNode(
      "output",
      _hoisted_4,
      _toDisplayString($setup.capabilityAttempts),
      1
      /* TEXT */
    ),
    _createVNode($setup["FormErrorSummary"], { errors: $setup.errors }, null, 8, ["errors"]),
    _createElementVNode(
      "form",
      {
        class: "ui-harness-page__form",
        onSubmit: _withModifiers($setup.submitForm, ["prevent"])
      },
      [
        _cache[6] || (_cache[6] = _createElementVNode(
          "label",
          { for: "customer-name" },
          "\u5BA2\u6237\u540D\u79F0",
          -1
          /* CACHED */
        )),
        _createElementVNode("input", {
          id: "customer-name",
          name: "customer-name",
          type: "text",
          "aria-invalid": $setup.errors.length > 0 ? "true" : void 0,
          "aria-describedby": $setup.errors.length > 0 ? $setup.formErrorId("customer-name") : void 0
        }, null, 8, _hoisted_5)
      ],
      32
      /* NEED_HYDRATION */
    ),
    _createVNode($setup["Dialog"], {
      open: $setup.dialogOpen,
      title: "\u53EF\u8BBF\u95EE\u5BF9\u8BDD\u6846",
      description: "\u5BF9\u8BDD\u6846\u63CF\u8FF0\u4F1A\u548C\u53EF\u89C1\u6807\u9898\u5EFA\u7ACB\u552F\u4E00\u5173\u8054\u3002",
      onClose: _cache[3] || (_cache[3] = ($event) => $setup.dialogOpen = false)
    }, {
      default: _withCtx(() => [
        _createElementVNode("button", {
          class: "button",
          type: "button",
          onClick: _cache[2] || (_cache[2] = ($event) => $setup.dialogOpen = false)
        }, " \u5B8C\u6210 ")
      ]),
      _: 1
      /* STABLE */
    }, 8, ["open"]),
    _createVNode($setup["Drawer"], {
      open: $setup.drawerOpen,
      title: "\u53EF\u8BBF\u95EE\u62BD\u5C49",
      description: "\u62BD\u5C49\u4F7F\u7528\u540C\u6837\u7684\u7126\u70B9\u5708\u5B9A\u548C\u5173\u95ED\u6062\u590D\u5951\u7EA6\u3002",
      onClose: _cache[5] || (_cache[5] = ($event) => $setup.drawerOpen = false)
    }, {
      default: _withCtx(() => [
        _createElementVNode("button", {
          class: "button",
          type: "button",
          onClick: _cache[4] || (_cache[4] = ($event) => $setup.drawerOpen = false)
        }, " \u5E94\u7528\u7B5B\u9009 ")
      ]),
      _: 1
      /* STABLE */
    }, 8, ["open"]),
    _createVNode($setup["RecoveryFixturePanel"])
  ]);
}
_sfc_main.__hmrId = "e3ed9600";
typeof __VUE_HMR_RUNTIME__ !== "undefined" && __VUE_HMR_RUNTIME__.createRecord(_sfc_main.__hmrId, _sfc_main);
import.meta.hot.on("file-changed", ({ file }) => {
  __VUE_HMR_RUNTIME__.CHANGED_FILE = file;
});
import.meta.hot.accept((mod) => {
  if (!mod) return;
  const { default: updated, _rerender_only } = mod;
  if (_rerender_only) {
    __VUE_HMR_RUNTIME__.rerender(updated.__hmrId, updated.render);
  } else {
    __VUE_HMR_RUNTIME__.reload(updated.__hmrId, updated);
  }
});
import _export_sfc from "/@id/__x00__plugin-vue:export-helper";
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-d68c98f7a405/worktree/apps/web/src/pages/UiHarnessPage.vue"]]);

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJtYXBwaW5ncyI6IjtBQUNBLFNBQVMsV0FBVztBQUVwQixPQUFPLFlBQVk7QUFDbkIsT0FBTyxZQUFZO0FBQ25CLE9BQU8sb0JBQW9CO0FBQzNCLE9BQU8sc0JBQXNCO0FBQzdCLE9BQU8sMEJBQTBCO0FBQ2pDLFNBQVMsbUJBQW1COzs7OztBQUU1QixVQUFNLGFBQWEsSUFBSSxLQUFLO0FBQzVCLFVBQU0sYUFBYSxJQUFJLEtBQUs7QUFDNUIsVUFBTSxTQUFTLElBQW1ELENBQUMsQ0FBQztBQUNwRSxVQUFNLHFCQUFxQixJQUFJLENBQUM7QUFFaEMsYUFBUyxhQUFtQjtBQUMxQixhQUFPLFFBQVEsQ0FBQyxFQUFFLE9BQU8saUJBQWlCLFNBQVMsNkNBQVUsQ0FBQztBQUFBLElBQ2hFO0FBRUEsYUFBUywwQkFBZ0M7QUFDdkMseUJBQW1CLFNBQVM7QUFBQSxJQUM5Qjs7Ozs7Ozs7O3FCQUlPLE9BQU0sdUJBQXNCO3FCQWExQixPQUFNLDJCQUEwQjs7O0VBOENuQyxlQUFZO0FBQUEsRUFDWixhQUFVOzs7O3VCQTVEZCxvQkE4R00sT0E5R04sWUE4R007QUFBQSw4QkE3R0o7QUFBQSxNQVVVO0FBQUEsUUFWRCxPQUFNLGFBQVk7QUFBQTtBQUFBLFFBQ3pCLG9CQVFNO0FBQUEsVUFQSixvQkFFSSxPQUZELE9BQU0sVUFBUyxHQUFDLDhDQUVuQjtBQUFBLFVBQ0Esb0JBQWdCLFlBQVosNENBQU87QUFBQSxVQUNYLG9CQUVJLFdBRkQseUhBRUg7QUFBQTs7Ozs7SUFJSixvQkF5Qk0sT0F6Qk4sWUF5Qk07QUFBQSxNQXhCSixvQkFPUztBQUFBLFFBTlAsT0FBTTtBQUFBLFFBQ04sTUFBSztBQUFBLFFBQ0wsZUFBWTtBQUFBLFFBQ1gsU0FBSyxzQ0FBRSxvQkFBVTtBQUFBLFNBQ25CLGtDQUVEO0FBQUEsTUFDQSxvQkFPUztBQUFBLFFBTlAsT0FBTTtBQUFBLFFBQ04sTUFBSztBQUFBLFFBQ0wsZUFBWTtBQUFBLFFBQ1gsU0FBSyxzQ0FBRSxvQkFBVTtBQUFBLFNBQ25CLDRCQUVEO0FBQUEsTUFDQSxvQkFPUztBQUFBLFFBTlAsT0FBTTtBQUFBLFFBQ04sTUFBSztBQUFBLFFBQ0wsZUFBWTtBQUFBLFFBQ1gsU0FBTztBQUFBLFNBQ1QsNEJBRUQ7QUFBQTtJQUdGLGFBaUJpQjtBQUFBLE1BZmQsY0FBYztBQUFBLE1BQ2YsWUFBVztBQUFBLE1BQ1gsU0FBUTtBQUFBLE1BQ1IsUUFBTztBQUFBO3dCQUVQLENBU1MsRUFmQyxVQUFVLFNBQVE7QUFBQSxRQU01QixvQkFTUztBQUFBLFVBUlAsT0FBTTtBQUFBLFVBQ04sTUFBSztBQUFBLFVBQ0wsZUFBWTtBQUFBLFVBQ1g7QUFBQSxVQUNBLG9CQUFrQjtBQUFBLFVBQ2xCLFNBQU87QUFBQSxXQUNULGdEQUVEO0FBQUE7Ozs7SUFFRjtBQUFBLE1BS1M7QUFBQSxNQUxUO0FBQUEsTUFLUyxpQkFESix5QkFBa0I7QUFBQTtBQUFBO0FBQUE7QUFBQSxJQUd2QixhQUFxQyw4QkFBbEIsUUFBUSxjQUFNO0FBQUEsSUFDakM7QUFBQSxNQVlPO0FBQUE7QUFBQSxRQVhMLE9BQU07QUFBQSxRQUNMLFVBQU0sZUFBVSxtQkFBVTtBQUFBOztrQ0FFM0I7QUFBQSxVQUF1QztBQUFBLFlBQWhDLEtBQUksZ0JBQWU7QUFBQSxVQUFDO0FBQUEsVUFBSTtBQUFBO0FBQUE7QUFBQSxRQUMvQixvQkFNQztBQUFBLFVBTEMsSUFBRztBQUFBLFVBQ0gsTUFBSztBQUFBLFVBQ0wsTUFBSztBQUFBLFVBQ0osZ0JBQWMsY0FBTyxTQUFNLGFBQWdCO0FBQUEsVUFDM0Msb0JBQWtCLGNBQU8sU0FBTSxJQUFPLG1CQUFXLG1CQUFvQjtBQUFBOzs7OztJQUkxRSxhQWFTO0FBQUEsTUFaTixNQUFNO0FBQUEsTUFDUCxPQUFNO0FBQUEsTUFDTixhQUFZO0FBQUEsTUFDWCxTQUFLLHNDQUFFLG9CQUFVO0FBQUE7d0JBRWxCLE1BTVM7QUFBQSxRQU5ULG9CQU1TO0FBQUEsVUFMUCxPQUFNO0FBQUEsVUFDTixNQUFLO0FBQUEsVUFDSixTQUFLLHNDQUFFLG9CQUFVO0FBQUEsV0FDbkIsZ0JBRUQ7QUFBQTs7OztJQUVGLGFBYVM7QUFBQSxNQVpOLE1BQU07QUFBQSxNQUNQLE9BQU07QUFBQSxNQUNOLGFBQVk7QUFBQSxNQUNYLFNBQUssc0NBQUUsb0JBQVU7QUFBQTt3QkFFbEIsTUFNUztBQUFBLFFBTlQsb0JBTVM7QUFBQSxVQUxQLE9BQU07QUFBQSxVQUNOLE1BQUs7QUFBQSxVQUNKLFNBQUssc0NBQUUsb0JBQVU7QUFBQSxXQUNuQiw0QkFFRDtBQUFBOzs7O0lBR0YsYUFBd0I7QUFBQSIsIm5hbWVzIjpbXSwiaWdub3JlTGlzdCI6W10sInNvdXJjZXMiOlsiVWlIYXJuZXNzUGFnZS52dWUiXSwic291cmNlc0NvbnRlbnQiOlsiPHNjcmlwdCBzZXR1cCBsYW5nPVwidHNcIj5cbmltcG9ydCB7IHJlZiB9IGZyb20gJ3Z1ZSc7XG5cbmltcG9ydCBEaWFsb2cgZnJvbSAnLi4vdWkvRGlhbG9nLnZ1ZSc7XG5pbXBvcnQgRHJhd2VyIGZyb20gJy4uL3VpL0RyYXdlci52dWUnO1xuaW1wb3J0IENhcGFiaWxpdHlHYXRlIGZyb20gJy4uL3VpL0NhcGFiaWxpdHlHYXRlLnZ1ZSc7XG5pbXBvcnQgRm9ybUVycm9yU3VtbWFyeSBmcm9tICcuLi91aS9Gb3JtRXJyb3JTdW1tYXJ5LnZ1ZSc7XG5pbXBvcnQgUmVjb3ZlcnlGaXh0dXJlUGFuZWwgZnJvbSAnLi4vdWkvUmVjb3ZlcnlGaXh0dXJlUGFuZWwudnVlJztcbmltcG9ydCB7IGZvcm1FcnJvcklkIH0gZnJvbSAnLi4vdWkvZm9ybS1lcnJvcic7XG5cbmNvbnN0IGRpYWxvZ09wZW4gPSByZWYoZmFsc2UpO1xuY29uc3QgZHJhd2VyT3BlbiA9IHJlZihmYWxzZSk7XG5jb25zdCBlcnJvcnMgPSByZWY8cmVhZG9ubHkgeyBmaWVsZDogc3RyaW5nOyBtZXNzYWdlOiBzdHJpbmcgfVtdPihbXSk7XG5jb25zdCBjYXBhYmlsaXR5QXR0ZW1wdHMgPSByZWYoMCk7XG5cbmZ1bmN0aW9uIHN1Ym1pdEZvcm0oKTogdm9pZCB7XG4gIGVycm9ycy52YWx1ZSA9IFt7IGZpZWxkOiAnY3VzdG9tZXItbmFtZScsIG1lc3NhZ2U6ICfor7fovpPlhaXlrqLmiLflkI3np7AnIH1dO1xufVxuXG5mdW5jdGlvbiBhdHRlbXB0Q2FwYWJpbGl0eUFjdGlvbigpOiB2b2lkIHtcbiAgY2FwYWJpbGl0eUF0dGVtcHRzLnZhbHVlICs9IDE7XG59XG48L3NjcmlwdD5cblxuPHRlbXBsYXRlPlxuICA8ZGl2IGNsYXNzPVwicGFnZSB1aS1oYXJuZXNzLXBhZ2VcIj5cbiAgICA8c2VjdGlvbiBjbGFzcz1cInBhZ2UtaW50cm9cIj5cbiAgICAgIDxkaXY+XG4gICAgICAgIDxwIGNsYXNzPVwiZXllYnJvd1wiPlxuICAgICAgICAgIOWFseS6q+e7hOS7tuajgOafpeWPsFxuICAgICAgICA8L3A+XG4gICAgICAgIDxoMT7lj6/orr/pl67kuqTkupLln7rnur88L2gxPlxuICAgICAgICA8cD5cbiAgICAgICAgICDku4XkvpvmnKzlnLAgY29tcG9uZW50L2Jyb3dzZXIgaGFybmVzcyDkvb/nlKjvvIzkuI3mib/ovb3kuJrliqHmlbDmja7jgIJcbiAgICAgICAgPC9wPlxuICAgICAgPC9kaXY+XG4gICAgPC9zZWN0aW9uPlxuXG4gICAgPGRpdiBjbGFzcz1cInVpLWhhcm5lc3MtcGFnZV9fYWN0aW9uc1wiPlxuICAgICAgPGJ1dHRvblxuICAgICAgICBjbGFzcz1cImJ1dHRvblwiXG4gICAgICAgIHR5cGU9XCJidXR0b25cIlxuICAgICAgICBkYXRhLXRlc3RpZD1cIm9wZW4tZGlhbG9nXCJcbiAgICAgICAgQGNsaWNrPVwiZGlhbG9nT3BlbiA9IHRydWVcIlxuICAgICAgPlxuICAgICAgICDmiZPlvIDlr7nor53moYZcbiAgICAgIDwvYnV0dG9uPlxuICAgICAgPGJ1dHRvblxuICAgICAgICBjbGFzcz1cImJ1dHRvbiBidXR0b24tLXF1aWV0XCJcbiAgICAgICAgdHlwZT1cImJ1dHRvblwiXG4gICAgICAgIGRhdGEtdGVzdGlkPVwib3Blbi1kcmF3ZXJcIlxuICAgICAgICBAY2xpY2s9XCJkcmF3ZXJPcGVuID0gdHJ1ZVwiXG4gICAgICA+XG4gICAgICAgIOaJk+W8gOaKveWxiVxuICAgICAgPC9idXR0b24+XG4gICAgICA8YnV0dG9uXG4gICAgICAgIGNsYXNzPVwiYnV0dG9uIGJ1dHRvbi0tcXVpZXRcIlxuICAgICAgICB0eXBlPVwiYnV0dG9uXCJcbiAgICAgICAgZGF0YS10ZXN0aWQ9XCJzdWJtaXQtZm9ybVwiXG4gICAgICAgIEBjbGljaz1cInN1Ym1pdEZvcm1cIlxuICAgICAgPlxuICAgICAgICDmj5DkuqTooajljZVcbiAgICAgIDwvYnV0dG9uPlxuICAgIDwvZGl2PlxuXG4gICAgPENhcGFiaWxpdHlHYXRlXG4gICAgICB2LXNsb3Q9XCJ7IGRpc2FibGVkLCByZWFzb25JZCB9XCJcbiAgICAgIDpjYXBhYmlsaXRpZXM9XCJbXVwiXG4gICAgICBjYXBhYmlsaXR5PVwiY3VzdG9tZXIudXBkYXRlXCJcbiAgICAgIGRpc3BsYXk9XCJkaXNhYmxlXCJcbiAgICAgIHJlYXNvbj1cIuW9k+WJjei6q+S7veS4jeiDvee8lui+keWuouaIt1wiXG4gICAgPlxuICAgICAgPGJ1dHRvblxuICAgICAgICBjbGFzcz1cImJ1dHRvbiBidXR0b24tLXF1aWV0XCJcbiAgICAgICAgdHlwZT1cImJ1dHRvblwiXG4gICAgICAgIGRhdGEtdGVzdGlkPVwiY2FwYWJpbGl0eS1hY3Rpb25cIlxuICAgICAgICA6ZGlzYWJsZWQ9XCJkaXNhYmxlZFwiXG4gICAgICAgIDphcmlhLWRlc2NyaWJlZGJ5PVwicmVhc29uSWRcIlxuICAgICAgICBAY2xpY2s9XCJhdHRlbXB0Q2FwYWJpbGl0eUFjdGlvblwiXG4gICAgICA+XG4gICAgICAgIOemgeeUqOeahOWuouaIt+aTjeS9nFxuICAgICAgPC9idXR0b24+XG4gICAgPC9DYXBhYmlsaXR5R2F0ZT5cbiAgICA8b3V0cHV0XG4gICAgICBkYXRhLXRlc3RpZD1cImNhcGFiaWxpdHktYXR0ZW1wdHNcIlxuICAgICAgYXJpYS1saXZlPVwicG9saXRlXCJcbiAgICA+XG4gICAgICB7eyBjYXBhYmlsaXR5QXR0ZW1wdHMgfX1cbiAgICA8L291dHB1dD5cblxuICAgIDxGb3JtRXJyb3JTdW1tYXJ5IDplcnJvcnM9XCJlcnJvcnNcIiAvPlxuICAgIDxmb3JtXG4gICAgICBjbGFzcz1cInVpLWhhcm5lc3MtcGFnZV9fZm9ybVwiXG4gICAgICBAc3VibWl0LnByZXZlbnQ9XCJzdWJtaXRGb3JtXCJcbiAgICA+XG4gICAgICA8bGFiZWwgZm9yPVwiY3VzdG9tZXItbmFtZVwiPuWuouaIt+WQjeensDwvbGFiZWw+XG4gICAgICA8aW5wdXRcbiAgICAgICAgaWQ9XCJjdXN0b21lci1uYW1lXCJcbiAgICAgICAgbmFtZT1cImN1c3RvbWVyLW5hbWVcIlxuICAgICAgICB0eXBlPVwidGV4dFwiXG4gICAgICAgIDphcmlhLWludmFsaWQ9XCJlcnJvcnMubGVuZ3RoID4gMCA/ICd0cnVlJyA6IHVuZGVmaW5lZFwiXG4gICAgICAgIDphcmlhLWRlc2NyaWJlZGJ5PVwiZXJyb3JzLmxlbmd0aCA+IDAgPyBmb3JtRXJyb3JJZCgnY3VzdG9tZXItbmFtZScpIDogdW5kZWZpbmVkXCJcbiAgICAgID5cbiAgICA8L2Zvcm0+XG5cbiAgICA8RGlhbG9nXG4gICAgICA6b3Blbj1cImRpYWxvZ09wZW5cIlxuICAgICAgdGl0bGU9XCLlj6/orr/pl67lr7nor53moYZcIlxuICAgICAgZGVzY3JpcHRpb249XCLlr7nor53moYbmj4/ov7DkvJrlkozlj6/op4HmoIfpopjlu7rnq4vllK/kuIDlhbPogZTjgIJcIlxuICAgICAgQGNsb3NlPVwiZGlhbG9nT3BlbiA9IGZhbHNlXCJcbiAgICA+XG4gICAgICA8YnV0dG9uXG4gICAgICAgIGNsYXNzPVwiYnV0dG9uXCJcbiAgICAgICAgdHlwZT1cImJ1dHRvblwiXG4gICAgICAgIEBjbGljaz1cImRpYWxvZ09wZW4gPSBmYWxzZVwiXG4gICAgICA+XG4gICAgICAgIOWujOaIkFxuICAgICAgPC9idXR0b24+XG4gICAgPC9EaWFsb2c+XG4gICAgPERyYXdlclxuICAgICAgOm9wZW49XCJkcmF3ZXJPcGVuXCJcbiAgICAgIHRpdGxlPVwi5Y+v6K6/6Zeu5oq95bGJXCJcbiAgICAgIGRlc2NyaXB0aW9uPVwi5oq95bGJ5L2/55So5ZCM5qC355qE54Sm54K55ZyI5a6a5ZKM5YWz6Zet5oGi5aSN5aWR57qm44CCXCJcbiAgICAgIEBjbG9zZT1cImRyYXdlck9wZW4gPSBmYWxzZVwiXG4gICAgPlxuICAgICAgPGJ1dHRvblxuICAgICAgICBjbGFzcz1cImJ1dHRvblwiXG4gICAgICAgIHR5cGU9XCJidXR0b25cIlxuICAgICAgICBAY2xpY2s9XCJkcmF3ZXJPcGVuID0gZmFsc2VcIlxuICAgICAgPlxuICAgICAgICDlupTnlKjnrZvpgIlcbiAgICAgIDwvYnV0dG9uPlxuICAgIDwvRHJhd2VyPlxuXG4gICAgPFJlY292ZXJ5Rml4dHVyZVBhbmVsIC8+XG4gIDwvZGl2PlxuPC90ZW1wbGF0ZT5cbiJdLCJmaWxlIjoiL2hvbWUvZG9uZ2xpOTExL211bHRpY2Ffd29ya3NwYWNlcy9qb3loby0xYTM5MDE3YmYwNmYvam95aG8tMzUtZDY4Yzk4ZjdhNDA1L3dvcmt0cmVlL2FwcHMvd2ViL3NyYy9wYWdlcy9VaUhhcm5lc3NQYWdlLnZ1ZSJ9