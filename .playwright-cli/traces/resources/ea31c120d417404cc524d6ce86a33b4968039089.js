import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/ui/ProblemSummary.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=0d21b3aa";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "ProblemSummary",
  props: {
    problem: { type: Object, required: true }
  },
  setup(__props, { expose: __expose }) {
    __expose();
    const __returned__ = {};
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
import { createElementVNode as _createElementVNode, toDisplayString as _toDisplayString, openBlock as _openBlock, createElementBlock as _createElementBlock, createCommentVNode as _createCommentVNode, renderList as _renderList, Fragment as _Fragment, createTextVNode as _createTextVNode } from "/node_modules/.vite/deps/vue.js?v=0d21b3aa";
const _hoisted_1 = {
  class: "problem-summary",
  role: "alert",
  "aria-live": "assertive"
};
const _hoisted_2 = {
  key: 0,
  class: "problem-summary__code"
};
const _hoisted_3 = {
  key: 1,
  class: "problem-summary__violations"
};
const _hoisted_4 = {
  key: 2,
  class: "problem-summary__request-id"
};
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return _openBlock(), _createElementBlock("section", _hoisted_1, [
    _cache[0] || (_cache[0] = _createElementVNode(
      "p",
      { class: "eyebrow" },
      " \u8BF7\u6C42\u672A\u5B8C\u6210 ",
      -1
      /* CACHED */
    )),
    _createElementVNode(
      "h2",
      null,
      _toDisplayString($props.problem.title),
      1
      /* TEXT */
    ),
    $props.problem.code ? (_openBlock(), _createElementBlock(
      "p",
      _hoisted_2,
      _toDisplayString($props.problem.code),
      1
      /* TEXT */
    )) : _createCommentVNode("v-if", true),
    $props.problem.violations && $props.problem.violations.length > 0 ? (_openBlock(), _createElementBlock("ul", _hoisted_3, [
      (_openBlock(true), _createElementBlock(
        _Fragment,
        null,
        _renderList($props.problem.violations, (violation) => {
          return _openBlock(), _createElementBlock("li", {
            key: `${violation.field}-${violation.code}`
          }, [
            _createElementVNode(
              "strong",
              null,
              _toDisplayString(violation.field),
              1
              /* TEXT */
            ),
            _createTextVNode(
              "\uFF1A" + _toDisplayString(violation.message),
              1
              /* TEXT */
            )
          ]);
        }),
        128
        /* KEYED_FRAGMENT */
      ))
    ])) : _createCommentVNode("v-if", true),
    $props.problem.requestId ? (_openBlock(), _createElementBlock(
      "p",
      _hoisted_4,
      " \u8BF7\u6C42\u7F16\u53F7\uFF1A" + _toDisplayString($props.problem.requestId),
      1
      /* TEXT */
    )) : _createCommentVNode("v-if", true)
  ]);
}
_sfc_main.__hmrId = "0f7cab15";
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-49bb8f21901b/worktree/apps/web/src/ui/ProblemSummary.vue"]]);

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJtYXBwaW5ncyI6Ijs7Ozs7Ozs7Ozs7Ozs7O0VBWUksT0FBTTtBQUFBLEVBQ04sTUFBSztBQUFBLEVBQ0wsYUFBVTs7OztFQVFSLE9BQU07Ozs7RUFNTixPQUFNOzs7O0VBV04sT0FBTTs7O3VCQTVCVixvQkFnQ1UsV0FoQ1YsWUFnQ1U7QUFBQSw4QkEzQlI7QUFBQSxNQUVJO0FBQUEsUUFGRCxPQUFNLFVBQVM7QUFBQSxNQUFDO0FBQUEsTUFFbkI7QUFBQTtBQUFBO0FBQUEsSUFDQTtBQUFBLE1BQTRCO0FBQUE7QUFBQSx1QkFBckIsZUFBUSxLQUFLO0FBQUE7QUFBQTtBQUFBO0FBQUEsSUFFWixlQUFRLHNCQURoQjtBQUFBLE1BS0k7QUFBQSxNQUxKO0FBQUEsTUFLSSxpQkFEQyxlQUFRLElBQUk7QUFBQTtBQUFBO0FBQUE7SUFHVCxlQUFRLGNBQWMsZUFBUSxXQUFXLFNBQU0sbUJBRHZELG9CQVVLLE1BVkwsWUFVSztBQUFBLHlCQU5IO0FBQUEsUUFLSztBQUFBO0FBQUEsb0JBSmlCLGVBQVEsWUFBVSxDQUEvQixjQUFTOytCQURsQixvQkFLSztBQUFBLFlBSEYsS0FBRyxHQUFLLFVBQVUsS0FBSyxJQUFJLFVBQVUsSUFBSTtBQUFBO1lBRTFDO0FBQUEsY0FBc0M7QUFBQTtBQUFBLCtCQUEzQixVQUFVLEtBQUs7QUFBQTtBQUFBO0FBQUE7QUFBQTtjQUFZLFdBQUMsaUJBQUcsVUFBVSxPQUFPO0FBQUE7QUFBQTtBQUFBO0FBQUE7Ozs7OztJQUl2RCxlQUFRLDJCQURoQjtBQUFBLE1BS0k7QUFBQSxNQUxKO0FBQUEsTUFHQyxvQ0FDTSxpQkFBRyxlQUFRLFNBQVM7QUFBQTtBQUFBO0FBQUEiLCJuYW1lcyI6W10sImlnbm9yZUxpc3QiOltdLCJzb3VyY2VzIjpbIlByb2JsZW1TdW1tYXJ5LnZ1ZSJdLCJzb3VyY2VzQ29udGVudCI6WyI8c2NyaXB0IHNldHVwIGxhbmc9XCJ0c1wiPlxuaW1wb3J0IHR5cGUgeyBQcm9ibGVtRGV0YWlscyB9IGZyb20gJy4uL2NvcmUvdHlwZXMnO1xuXG5pbnRlcmZhY2UgUHJvcHMge1xuICBwcm9ibGVtOiBQcm9ibGVtRGV0YWlscztcbn1cblxuZGVmaW5lUHJvcHM8UHJvcHM+KCk7XG48L3NjcmlwdD5cblxuPHRlbXBsYXRlPlxuICA8c2VjdGlvblxuICAgIGNsYXNzPVwicHJvYmxlbS1zdW1tYXJ5XCJcbiAgICByb2xlPVwiYWxlcnRcIlxuICAgIGFyaWEtbGl2ZT1cImFzc2VydGl2ZVwiXG4gID5cbiAgICA8cCBjbGFzcz1cImV5ZWJyb3dcIj5cbiAgICAgIOivt+axguacquWujOaIkFxuICAgIDwvcD5cbiAgICA8aDI+e3sgcHJvYmxlbS50aXRsZSB9fTwvaDI+XG4gICAgPHBcbiAgICAgIHYtaWY9XCJwcm9ibGVtLmNvZGVcIlxuICAgICAgY2xhc3M9XCJwcm9ibGVtLXN1bW1hcnlfX2NvZGVcIlxuICAgID5cbiAgICAgIHt7IHByb2JsZW0uY29kZSB9fVxuICAgIDwvcD5cbiAgICA8dWxcbiAgICAgIHYtaWY9XCJwcm9ibGVtLnZpb2xhdGlvbnMgJiYgcHJvYmxlbS52aW9sYXRpb25zLmxlbmd0aCA+IDBcIlxuICAgICAgY2xhc3M9XCJwcm9ibGVtLXN1bW1hcnlfX3Zpb2xhdGlvbnNcIlxuICAgID5cbiAgICAgIDxsaVxuICAgICAgICB2LWZvcj1cInZpb2xhdGlvbiBpbiBwcm9ibGVtLnZpb2xhdGlvbnNcIlxuICAgICAgICA6a2V5PVwiYCR7dmlvbGF0aW9uLmZpZWxkfS0ke3Zpb2xhdGlvbi5jb2RlfWBcIlxuICAgICAgPlxuICAgICAgICA8c3Ryb25nPnt7IHZpb2xhdGlvbi5maWVsZCB9fTwvc3Ryb25nPu+8mnt7IHZpb2xhdGlvbi5tZXNzYWdlIH19XG4gICAgICA8L2xpPlxuICAgIDwvdWw+XG4gICAgPHBcbiAgICAgIHYtaWY9XCJwcm9ibGVtLnJlcXVlc3RJZFwiXG4gICAgICBjbGFzcz1cInByb2JsZW0tc3VtbWFyeV9fcmVxdWVzdC1pZFwiXG4gICAgPlxuICAgICAg6K+35rGC57yW5Y+377yae3sgcHJvYmxlbS5yZXF1ZXN0SWQgfX1cbiAgICA8L3A+XG4gIDwvc2VjdGlvbj5cbjwvdGVtcGxhdGU+XG4iXSwiZmlsZSI6Ii9ob21lL2RvbmdsaTkxMS9tdWx0aWNhX3dvcmtzcGFjZXMvam95aG8tMWEzOTAxN2JmMDZmL2pveWhvLTM1LTQ5YmI4ZjIxOTAxYi93b3JrdHJlZS9hcHBzL3dlYi9zcmMvdWkvUHJvYmxlbVN1bW1hcnkudnVlIn0=