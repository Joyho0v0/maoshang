import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/ui/ConflictDialog.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=0d21b3aa";
import Dialog from "/src/ui/Dialog.vue";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "ConflictDialog",
  props: {
    open: { type: Boolean, required: true },
    title: { type: String, required: false, default: "\u5185\u5BB9\u5DF2\u66F4\u65B0" },
    currentVersion: { type: null, required: false, default: 0 },
    currentEtag: { type: null, required: false, default: "" },
    requestId: { type: null, required: false, default: "" }
  },
  emits: ["refresh", "close"],
  setup(__props, { expose: __expose, emit: __emit }) {
    __expose();
    const props = __props;
    const emit = __emit;
    const __returned__ = { props, emit, Dialog };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
import { createElementVNode as _createElementVNode, toDisplayString as _toDisplayString, openBlock as _openBlock, createElementBlock as _createElementBlock, createCommentVNode as _createCommentVNode, withCtx as _withCtx, createBlock as _createBlock } from "/node_modules/.vite/deps/vue.js?v=0d21b3aa";
const _hoisted_1 = {
  key: 0,
  class: "conflict-dialog__version"
};
const _hoisted_2 = {
  key: 1,
  class: "conflict-dialog__version"
};
const _hoisted_3 = {
  key: 2,
  class: "conflict-dialog__request-id"
};
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return _openBlock(), _createBlock($setup["Dialog"], {
    open: $props.open,
    title: $setup.props.title,
    onClose: _cache[1] || (_cache[1] = ($event) => $setup.emit("close"))
  }, {
    actions: _withCtx(() => [
      _createElementVNode("button", {
        class: "button",
        type: "button",
        "aria-label": "\u5237\u65B0\u540E\u91CD\u505A",
        onClick: _cache[0] || (_cache[0] = ($event) => $setup.emit("refresh"))
      }, " \u5237\u65B0\u540E\u91CD\u505A ")
    ]),
    default: _withCtx(() => [
      _cache[2] || (_cache[2] = _createElementVNode(
        "p",
        null,
        "\u670D\u52A1\u5668\u4E0A\u7684\u5185\u5BB9\u5DF2\u7ECF\u53D8\u5316\u3002\u8BF7\u5237\u65B0\u540E\u91CD\u505A\u4F60\u7684\u64CD\u4F5C\u3002",
        -1
        /* CACHED */
      )),
      $setup.props.currentVersion > 0 ? (_openBlock(), _createElementBlock(
        "p",
        _hoisted_1,
        " \u5F53\u524D\u7248\u672C\uFF1A" + _toDisplayString($setup.props.currentVersion),
        1
        /* TEXT */
      )) : _createCommentVNode("v-if", true),
      $setup.props.currentEtag ? (_openBlock(), _createElementBlock(
        "p",
        _hoisted_2,
        " \u5F53\u524D ETag\uFF1A" + _toDisplayString($setup.props.currentEtag),
        1
        /* TEXT */
      )) : _createCommentVNode("v-if", true),
      $setup.props.requestId ? (_openBlock(), _createElementBlock(
        "p",
        _hoisted_3,
        " \u8BF7\u6C42\u7F16\u53F7\uFF1A" + _toDisplayString($setup.props.requestId),
        1
        /* TEXT */
      )) : _createCommentVNode("v-if", true)
    ]),
    _: 1
    /* STABLE */
  }, 8, ["open", "title"]);
}
_sfc_main.__hmrId = "e9456196";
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-49bb8f21901b/worktree/apps/web/src/ui/ConflictDialog.vue"]]);

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJtYXBwaW5ncyI6IjtBQUNBLE9BQU8sWUFBWTs7Ozs7Ozs7Ozs7OztBQVVuQixVQUFNLFFBQVE7QUFNZCxVQUFNLE9BQU87Ozs7Ozs7OztFQVlQLE9BQU07Ozs7RUFNTixPQUFNOzs7O0VBTU4sT0FBTTs7O3VCQXBCVixhQWtDUztBQUFBLElBakNOLE1BQU07QUFBQSxJQUNOLE9BQU8sYUFBTTtBQUFBLElBQ2IsU0FBSyxzQ0FBRSxZQUFJO0FBQUE7SUFxQkQsU0FBTyxTQUNoQixNQU9TO0FBQUEsTUFQVCxvQkFPUztBQUFBLFFBTlAsT0FBTTtBQUFBLFFBQ04sTUFBSztBQUFBLFFBQ0wsY0FBVztBQUFBLFFBQ1YsU0FBSyxzQ0FBRSxZQUFJO0FBQUEsU0FDYixrQ0FFRDtBQUFBO3NCQTNCRixNQUE4QjtBQUFBLGdDQUE5QjtBQUFBLFFBQThCO0FBQUE7QUFBQSxRQUEzQjtBQUFBLFFBQXVCO0FBQUE7QUFBQTtBQUFBLE1BRWxCLGFBQU0saUJBQWMsbUJBRDVCO0FBQUEsUUFLSTtBQUFBLFFBTEo7QUFBQSxRQUdDLG9DQUNNLGlCQUFHLGFBQU0sY0FBYztBQUFBO0FBQUE7QUFBQTtNQUd0QixhQUFNLDZCQURkO0FBQUEsUUFLSTtBQUFBLFFBTEo7QUFBQSxRQUdDLDZCQUNTLGlCQUFHLGFBQU0sV0FBVztBQUFBO0FBQUE7QUFBQTtNQUd0QixhQUFNLDJCQURkO0FBQUEsUUFLSTtBQUFBLFFBTEo7QUFBQSxRQUdDLG9DQUNNLGlCQUFHLGFBQU0sU0FBUztBQUFBO0FBQUE7QUFBQSIsIm5hbWVzIjpbXSwiaWdub3JlTGlzdCI6W10sInNvdXJjZXMiOlsiQ29uZmxpY3REaWFsb2cudnVlIl0sInNvdXJjZXNDb250ZW50IjpbIjxzY3JpcHQgc2V0dXAgbGFuZz1cInRzXCI+XG5pbXBvcnQgRGlhbG9nIGZyb20gJy4vRGlhbG9nLnZ1ZSc7XG5cbmludGVyZmFjZSBQcm9wcyB7XG4gIG9wZW46IGJvb2xlYW47XG4gIHRpdGxlPzogc3RyaW5nO1xuICBjdXJyZW50VmVyc2lvbj86IG51bWJlciB8IHVuZGVmaW5lZDtcbiAgY3VycmVudEV0YWc/OiBzdHJpbmcgfCB1bmRlZmluZWQ7XG4gIHJlcXVlc3RJZD86IHN0cmluZyB8IHVuZGVmaW5lZDtcbn1cblxuY29uc3QgcHJvcHMgPSB3aXRoRGVmYXVsdHMoZGVmaW5lUHJvcHM8UHJvcHM+KCksIHtcbiAgdGl0bGU6ICflhoXlrrnlt7Lmm7TmlrAnLFxuICBjdXJyZW50VmVyc2lvbjogMCxcbiAgY3VycmVudEV0YWc6ICcnLFxuICByZXF1ZXN0SWQ6ICcnLFxufSk7XG5jb25zdCBlbWl0ID0gZGVmaW5lRW1pdHM8eyByZWZyZXNoOiBbXTsgY2xvc2U6IFtdIH0+KCk7XG48L3NjcmlwdD5cblxuPHRlbXBsYXRlPlxuICA8RGlhbG9nXG4gICAgOm9wZW49XCJvcGVuXCJcbiAgICA6dGl0bGU9XCJwcm9wcy50aXRsZVwiXG4gICAgQGNsb3NlPVwiZW1pdCgnY2xvc2UnKVwiXG4gID5cbiAgICA8cD7mnI3liqHlmajkuIrnmoTlhoXlrrnlt7Lnu4/lj5jljJbjgILor7fliLfmlrDlkI7ph43lgZrkvaDnmoTmk43kvZzjgII8L3A+XG4gICAgPHBcbiAgICAgIHYtaWY9XCJwcm9wcy5jdXJyZW50VmVyc2lvbiA+IDBcIlxuICAgICAgY2xhc3M9XCJjb25mbGljdC1kaWFsb2dfX3ZlcnNpb25cIlxuICAgID5cbiAgICAgIOW9k+WJjeeJiOacrO+8mnt7IHByb3BzLmN1cnJlbnRWZXJzaW9uIH19XG4gICAgPC9wPlxuICAgIDxwXG4gICAgICB2LWlmPVwicHJvcHMuY3VycmVudEV0YWdcIlxuICAgICAgY2xhc3M9XCJjb25mbGljdC1kaWFsb2dfX3ZlcnNpb25cIlxuICAgID5cbiAgICAgIOW9k+WJjSBFVGFn77yae3sgcHJvcHMuY3VycmVudEV0YWcgfX1cbiAgICA8L3A+XG4gICAgPHBcbiAgICAgIHYtaWY9XCJwcm9wcy5yZXF1ZXN0SWRcIlxuICAgICAgY2xhc3M9XCJjb25mbGljdC1kaWFsb2dfX3JlcXVlc3QtaWRcIlxuICAgID5cbiAgICAgIOivt+axgue8luWPt++8mnt7IHByb3BzLnJlcXVlc3RJZCB9fVxuICAgIDwvcD5cbiAgICA8dGVtcGxhdGUgI2FjdGlvbnM+XG4gICAgICA8YnV0dG9uXG4gICAgICAgIGNsYXNzPVwiYnV0dG9uXCJcbiAgICAgICAgdHlwZT1cImJ1dHRvblwiXG4gICAgICAgIGFyaWEtbGFiZWw9XCLliLfmlrDlkI7ph43lgZpcIlxuICAgICAgICBAY2xpY2s9XCJlbWl0KCdyZWZyZXNoJylcIlxuICAgICAgPlxuICAgICAgICDliLfmlrDlkI7ph43lgZpcbiAgICAgIDwvYnV0dG9uPlxuICAgIDwvdGVtcGxhdGU+XG4gIDwvRGlhbG9nPlxuPC90ZW1wbGF0ZT5cbiJdLCJmaWxlIjoiL2hvbWUvZG9uZ2xpOTExL211bHRpY2Ffd29ya3NwYWNlcy9qb3loby0xYTM5MDE3YmYwNmYvam95aG8tMzUtNDliYjhmMjE5MDFiL3dvcmt0cmVlL2FwcHMvd2ViL3NyYy91aS9Db25mbGljdERpYWxvZy52dWUifQ==