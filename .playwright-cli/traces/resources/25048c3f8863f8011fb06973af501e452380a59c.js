import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/App.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import AppShell from "/src/ui/AppShell.vue";
import GlobalErrorBoundary from "/src/ui/GlobalErrorBoundary.vue";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "App",
  setup(__props, { expose: __expose }) {
    __expose();
    const __returned__ = { AppShell, GlobalErrorBoundary };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
import { createVNode as _createVNode, withCtx as _withCtx, openBlock as _openBlock, createBlock as _createBlock } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return _openBlock(), _createBlock($setup["GlobalErrorBoundary"], null, {
    default: _withCtx(() => [
      _createVNode($setup["AppShell"])
    ]),
    _: 1
    /* STABLE */
  });
}
_sfc_main.__hmrId = "7a7a37b1";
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-d68c98f7a405/worktree/apps/web/src/App.vue"]]);

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJtYXBwaW5ncyI6IjtBQUNBLE9BQU8sY0FBYztBQUNyQixPQUFPLHlCQUF5Qjs7Ozs7Ozs7Ozs7O3VCQUk5QixhQUVzQjtBQUFBLHNCQURwQixNQUFZO0FBQUEsTUFBWixhQUFZO0FBQUEiLCJuYW1lcyI6W10sImlnbm9yZUxpc3QiOltdLCJzb3VyY2VzIjpbIkFwcC52dWUiXSwic291cmNlc0NvbnRlbnQiOlsiPHNjcmlwdCBzZXR1cCBsYW5nPVwidHNcIj5cbmltcG9ydCBBcHBTaGVsbCBmcm9tICcuL3VpL0FwcFNoZWxsLnZ1ZSc7XG5pbXBvcnQgR2xvYmFsRXJyb3JCb3VuZGFyeSBmcm9tICcuL3VpL0dsb2JhbEVycm9yQm91bmRhcnkudnVlJztcbjwvc2NyaXB0PlxuXG48dGVtcGxhdGU+XG4gIDxHbG9iYWxFcnJvckJvdW5kYXJ5PlxuICAgIDxBcHBTaGVsbCAvPlxuICA8L0dsb2JhbEVycm9yQm91bmRhcnk+XG48L3RlbXBsYXRlPlxuIl0sImZpbGUiOiIvaG9tZS9kb25nbGk5MTEvbXVsdGljYV93b3Jrc3BhY2VzL2pveWhvLTFhMzkwMTdiZjA2Zi9qb3loby0zNS1kNjhjOThmN2E0MDUvd29ya3RyZWUvYXBwcy93ZWIvc3JjL0FwcC52dWUifQ==