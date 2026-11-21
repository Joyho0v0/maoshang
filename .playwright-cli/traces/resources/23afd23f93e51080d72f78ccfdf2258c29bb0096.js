import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/ui/CapabilityGate.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { computed } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { canUseCapability } from "/src/core/capabilities.ts";
import { createUiId } from "/src/ui/focus-management.ts";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "CapabilityGate",
  props: {
    capabilities: { type: Array, required: true },
    capability: { type: [String, Array], required: false, default: "" },
    mode: { type: String, required: false, default: "all" },
    allowedTransitions: { type: Array, required: false, default: () => [] },
    transition: { type: String, required: false, default: "" },
    display: { type: String, required: false, default: "hide" },
    reason: { type: String, required: false, default: "\u5F53\u524D\u8EAB\u4EFD\u6216\u8D44\u6E90\u72B6\u6001\u4E0D\u5141\u8BB8\u6B64\u64CD\u4F5C\u3002" }
  },
  setup(__props, { expose: __expose }) {
    __expose();
    const props = __props;
    const allowed = computed(() => canUseCapability({
      capabilities: props.capabilities,
      ...props.capability.length > 0 ? { required: props.capability } : {},
      mode: props.mode,
      allowedTransitions: props.allowedTransitions,
      ...props.transition.length > 0 ? { transition: props.transition } : {}
    }));
    const reasonId = createUiId("capability-reason");
    const __returned__ = { props, allowed, reasonId };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
import { renderSlot as _renderSlot, toDisplayString as _toDisplayString, createElementVNode as _createElementVNode, openBlock as _openBlock, createElementBlock as _createElementBlock } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
const _hoisted_1 = ["aria-describedby"];
const _hoisted_2 = ["id"];
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return $setup.allowed ? _renderSlot(_ctx.$slots, "default", {}, void 0, void 0, 0) : $props.display === "disable" ? (_openBlock(), _createElementBlock("span", {
    key: 1,
    class: "capability-gate capability-gate--disabled",
    role: "group",
    "aria-disabled": "true",
    "aria-describedby": $setup.reasonId
  }, [
    _renderSlot(_ctx.$slots, "default", {
      disabled: true,
      reasonId: $setup.reasonId,
      reason: $props.reason
    }),
    _createElementVNode("span", {
      id: $setup.reasonId,
      class: "capability-gate__reason",
      role: "note"
    }, _toDisplayString($props.reason), 9, _hoisted_2)
  ], 8, _hoisted_1)) : _renderSlot(_ctx.$slots, "forbidden", {}, () => [
    _cache[0] || (_cache[0] = _createElementVNode(
      "span",
      { class: "capability-gate__fallback" },
      "\u5F53\u524D\u8EAB\u4EFD\u65E0\u6743\u6267\u884C\u6B64\u64CD\u4F5C\u3002",
      -1
      /* CACHED */
    ))
  ], void 0, 2);
}
_sfc_main.__hmrId = "57531d5b";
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-d68c98f7a405/worktree/apps/web/src/ui/CapabilityGate.vue"]]);

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJtYXBwaW5ncyI6IjtBQUNBLFNBQVMsZ0JBQWdCO0FBRXpCLFNBQVMsd0JBQXdCO0FBQ2pDLFNBQVMsa0JBQWtCOzs7Ozs7Ozs7Ozs7OztBQVkzQixVQUFNLFFBQVE7QUFRZCxVQUFNLFVBQVUsU0FBUyxNQUFNLGlCQUFpQjtBQUFBLE1BQzlDLGNBQWMsTUFBTTtBQUFBLE1BQ3BCLEdBQUksTUFBTSxXQUFXLFNBQVMsSUFBSSxFQUFFLFVBQVUsTUFBTSxXQUFXLElBQUksQ0FBQztBQUFBLE1BQ3BFLE1BQU0sTUFBTTtBQUFBLE1BQ1osb0JBQW9CLE1BQU07QUFBQSxNQUMxQixHQUFJLE1BQU0sV0FBVyxTQUFTLElBQUksRUFBRSxZQUFZLE1BQU0sV0FBVyxJQUFJLENBQUM7QUFBQSxJQUN4RSxDQUFDLENBQUM7QUFDRixVQUFNLFdBQVcsV0FBVyxtQkFBbUI7Ozs7Ozs7Ozs7U0FJakMsaUJBQVosWUFBdUIsaURBRVYsbUJBQU8sMkJBRHBCLG9CQW1CTztBQUFBO0lBakJMLE9BQU07QUFBQSxJQUNOLE1BQUs7QUFBQSxJQUNMLGlCQUFjO0FBQUEsSUFDYixvQkFBa0I7QUFBQTtJQUVuQixZQUlFO0FBQUEsTUFIQyxVQUFVO0FBQUEsTUFDVixVQUFXO0FBQUEsTUFDWCxRQUFRO0FBQUE7SUFFWCxvQkFNTztBQUFBLE1BTEosSUFBSTtBQUFBLE1BQ0wsT0FBTTtBQUFBLE1BQ04sTUFBSztBQUFBLHdCQUVGLGFBQU07QUFBQSx1QkFHYixZQUtPLDhCQUxQLE1BS087QUFBQSw4QkFETDtBQUFBLE1BQTJEO0FBQUEsUUFBckQsT0FBTSw0QkFBMkI7QUFBQSxNQUFDO0FBQUEsTUFBWTtBQUFBO0FBQUE7QUFBQSIsIm5hbWVzIjpbXSwiaWdub3JlTGlzdCI6W10sInNvdXJjZXMiOlsiQ2FwYWJpbGl0eUdhdGUudnVlIl0sInNvdXJjZXNDb250ZW50IjpbIjxzY3JpcHQgc2V0dXAgbGFuZz1cInRzXCI+XG5pbXBvcnQgeyBjb21wdXRlZCB9IGZyb20gJ3Z1ZSc7XG5cbmltcG9ydCB7IGNhblVzZUNhcGFiaWxpdHkgfSBmcm9tICcuLi9jb3JlL2NhcGFiaWxpdGllcyc7XG5pbXBvcnQgeyBjcmVhdGVVaUlkIH0gZnJvbSAnLi9mb2N1cy1tYW5hZ2VtZW50JztcblxuaW50ZXJmYWNlIFByb3BzIHtcbiAgY2FwYWJpbGl0aWVzOiByZWFkb25seSBzdHJpbmdbXTtcbiAgY2FwYWJpbGl0eT86IHN0cmluZyB8IHJlYWRvbmx5IHN0cmluZ1tdO1xuICBtb2RlPzogJ2FsbCcgfCAnYW55JztcbiAgYWxsb3dlZFRyYW5zaXRpb25zPzogcmVhZG9ubHkgc3RyaW5nW107XG4gIHRyYW5zaXRpb24/OiBzdHJpbmc7XG4gIGRpc3BsYXk/OiAnaGlkZScgfCAnZGlzYWJsZSc7XG4gIHJlYXNvbj86IHN0cmluZztcbn1cblxuY29uc3QgcHJvcHMgPSB3aXRoRGVmYXVsdHMoZGVmaW5lUHJvcHM8UHJvcHM+KCksIHtcbiAgY2FwYWJpbGl0eTogJycsXG4gIG1vZGU6ICdhbGwnLFxuICBhbGxvd2VkVHJhbnNpdGlvbnM6ICgpID0+IFtdLFxuICB0cmFuc2l0aW9uOiAnJyxcbiAgZGlzcGxheTogJ2hpZGUnLFxuICByZWFzb246ICflvZPliY3ouqvku73miJbotYTmupDnirbmgIHkuI3lhYHorrjmraTmk43kvZzjgIInLFxufSk7XG5jb25zdCBhbGxvd2VkID0gY29tcHV0ZWQoKCkgPT4gY2FuVXNlQ2FwYWJpbGl0eSh7XG4gIGNhcGFiaWxpdGllczogcHJvcHMuY2FwYWJpbGl0aWVzLFxuICAuLi4ocHJvcHMuY2FwYWJpbGl0eS5sZW5ndGggPiAwID8geyByZXF1aXJlZDogcHJvcHMuY2FwYWJpbGl0eSB9IDoge30pLFxuICBtb2RlOiBwcm9wcy5tb2RlLFxuICBhbGxvd2VkVHJhbnNpdGlvbnM6IHByb3BzLmFsbG93ZWRUcmFuc2l0aW9ucyxcbiAgLi4uKHByb3BzLnRyYW5zaXRpb24ubGVuZ3RoID4gMCA/IHsgdHJhbnNpdGlvbjogcHJvcHMudHJhbnNpdGlvbiB9IDoge30pLFxufSkpO1xuY29uc3QgcmVhc29uSWQgPSBjcmVhdGVVaUlkKCdjYXBhYmlsaXR5LXJlYXNvbicpO1xuPC9zY3JpcHQ+XG5cbjx0ZW1wbGF0ZT5cbiAgPHNsb3Qgdi1pZj1cImFsbG93ZWRcIiAvPlxuICA8c3BhblxuICAgIHYtZWxzZS1pZj1cImRpc3BsYXkgPT09ICdkaXNhYmxlJ1wiXG4gICAgY2xhc3M9XCJjYXBhYmlsaXR5LWdhdGUgY2FwYWJpbGl0eS1nYXRlLS1kaXNhYmxlZFwiXG4gICAgcm9sZT1cImdyb3VwXCJcbiAgICBhcmlhLWRpc2FibGVkPVwidHJ1ZVwiXG4gICAgOmFyaWEtZGVzY3JpYmVkYnk9XCJyZWFzb25JZFwiXG4gID5cbiAgICA8c2xvdFxuICAgICAgOmRpc2FibGVkPVwidHJ1ZVwiXG4gICAgICA6cmVhc29uLWlkPVwicmVhc29uSWRcIlxuICAgICAgOnJlYXNvbj1cInJlYXNvblwiXG4gICAgLz5cbiAgICA8c3BhblxuICAgICAgOmlkPVwicmVhc29uSWRcIlxuICAgICAgY2xhc3M9XCJjYXBhYmlsaXR5LWdhdGVfX3JlYXNvblwiXG4gICAgICByb2xlPVwibm90ZVwiXG4gICAgPlxuICAgICAge3sgcmVhc29uIH19XG4gICAgPC9zcGFuPlxuICA8L3NwYW4+XG4gIDxzbG90XG4gICAgdi1lbHNlXG4gICAgbmFtZT1cImZvcmJpZGRlblwiXG4gID5cbiAgICA8c3BhbiBjbGFzcz1cImNhcGFiaWxpdHktZ2F0ZV9fZmFsbGJhY2tcIj7lvZPliY3ouqvku73ml6DmnYPmiafooYzmraTmk43kvZzjgII8L3NwYW4+XG4gIDwvc2xvdD5cbjwvdGVtcGxhdGU+XG4iXSwiZmlsZSI6Ii9ob21lL2RvbmdsaTkxMS9tdWx0aWNhX3dvcmtzcGFjZXMvam95aG8tMWEzOTAxN2JmMDZmL2pveWhvLTM1LWQ2OGM5OGY3YTQwNS93b3JrdHJlZS9hcHBzL3dlYi9zcmMvdWkvQ2FwYWJpbGl0eUdhdGUudnVlIn0=