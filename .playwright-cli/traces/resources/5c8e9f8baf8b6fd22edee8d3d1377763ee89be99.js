import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/ui/FormErrorSummary.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { nextTick, ref, watch } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { formErrorId } from "/src/ui/form-error.ts";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "FormErrorSummary",
  props: {
    errors: { type: Array, required: true },
    heading: { type: String, required: false, default: "\u8BF7\u68C0\u67E5\u4EE5\u4E0B\u5185\u5BB9" }
  },
  setup(__props, { expose: __expose }) {
    __expose();
    const props = __props;
    const summary = ref();
    watch(() => props.errors.length, (length, previousLength) => {
      if (previousLength === 0 && length > 0) {
        void nextTick(() => summary.value?.focus());
      }
    });
    const __returned__ = { props, summary, get formErrorId() {
      return formErrorId;
    } };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
import { toDisplayString as _toDisplayString, createElementVNode as _createElementVNode, renderList as _renderList, Fragment as _Fragment, openBlock as _openBlock, createElementBlock as _createElementBlock, createCommentVNode as _createCommentVNode } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
const _hoisted_1 = {
  key: 0,
  ref: "summary",
  class: "form-error-summary",
  role: "alert",
  "aria-live": "assertive",
  tabindex: "-1"
};
const _hoisted_2 = ["id", "href"];
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return $props.errors.length > 0 ? (_openBlock(), _createElementBlock(
    "section",
    _hoisted_1,
    [
      _createElementVNode(
        "h2",
        null,
        _toDisplayString($props.heading),
        1
        /* TEXT */
      ),
      _createElementVNode("ul", null, [
        (_openBlock(true), _createElementBlock(
          _Fragment,
          null,
          _renderList($props.errors, (error) => {
            return _openBlock(), _createElementBlock("li", {
              key: error.field
            }, [
              _createElementVNode("a", {
                id: $setup.formErrorId(error.field),
                href: `#${error.field}`
              }, _toDisplayString(error.message), 9, _hoisted_2)
            ]);
          }),
          128
          /* KEYED_FRAGMENT */
        ))
      ])
    ],
    512
    /* NEED_PATCH */
  )) : _createCommentVNode("v-if", true);
}
_sfc_main.__hmrId = "ded54e27";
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-d68c98f7a405/worktree/apps/web/src/ui/FormErrorSummary.vue"]]);

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJtYXBwaW5ncyI6IjtBQUNBLFNBQVMsVUFBVSxLQUFLLGFBQWE7QUFFckMsU0FBUyxtQkFBbUI7Ozs7Ozs7OztBQVk1QixVQUFNLFFBQVE7QUFFZCxVQUFNLFVBQVUsSUFBaUI7QUFFakMsVUFBTSxNQUFNLE1BQU0sT0FBTyxRQUFRLENBQUMsUUFBUSxtQkFBbUI7QUFDM0QsVUFBSSxtQkFBbUIsS0FBSyxTQUFTLEdBQUc7QUFDdEMsYUFBSyxTQUFTLE1BQU0sUUFBUSxPQUFPLE1BQU0sQ0FBQztBQUFBLE1BQzVDO0FBQUEsSUFDRixDQUFDOzs7Ozs7Ozs7OztFQU9HLEtBQUk7QUFBQSxFQUNKLE9BQU07QUFBQSxFQUNOLE1BQUs7QUFBQSxFQUNMLGFBQVU7QUFBQSxFQUNWLFVBQVM7Ozs7U0FMSCxjQUFPLFNBQU0sbUJBRHJCO0FBQUEsSUFzQlU7QUFBQSxJQXRCVjtBQUFBLElBc0JVO0FBQUEsTUFkUjtBQUFBLFFBQXNCO0FBQUE7QUFBQSx5QkFBZixjQUFPO0FBQUE7QUFBQTtBQUFBO0FBQUEsTUFDZCxvQkFZSztBQUFBLDJCQVhIO0FBQUEsVUFVSztBQUFBO0FBQUEsc0JBVGEsZUFBTSxDQUFmLFVBQUs7aUNBRGQsb0JBVUs7QUFBQSxjQVJGLEtBQUssTUFBTTtBQUFBO2NBRVosb0JBS0k7QUFBQSxnQkFKRCxJQUFJLG1CQUFZLE1BQU0sS0FBSztBQUFBLGdCQUMzQixNQUFJLElBQU0sTUFBTSxLQUFLO0FBQUEsa0NBRW5CLE1BQU0sT0FBTztBQUFBIiwibmFtZXMiOltdLCJpZ25vcmVMaXN0IjpbXSwic291cmNlcyI6WyJGb3JtRXJyb3JTdW1tYXJ5LnZ1ZSJdLCJzb3VyY2VzQ29udGVudCI6WyI8c2NyaXB0IHNldHVwIGxhbmc9XCJ0c1wiPlxuaW1wb3J0IHsgbmV4dFRpY2ssIHJlZiwgd2F0Y2ggfSBmcm9tICd2dWUnO1xuXG5pbXBvcnQgeyBmb3JtRXJyb3JJZCB9IGZyb20gJy4vZm9ybS1lcnJvcic7XG5cbmludGVyZmFjZSBGb3JtRXJyb3Ige1xuICByZWFkb25seSBmaWVsZDogc3RyaW5nO1xuICByZWFkb25seSBtZXNzYWdlOiBzdHJpbmc7XG59XG5cbmludGVyZmFjZSBQcm9wcyB7XG4gIGVycm9yczogcmVhZG9ubHkgRm9ybUVycm9yW107XG4gIGhlYWRpbmc/OiBzdHJpbmc7XG59XG5cbmNvbnN0IHByb3BzID0gd2l0aERlZmF1bHRzKGRlZmluZVByb3BzPFByb3BzPigpLCB7IGhlYWRpbmc6ICfor7fmo4Dmn6Xku6XkuIvlhoXlrrknIH0pO1xudHlwZSBIdG1sRWxlbWVudCA9IEluc3RhbmNlVHlwZTx0eXBlb2YgZ2xvYmFsVGhpcy5IVE1MRWxlbWVudD47XG5jb25zdCBzdW1tYXJ5ID0gcmVmPEh0bWxFbGVtZW50PigpO1xuXG53YXRjaCgoKSA9PiBwcm9wcy5lcnJvcnMubGVuZ3RoLCAobGVuZ3RoLCBwcmV2aW91c0xlbmd0aCkgPT4ge1xuICBpZiAocHJldmlvdXNMZW5ndGggPT09IDAgJiYgbGVuZ3RoID4gMCkge1xuICAgIHZvaWQgbmV4dFRpY2soKCkgPT4gc3VtbWFyeS52YWx1ZT8uZm9jdXMoKSk7XG4gIH1cbn0pO1xuXG48L3NjcmlwdD5cblxuPHRlbXBsYXRlPlxuICA8c2VjdGlvblxuICAgIHYtaWY9XCJlcnJvcnMubGVuZ3RoID4gMFwiXG4gICAgcmVmPVwic3VtbWFyeVwiXG4gICAgY2xhc3M9XCJmb3JtLWVycm9yLXN1bW1hcnlcIlxuICAgIHJvbGU9XCJhbGVydFwiXG4gICAgYXJpYS1saXZlPVwiYXNzZXJ0aXZlXCJcbiAgICB0YWJpbmRleD1cIi0xXCJcbiAgPlxuICAgIDxoMj57eyBoZWFkaW5nIH19PC9oMj5cbiAgICA8dWw+XG4gICAgICA8bGlcbiAgICAgICAgdi1mb3I9XCJlcnJvciBpbiBlcnJvcnNcIlxuICAgICAgICA6a2V5PVwiZXJyb3IuZmllbGRcIlxuICAgICAgPlxuICAgICAgICA8YVxuICAgICAgICAgIDppZD1cImZvcm1FcnJvcklkKGVycm9yLmZpZWxkKVwiXG4gICAgICAgICAgOmhyZWY9XCJgIyR7ZXJyb3IuZmllbGR9YFwiXG4gICAgICAgID5cbiAgICAgICAgICB7eyBlcnJvci5tZXNzYWdlIH19XG4gICAgICAgIDwvYT5cbiAgICAgIDwvbGk+XG4gICAgPC91bD5cbiAgPC9zZWN0aW9uPlxuPC90ZW1wbGF0ZT5cbiJdLCJmaWxlIjoiL2hvbWUvZG9uZ2xpOTExL211bHRpY2Ffd29ya3NwYWNlcy9qb3loby0xYTM5MDE3YmYwNmYvam95aG8tMzUtZDY4Yzk4ZjdhNDA1L3dvcmt0cmVlL2FwcHMvd2ViL3NyYy91aS9Gb3JtRXJyb3JTdW1tYXJ5LnZ1ZSJ9