import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/ui/MoneyText.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { formatMoney } from "/src/core/formatters.ts";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "MoneyText",
  props: {
    value: { type: [String, Object], required: true },
    currency: { type: String, required: true }
  },
  setup(__props, { expose: __expose }) {
    __expose();
    const props = __props;
    const __returned__ = { props, get formatMoney() {
      return formatMoney;
    } };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
import { toDisplayString as _toDisplayString, openBlock as _openBlock, createElementBlock as _createElementBlock } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
const _hoisted_1 = { class: "money-text" };
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return _openBlock(), _createElementBlock(
    "span",
    _hoisted_1,
    _toDisplayString($setup.formatMoney($setup.props.value, $setup.props.currency)),
    1
    /* TEXT */
  );
}
_sfc_main.__hmrId = "82e27a2b";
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-d68c98f7a405/worktree/apps/web/src/ui/MoneyText.vue"]]);

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJtYXBwaW5ncyI6IjtBQUNBLFNBQVMsbUJBQXVDOzs7Ozs7Ozs7QUFPaEQsVUFBTSxRQUFROzs7Ozs7Ozs7cUJBSU4sT0FBTSxhQUFZOzt1QkFBeEI7QUFBQSxJQUE4RTtBQUFBLElBQTlFO0FBQUEsSUFBOEUsaUJBQWxELG1CQUFZLGFBQU0sT0FBTyxhQUFNLFFBQVE7QUFBQTtBQUFBO0FBQUEiLCJuYW1lcyI6W10sImlnbm9yZUxpc3QiOltdLCJzb3VyY2VzIjpbIk1vbmV5VGV4dC52dWUiXSwic291cmNlc0NvbnRlbnQiOlsiPHNjcmlwdCBzZXR1cCBsYW5nPVwidHNcIj5cbmltcG9ydCB7IGZvcm1hdE1vbmV5LCB0eXBlIERlY2ltYWxTdHJpbmcgfSBmcm9tICcuLi9jb3JlL2Zvcm1hdHRlcnMnO1xuXG5pbnRlcmZhY2UgUHJvcHMge1xuICB2YWx1ZTogRGVjaW1hbFN0cmluZztcbiAgY3VycmVuY3k6IHN0cmluZztcbn1cblxuY29uc3QgcHJvcHMgPSBkZWZpbmVQcm9wczxQcm9wcz4oKTtcbjwvc2NyaXB0PlxuXG48dGVtcGxhdGU+XG4gIDxzcGFuIGNsYXNzPVwibW9uZXktdGV4dFwiPnt7IGZvcm1hdE1vbmV5KHByb3BzLnZhbHVlLCBwcm9wcy5jdXJyZW5jeSkgfX08L3NwYW4+XG48L3RlbXBsYXRlPlxuIl0sImZpbGUiOiIvaG9tZS9kb25nbGk5MTEvbXVsdGljYV93b3Jrc3BhY2VzL2pveWhvLTFhMzkwMTdiZjA2Zi9qb3loby0zNS1kNjhjOThmN2E0MDUvd29ya3RyZWUvYXBwcy93ZWIvc3JjL3VpL01vbmV5VGV4dC52dWUifQ==