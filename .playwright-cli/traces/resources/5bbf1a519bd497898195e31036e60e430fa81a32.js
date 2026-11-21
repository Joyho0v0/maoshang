import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/ui/QuantityText.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { formatQuantity } from "/src/core/formatters.ts";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "QuantityText",
  props: {
    value: { type: [String, Object], required: true },
    unit: { type: String, required: true }
  },
  setup(__props, { expose: __expose }) {
    __expose();
    const props = __props;
    const __returned__ = { props, get formatQuantity() {
      return formatQuantity;
    } };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
import { toDisplayString as _toDisplayString, openBlock as _openBlock, createElementBlock as _createElementBlock } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
const _hoisted_1 = { class: "quantity-text" };
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return _openBlock(), _createElementBlock(
    "span",
    _hoisted_1,
    _toDisplayString($setup.formatQuantity($setup.props.value, $setup.props.unit)),
    1
    /* TEXT */
  );
}
_sfc_main.__hmrId = "611649ae";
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-d68c98f7a405/worktree/apps/web/src/ui/QuantityText.vue"]]);

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJtYXBwaW5ncyI6IjtBQUNBLFNBQVMsc0JBQTBDOzs7Ozs7Ozs7QUFPbkQsVUFBTSxRQUFROzs7Ozs7Ozs7cUJBSU4sT0FBTSxnQkFBZTs7dUJBQTNCO0FBQUEsSUFBZ0Y7QUFBQSxJQUFoRjtBQUFBLElBQWdGLGlCQUFqRCxzQkFBZSxhQUFNLE9BQU8sYUFBTSxJQUFJO0FBQUE7QUFBQTtBQUFBIiwibmFtZXMiOltdLCJpZ25vcmVMaXN0IjpbXSwic291cmNlcyI6WyJRdWFudGl0eVRleHQudnVlIl0sInNvdXJjZXNDb250ZW50IjpbIjxzY3JpcHQgc2V0dXAgbGFuZz1cInRzXCI+XG5pbXBvcnQgeyBmb3JtYXRRdWFudGl0eSwgdHlwZSBEZWNpbWFsU3RyaW5nIH0gZnJvbSAnLi4vY29yZS9mb3JtYXR0ZXJzJztcblxuaW50ZXJmYWNlIFByb3BzIHtcbiAgdmFsdWU6IERlY2ltYWxTdHJpbmc7XG4gIHVuaXQ6IHN0cmluZztcbn1cblxuY29uc3QgcHJvcHMgPSBkZWZpbmVQcm9wczxQcm9wcz4oKTtcbjwvc2NyaXB0PlxuXG48dGVtcGxhdGU+XG4gIDxzcGFuIGNsYXNzPVwicXVhbnRpdHktdGV4dFwiPnt7IGZvcm1hdFF1YW50aXR5KHByb3BzLnZhbHVlLCBwcm9wcy51bml0KSB9fTwvc3Bhbj5cbjwvdGVtcGxhdGU+XG4iXSwiZmlsZSI6Ii9ob21lL2RvbmdsaTkxMS9tdWx0aWNhX3dvcmtzcGFjZXMvam95aG8tMWEzOTAxN2JmMDZmL2pveWhvLTM1LWQ2OGM5OGY3YTQwNS93b3JrdHJlZS9hcHBzL3dlYi9zcmMvdWkvUXVhbnRpdHlUZXh0LnZ1ZSJ9