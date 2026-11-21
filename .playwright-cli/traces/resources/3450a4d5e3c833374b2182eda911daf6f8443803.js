import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/ui/PageState.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=0d21b3aa";
import { computed } from "/node_modules/.vite/deps/vue.js?v=0d21b3aa";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "PageState",
  props: {
    state: { type: String, required: true },
    heading: { type: String, required: true },
    message: { type: String, required: true },
    actionLabel: { type: String, required: false, default: "" },
    headingLevel: { type: Number, required: false, default: 2 },
    requestId: { type: String, required: false, default: "" }
  },
  emits: ["action"],
  setup(__props, { expose: __expose, emit: __emit }) {
    __expose();
    const props = __props;
    const emit = __emit;
    const headingTag = computed(() => `h${props.headingLevel}`);
    const isAlert = computed(() => props.state === "error" || props.state === "forbidden" || props.state === "offline");
    const role = computed(() => isAlert.value ? "alert" : "status");
    const live = computed(() => isAlert.value ? "assertive" : "polite");
    const label = computed(() => ({
      loading: "\u6B63\u5728\u540C\u6B65",
      empty: "\u7B49\u5F85\u4E0B\u4E00\u6B65",
      error: "\u9700\u8981\u5904\u7406",
      forbidden: "\u8BBF\u95EE\u53D7\u9650",
      offline: "\u8FDE\u63A5\u4E2D\u65AD"
    })[props.state]);
    const __returned__ = { props, emit, headingTag, isAlert, role, live, label };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
import { createElementVNode as _createElementVNode, toDisplayString as _toDisplayString, createTextVNode as _createTextVNode, resolveDynamicComponent as _resolveDynamicComponent, withCtx as _withCtx, openBlock as _openBlock, createBlock as _createBlock, createElementBlock as _createElementBlock, createCommentVNode as _createCommentVNode, withModifiers as _withModifiers, withKeys as _withKeys, normalizeClass as _normalizeClass } from "/node_modules/.vite/deps/vue.js?v=0d21b3aa";
const _hoisted_1 = ["role", "aria-live"];
const _hoisted_2 = { class: "eyebrow" };
const _hoisted_3 = { class: "state-panel__message" };
const _hoisted_4 = {
  key: 0,
  class: "state-panel__request-id"
};
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return _openBlock(), _createElementBlock("section", {
    class: _normalizeClass(["state-panel", `state-panel--${$props.state}`]),
    role: $setup.role,
    "aria-live": $setup.live
  }, [
    _cache[2] || (_cache[2] = _createElementVNode(
      "span",
      {
        class: "state-panel__marker",
        "aria-hidden": "true"
      },
      null,
      -1
      /* CACHED */
    )),
    _createElementVNode("div", null, [
      _createElementVNode(
        "p",
        _hoisted_2,
        _toDisplayString($setup.label),
        1
        /* TEXT */
      ),
      (_openBlock(), _createBlock(_resolveDynamicComponent($setup.headingTag), { class: "state-panel__heading" }, {
        default: _withCtx(() => [
          _createTextVNode(
            _toDisplayString($props.heading),
            1
            /* TEXT */
          )
        ]),
        _: 1
        /* STABLE */
      })),
      _createElementVNode(
        "p",
        _hoisted_3,
        _toDisplayString($props.message),
        1
        /* TEXT */
      ),
      $props.requestId ? (_openBlock(), _createElementBlock(
        "p",
        _hoisted_4,
        " \u8BF7\u6C42\u7F16\u53F7\uFF1A" + _toDisplayString($props.requestId),
        1
        /* TEXT */
      )) : _createCommentVNode("v-if", true),
      $props.actionLabel ? (_openBlock(), _createElementBlock(
        "button",
        {
          key: 1,
          class: "button button--quiet",
          type: "button",
          onClick: _cache[0] || (_cache[0] = ($event) => $setup.emit("action")),
          onKeydown: _cache[1] || (_cache[1] = _withKeys(_withModifiers(($event) => $setup.emit("action"), ["prevent"]), ["enter"]))
        },
        _toDisplayString($props.actionLabel),
        33
        /* TEXT, NEED_HYDRATION */
      )) : _createCommentVNode("v-if", true)
    ])
  ], 10, _hoisted_1);
}
_sfc_main.__hmrId = "b5627972";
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-49bb8f21901b/worktree/apps/web/src/ui/PageState.vue"]]);

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJtYXBwaW5ncyI6IjtBQUNBLFNBQVMsZ0JBQWdCOzs7Ozs7Ozs7Ozs7OztBQWN6QixVQUFNLFFBQVE7QUFLZCxVQUFNLE9BQU87QUFDYixVQUFNLGFBQWEsU0FBUyxNQUFNLElBQUksTUFBTSxZQUFZLEVBQUU7QUFDMUQsVUFBTSxVQUFVLFNBQVMsTUFBTSxNQUFNLFVBQVUsV0FBVyxNQUFNLFVBQVUsZUFBZSxNQUFNLFVBQVUsU0FBUztBQUNsSCxVQUFNLE9BQU8sU0FBUyxNQUFNLFFBQVEsUUFBUSxVQUFVLFFBQVE7QUFDOUQsVUFBTSxPQUFPLFNBQVMsTUFBTSxRQUFRLFFBQVEsY0FBYyxRQUFRO0FBQ2xFLFVBQU0sUUFBUSxTQUFTLE9BQU87QUFBQSxNQUM1QixTQUFTO0FBQUEsTUFDVCxPQUFPO0FBQUEsTUFDUCxPQUFPO0FBQUEsTUFDUCxXQUFXO0FBQUEsTUFDWCxTQUFTO0FBQUEsSUFDWCxHQUFFLE1BQU0sS0FBSyxDQUFFOzs7Ozs7OztxQkFlTixPQUFNLFVBQVM7cUJBU2YsT0FBTSx1QkFBc0I7OztFQUs3QixPQUFNOzs7dUJBekJaLG9CQXVDVTtBQUFBLElBdENSLE9BQUssaUJBQUMsZUFBYSxnQkFDSyxZQUFLO0FBQUEsSUFDNUIsTUFBTTtBQUFBLElBQ04sYUFBVztBQUFBOzhCQUVaO0FBQUEsTUFHRTtBQUFBO0FBQUEsUUFGQSxPQUFNO0FBQUEsUUFDTixlQUFZO0FBQUE7Ozs7O0lBRWQsb0JBNEJNO0FBQUEsTUEzQko7QUFBQSxRQUVJO0FBQUEsUUFGSjtBQUFBLFFBRUksaUJBREMsWUFBSztBQUFBO0FBQUE7QUFBQTtBQUFBLHFCQUVWLGFBS1kseUJBSkwsaUJBQVUsS0FDZixPQUFNLHVCQUFzQjtBQUFBLDBCQUU1QixNQUFhO0FBQUE7NkJBQVYsY0FBTztBQUFBO0FBQUE7QUFBQTtBQUFBOzs7O01BRVo7QUFBQSxRQUVJO0FBQUEsUUFGSjtBQUFBLFFBRUksaUJBREMsY0FBTztBQUFBO0FBQUE7QUFBQTtBQUFBLE1BR0osa0NBRFI7QUFBQSxRQUtJO0FBQUEsUUFMSjtBQUFBLFFBR0Msb0NBQ00saUJBQUcsZ0JBQVM7QUFBQTtBQUFBO0FBQUE7TUFHWCxvQ0FEUjtBQUFBLFFBUVM7QUFBQTtBQUFBO1VBTlAsT0FBTTtBQUFBLFVBQ04sTUFBSztBQUFBLFVBQ0osU0FBSyxzQ0FBRSxZQUFJO0FBQUEsVUFDWCxXQUFPLCtEQUFnQixZQUFJO0FBQUE7eUJBRXpCLGtCQUFXO0FBQUE7QUFBQTtBQUFBIiwibmFtZXMiOltdLCJpZ25vcmVMaXN0IjpbXSwic291cmNlcyI6WyJQYWdlU3RhdGUudnVlIl0sInNvdXJjZXNDb250ZW50IjpbIjxzY3JpcHQgc2V0dXAgbGFuZz1cInRzXCI+XG5pbXBvcnQgeyBjb21wdXRlZCB9IGZyb20gJ3Z1ZSc7XG5cbmV4cG9ydCB0eXBlIFBhZ2VTdGF0ZUtpbmQgPSAnbG9hZGluZycgfCAnZW1wdHknIHwgJ2Vycm9yJyB8ICdmb3JiaWRkZW4nIHwgJ29mZmxpbmUnO1xuZXhwb3J0IHR5cGUgUGFnZVN0YXRlSGVhZGluZ0xldmVsID0gMSB8IDIgfCAzO1xuXG5pbnRlcmZhY2UgUHJvcHMge1xuICBzdGF0ZTogUGFnZVN0YXRlS2luZDtcbiAgaGVhZGluZzogc3RyaW5nO1xuICBtZXNzYWdlOiBzdHJpbmc7XG4gIGFjdGlvbkxhYmVsPzogc3RyaW5nO1xuICBoZWFkaW5nTGV2ZWw/OiBQYWdlU3RhdGVIZWFkaW5nTGV2ZWw7XG4gIHJlcXVlc3RJZD86IHN0cmluZztcbn1cblxuY29uc3QgcHJvcHMgPSB3aXRoRGVmYXVsdHMoZGVmaW5lUHJvcHM8UHJvcHM+KCksIHtcbiAgYWN0aW9uTGFiZWw6ICcnLFxuICBoZWFkaW5nTGV2ZWw6IDIsXG4gIHJlcXVlc3RJZDogJycsXG59KTtcbmNvbnN0IGVtaXQgPSBkZWZpbmVFbWl0czx7IGFjdGlvbjogW10gfT4oKTtcbmNvbnN0IGhlYWRpbmdUYWcgPSBjb21wdXRlZCgoKSA9PiBgaCR7cHJvcHMuaGVhZGluZ0xldmVsfWApO1xuY29uc3QgaXNBbGVydCA9IGNvbXB1dGVkKCgpID0+IHByb3BzLnN0YXRlID09PSAnZXJyb3InIHx8IHByb3BzLnN0YXRlID09PSAnZm9yYmlkZGVuJyB8fCBwcm9wcy5zdGF0ZSA9PT0gJ29mZmxpbmUnKTtcbmNvbnN0IHJvbGUgPSBjb21wdXRlZCgoKSA9PiBpc0FsZXJ0LnZhbHVlID8gJ2FsZXJ0JyA6ICdzdGF0dXMnKTtcbmNvbnN0IGxpdmUgPSBjb21wdXRlZCgoKSA9PiBpc0FsZXJ0LnZhbHVlID8gJ2Fzc2VydGl2ZScgOiAncG9saXRlJyk7XG5jb25zdCBsYWJlbCA9IGNvbXB1dGVkKCgpID0+ICh7XG4gIGxvYWRpbmc6ICfmraPlnKjlkIzmraUnLFxuICBlbXB0eTogJ+etieW+heS4i+S4gOatpScsXG4gIGVycm9yOiAn6ZyA6KaB5aSE55CGJyxcbiAgZm9yYmlkZGVuOiAn6K6/6Zeu5Y+X6ZmQJyxcbiAgb2ZmbGluZTogJ+i/nuaOpeS4reaWrScsXG59W3Byb3BzLnN0YXRlXSkpO1xuPC9zY3JpcHQ+XG5cbjx0ZW1wbGF0ZT5cbiAgPHNlY3Rpb25cbiAgICBjbGFzcz1cInN0YXRlLXBhbmVsXCJcbiAgICA6Y2xhc3M9XCJgc3RhdGUtcGFuZWwtLSR7c3RhdGV9YFwiXG4gICAgOnJvbGU9XCJyb2xlXCJcbiAgICA6YXJpYS1saXZlPVwibGl2ZVwiXG4gID5cbiAgICA8c3BhblxuICAgICAgY2xhc3M9XCJzdGF0ZS1wYW5lbF9fbWFya2VyXCJcbiAgICAgIGFyaWEtaGlkZGVuPVwidHJ1ZVwiXG4gICAgLz5cbiAgICA8ZGl2PlxuICAgICAgPHAgY2xhc3M9XCJleWVicm93XCI+XG4gICAgICAgIHt7IGxhYmVsIH19XG4gICAgICA8L3A+XG4gICAgICA8Y29tcG9uZW50XG4gICAgICAgIDppcz1cImhlYWRpbmdUYWdcIlxuICAgICAgICBjbGFzcz1cInN0YXRlLXBhbmVsX19oZWFkaW5nXCJcbiAgICAgID5cbiAgICAgICAge3sgaGVhZGluZyB9fVxuICAgICAgPC9jb21wb25lbnQ+XG4gICAgICA8cCBjbGFzcz1cInN0YXRlLXBhbmVsX19tZXNzYWdlXCI+XG4gICAgICAgIHt7IG1lc3NhZ2UgfX1cbiAgICAgIDwvcD5cbiAgICAgIDxwXG4gICAgICAgIHYtaWY9XCJyZXF1ZXN0SWRcIlxuICAgICAgICBjbGFzcz1cInN0YXRlLXBhbmVsX19yZXF1ZXN0LWlkXCJcbiAgICAgID5cbiAgICAgICAg6K+35rGC57yW5Y+377yae3sgcmVxdWVzdElkIH19XG4gICAgICA8L3A+XG4gICAgICA8YnV0dG9uXG4gICAgICAgIHYtaWY9XCJhY3Rpb25MYWJlbFwiXG4gICAgICAgIGNsYXNzPVwiYnV0dG9uIGJ1dHRvbi0tcXVpZXRcIlxuICAgICAgICB0eXBlPVwiYnV0dG9uXCJcbiAgICAgICAgQGNsaWNrPVwiZW1pdCgnYWN0aW9uJylcIlxuICAgICAgICBAa2V5ZG93bi5lbnRlci5wcmV2ZW50PVwiZW1pdCgnYWN0aW9uJylcIlxuICAgICAgPlxuICAgICAgICB7eyBhY3Rpb25MYWJlbCB9fVxuICAgICAgPC9idXR0b24+XG4gICAgPC9kaXY+XG4gIDwvc2VjdGlvbj5cbjwvdGVtcGxhdGU+XG4iXSwiZmlsZSI6Ii9ob21lL2RvbmdsaTkxMS9tdWx0aWNhX3dvcmtzcGFjZXMvam95aG8tMWEzOTAxN2JmMDZmL2pveWhvLTM1LTQ5YmI4ZjIxOTAxYi93b3JrdHJlZS9hcHBzL3dlYi9zcmMvdWkvUGFnZVN0YXRlLnZ1ZSJ9