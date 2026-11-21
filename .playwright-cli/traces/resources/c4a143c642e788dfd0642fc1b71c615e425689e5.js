import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/ui/GlobalErrorBoundary.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { onErrorCaptured, ref } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "GlobalErrorBoundary",
  setup(__props, { expose: __expose }) {
    __expose();
    const hasError = ref(false);
    const renderKey = ref(0);
    onErrorCaptured(() => {
      hasError.value = true;
      return false;
    });
    function reset() {
      hasError.value = false;
      renderKey.value += 1;
    }
    const __returned__ = { hasError, renderKey, reset };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
import { createElementVNode as _createElementVNode, openBlock as _openBlock, createElementBlock as _createElementBlock, renderSlot as _renderSlot } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
const _hoisted_1 = {
  key: 0,
  class: "global-error",
  role: "alert",
  "aria-live": "assertive"
};
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return $setup.hasError ? (_openBlock(), _createElementBlock("section", _hoisted_1, [
    _cache[0] || (_cache[0] = _createElementVNode(
      "p",
      { class: "eyebrow" },
      " \u9875\u9762\u72B6\u6001 ",
      -1
      /* CACHED */
    )),
    _cache[1] || (_cache[1] = _createElementVNode(
      "h1",
      null,
      "\u9875\u9762\u9047\u5230\u4E00\u70B9\u95EE\u9898",
      -1
      /* CACHED */
    )),
    _cache[2] || (_cache[2] = _createElementVNode(
      "p",
      null,
      "\u5F53\u524D\u5185\u5BB9\u6CA1\u6709\u5B89\u5168\u5730\u5B8C\u6210\u6E32\u67D3\u3002\u91CD\u65B0\u6E32\u67D3\u540E\u4ECD\u5931\u8D25\u65F6\uFF0C\u8BF7\u8054\u7CFB\u7BA1\u7406\u5458\u3002",
      -1
      /* CACHED */
    )),
    _createElementVNode("button", {
      class: "button",
      type: "button",
      onClick: $setup.reset
    }, " \u91CD\u65B0\u6E32\u67D3 ")
  ])) : (_openBlock(), _createElementBlock("div", { key: $setup.renderKey }, [
    _renderSlot(_ctx.$slots, "default")
  ]));
}
_sfc_main.__hmrId = "fc9191fd";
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-d68c98f7a405/worktree/apps/web/src/ui/GlobalErrorBoundary.vue"]]);

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJtYXBwaW5ncyI6IjtBQUNBLFNBQVMsaUJBQWlCLFdBQVc7Ozs7O0FBRXJDLFVBQU0sV0FBVyxJQUFJLEtBQUs7QUFDMUIsVUFBTSxZQUFZLElBQUksQ0FBQztBQUV2QixvQkFBZ0IsTUFBTTtBQUNwQixlQUFTLFFBQVE7QUFDakIsYUFBTztBQUFBLElBQ1QsQ0FBQztBQUVELGFBQVMsUUFBUTtBQUNmLGVBQVMsUUFBUTtBQUNqQixnQkFBVSxTQUFTO0FBQUEsSUFDckI7Ozs7Ozs7OztFQU1JLE9BQU07QUFBQSxFQUNOLE1BQUs7QUFBQSxFQUNMLGFBQVU7OztTQUhKLGlDQURSLG9CQWtCVSxXQWxCVixZQWtCVTtBQUFBLDhCQVpSO0FBQUEsTUFFSTtBQUFBLFFBRkQsT0FBTSxVQUFTO0FBQUEsTUFBQztBQUFBLE1BRW5CO0FBQUE7QUFBQTtBQUFBLDhCQUNBO0FBQUEsTUFBaUI7QUFBQTtBQUFBLE1BQWI7QUFBQSxNQUFRO0FBQUE7QUFBQTtBQUFBLDhCQUNaO0FBQUEsTUFBc0M7QUFBQTtBQUFBLE1BQW5DO0FBQUEsTUFBK0I7QUFBQTtBQUFBO0FBQUEsSUFDbEMsb0JBTVM7QUFBQSxNQUxQLE9BQU07QUFBQSxNQUNOLE1BQUs7QUFBQSxNQUNKLFNBQU87QUFBQSxPQUNULDRCQUVEO0FBQUEsdUJBRUYsb0JBS00sU0FISCxLQUFLLGlCQUFTO0FBQUEsSUFFZixZQUFRO0FBQUEiLCJuYW1lcyI6W10sImlnbm9yZUxpc3QiOltdLCJzb3VyY2VzIjpbIkdsb2JhbEVycm9yQm91bmRhcnkudnVlIl0sInNvdXJjZXNDb250ZW50IjpbIjxzY3JpcHQgc2V0dXAgbGFuZz1cInRzXCI+XG5pbXBvcnQgeyBvbkVycm9yQ2FwdHVyZWQsIHJlZiB9IGZyb20gJ3Z1ZSc7XG5cbmNvbnN0IGhhc0Vycm9yID0gcmVmKGZhbHNlKTtcbmNvbnN0IHJlbmRlcktleSA9IHJlZigwKTtcblxub25FcnJvckNhcHR1cmVkKCgpID0+IHtcbiAgaGFzRXJyb3IudmFsdWUgPSB0cnVlO1xuICByZXR1cm4gZmFsc2U7XG59KTtcblxuZnVuY3Rpb24gcmVzZXQoKSB7XG4gIGhhc0Vycm9yLnZhbHVlID0gZmFsc2U7XG4gIHJlbmRlcktleS52YWx1ZSArPSAxO1xufVxuPC9zY3JpcHQ+XG5cbjx0ZW1wbGF0ZT5cbiAgPHNlY3Rpb25cbiAgICB2LWlmPVwiaGFzRXJyb3JcIlxuICAgIGNsYXNzPVwiZ2xvYmFsLWVycm9yXCJcbiAgICByb2xlPVwiYWxlcnRcIlxuICAgIGFyaWEtbGl2ZT1cImFzc2VydGl2ZVwiXG4gID5cbiAgICA8cCBjbGFzcz1cImV5ZWJyb3dcIj5cbiAgICAgIOmhtemdoueKtuaAgVxuICAgIDwvcD5cbiAgICA8aDE+6aG16Z2i6YGH5Yiw5LiA54K56Zeu6aKYPC9oMT5cbiAgICA8cD7lvZPliY3lhoXlrrnmsqHmnInlronlhajlnLDlrozmiJDmuLLmn5PjgILph43mlrDmuLLmn5PlkI7ku43lpLHotKXml7bvvIzor7fogZTns7vnrqHnkIblkZjjgII8L3A+XG4gICAgPGJ1dHRvblxuICAgICAgY2xhc3M9XCJidXR0b25cIlxuICAgICAgdHlwZT1cImJ1dHRvblwiXG4gICAgICBAY2xpY2s9XCJyZXNldFwiXG4gICAgPlxuICAgICAg6YeN5paw5riy5p+TXG4gICAgPC9idXR0b24+XG4gIDwvc2VjdGlvbj5cbiAgPGRpdlxuICAgIHYtZWxzZVxuICAgIDprZXk9XCJyZW5kZXJLZXlcIlxuICA+XG4gICAgPHNsb3QgLz5cbiAgPC9kaXY+XG48L3RlbXBsYXRlPlxuIl0sImZpbGUiOiIvaG9tZS9kb25nbGk5MTEvbXVsdGljYV93b3Jrc3BhY2VzL2pveWhvLTFhMzkwMTdiZjA2Zi9qb3loby0zNS1kNjhjOThmN2E0MDUvd29ya3RyZWUvYXBwcy93ZWIvc3JjL3VpL0dsb2JhbEVycm9yQm91bmRhcnkudnVlIn0=