import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/ui/Drawer.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { nextTick, onBeforeUnmount, ref, watch } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import {
  createUiId,
  focusFirst,
  restoreFocus,
  trapFocus
} from "/src/ui/focus-management.ts";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "Drawer",
  props: {
    open: { type: Boolean, required: true },
    title: { type: String, required: true },
    closeLabel: { type: String, required: false, default: "\u5173\u95ED" },
    description: { type: String, required: false, default: "" },
    busy: { type: Boolean, required: false, default: false }
  },
  emits: ["close"],
  setup(__props, { expose: __expose, emit: __emit }) {
    __expose();
    const props = __props;
    const emit = __emit;
    const drawer = ref();
    let opener = null;
    const titleId = createUiId("drawer-title");
    const descriptionId = createUiId("drawer-description");
    watch(() => props.open, (open) => {
      if (open) {
        opener = globalThis.document.activeElement instanceof globalThis.HTMLElement ? globalThis.document.activeElement : null;
        void nextTick(() => {
          if (drawer.value) focusFirst(drawer.value);
        });
      } else {
        restoreFocus(opener);
        opener = null;
      }
    }, { immediate: true });
    onBeforeUnmount(() => {
      if (props.open) restoreFocus(opener);
    });
    function requestClose() {
      if (!props.busy) emit("close");
    }
    function onKeydown(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        requestClose();
        return;
      }
      if (drawer.value) trapFocus(drawer.value, event);
    }
    const __returned__ = { props, emit, drawer, get opener() {
      return opener;
    }, set opener(v) {
      opener = v;
    }, titleId, descriptionId, requestClose, onKeydown };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
import { toDisplayString as _toDisplayString, createElementVNode as _createElementVNode, openBlock as _openBlock, createElementBlock as _createElementBlock, createCommentVNode as _createCommentVNode, renderSlot as _renderSlot, withModifiers as _withModifiers } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
const _hoisted_1 = ["aria-labelledby", "aria-describedby", "aria-busy"];
const _hoisted_2 = { class: "drawer__header" };
const _hoisted_3 = ["id"];
const _hoisted_4 = ["aria-label", "disabled"];
const _hoisted_5 = ["id"];
const _hoisted_6 = { class: "drawer__body" };
const _hoisted_7 = {
  key: 1,
  class: "drawer__actions"
};
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return $props.open ? (_openBlock(), _createElementBlock("div", {
    key: 0,
    class: "drawer-backdrop",
    onClick: _withModifiers($setup.requestClose, ["self"])
  }, [
    _createElementVNode("aside", {
      ref: "drawer",
      class: "drawer",
      role: "dialog",
      "aria-modal": "true",
      "aria-labelledby": $setup.titleId,
      "aria-describedby": $props.description ? $setup.descriptionId : void 0,
      "aria-busy": $props.busy ? "true" : void 0,
      tabindex: "-1",
      onKeydown: $setup.onKeydown
    }, [
      _createElementVNode("header", _hoisted_2, [
        _createElementVNode("h2", { id: $setup.titleId }, _toDisplayString($props.title), 9, _hoisted_3),
        _createElementVNode("button", {
          class: "icon-button",
          type: "button",
          "aria-label": $props.closeLabel,
          disabled: $props.busy,
          onClick: $setup.requestClose
        }, " \xD7 ", 8, _hoisted_4)
      ]),
      $props.description ? (_openBlock(), _createElementBlock("p", {
        key: 0,
        id: $setup.descriptionId,
        class: "drawer__description"
      }, _toDisplayString($props.description), 9, _hoisted_5)) : _createCommentVNode("v-if", true),
      _createElementVNode("div", _hoisted_6, [
        _renderSlot(_ctx.$slots, "default")
      ]),
      _ctx.$slots.actions ? (_openBlock(), _createElementBlock("footer", _hoisted_7, [
        _renderSlot(_ctx.$slots, "actions")
      ])) : _createCommentVNode("v-if", true)
    ], 40, _hoisted_1)
  ])) : _createCommentVNode("v-if", true);
}
_sfc_main.__hmrId = "77c1e38a";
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-d68c98f7a405/worktree/apps/web/src/ui/Drawer.vue"]]);

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJtYXBwaW5ncyI6IjtBQUNBLFNBQVMsVUFBVSxpQkFBaUIsS0FBSyxhQUFhO0FBRXREO0FBQUEsRUFDRTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLE9BQ0s7Ozs7Ozs7Ozs7Ozs7QUFVUCxVQUFNLFFBQVE7QUFLZCxVQUFNLE9BQU87QUFFYixVQUFNLFNBQVMsSUFBaUI7QUFDaEMsUUFBSSxTQUE2QjtBQUNqQyxVQUFNLFVBQVUsV0FBVyxjQUFjO0FBQ3pDLFVBQU0sZ0JBQWdCLFdBQVcsb0JBQW9CO0FBRXJELFVBQU0sTUFBTSxNQUFNLE1BQU0sQ0FBQyxTQUFTO0FBQ2hDLFVBQUksTUFBTTtBQUNSLGlCQUFTLFdBQVcsU0FBUyx5QkFBeUIsV0FBVyxjQUM3RCxXQUFXLFNBQVMsZ0JBQ3BCO0FBQ0osYUFBSyxTQUFTLE1BQU07QUFDbEIsY0FBSSxPQUFPLE1BQU8sWUFBVyxPQUFPLEtBQUs7QUFBQSxRQUMzQyxDQUFDO0FBQUEsTUFDSCxPQUFPO0FBQ0wscUJBQWEsTUFBTTtBQUNuQixpQkFBUztBQUFBLE1BQ1g7QUFBQSxJQUNGLEdBQUcsRUFBRSxXQUFXLEtBQUssQ0FBQztBQUV0QixvQkFBZ0IsTUFBTTtBQUNwQixVQUFJLE1BQU0sS0FBTSxjQUFhLE1BQU07QUFBQSxJQUNyQyxDQUFDO0FBRUQsYUFBUyxlQUFxQjtBQUM1QixVQUFJLENBQUMsTUFBTSxLQUFNLE1BQUssT0FBTztBQUFBLElBQy9CO0FBRUEsYUFBUyxVQUFVLE9BQXVDO0FBQ3hELFVBQUksTUFBTSxRQUFRLFVBQVU7QUFDMUIsY0FBTSxlQUFlO0FBQ3JCLHFCQUFhO0FBQ2I7QUFBQSxNQUNGO0FBQ0EsVUFBSSxPQUFPLE1BQU8sV0FBVSxPQUFPLE9BQU8sS0FBSztBQUFBLElBQ2pEOzs7Ozs7Ozs7Ozs7cUJBb0JjLE9BQU0saUJBQWdCOzs7O3FCQXFCekIsT0FBTSxlQUFjOzs7RUFLdkIsT0FBTTs7O1NBekNKLDZCQURSLG9CQStDTTtBQUFBO0lBN0NKLE9BQU07QUFBQSxJQUNMLFNBQUssZUFBTyxxQkFBWTtBQUFBO0lBRXpCLG9CQXlDUTtBQUFBLE1BeENOLEtBQUk7QUFBQSxNQUNKLE9BQU07QUFBQSxNQUNOLE1BQUs7QUFBQSxNQUNMLGNBQVc7QUFBQSxNQUNWLG1CQUFpQjtBQUFBLE1BQ2pCLG9CQUFrQixxQkFBYyx1QkFBZ0I7QUFBQSxNQUNoRCxhQUFXLGNBQUksU0FBWTtBQUFBLE1BQzVCLFVBQVM7QUFBQSxNQUNSLFdBQVM7QUFBQTtNQUVWLG9CQWFTLFVBYlQsWUFhUztBQUFBLFFBWlAsb0JBRUssUUFGQSxJQUFJLGVBQU8sb0JBQ1gsWUFBSztBQUFBLFFBRVYsb0JBUVM7QUFBQSxVQVBQLE9BQU07QUFBQSxVQUNOLE1BQUs7QUFBQSxVQUNKLGNBQVk7QUFBQSxVQUNaLFVBQVU7QUFBQSxVQUNWLFNBQU87QUFBQSxXQUNULFVBRUQ7QUFBQTtNQUdNLG9DQURSLG9CQU1JO0FBQUE7UUFKRCxJQUFJO0FBQUEsUUFDTCxPQUFNO0FBQUEsMEJBRUgsa0JBQVc7TUFFaEIsb0JBRU0sT0FGTixZQUVNO0FBQUEsUUFESixZQUFRO0FBQUE7TUFHRixZQUFPLHlCQURmLG9CQUtTLFVBTFQsWUFLUztBQUFBLFFBRFAsWUFBdUI7QUFBQSIsIm5hbWVzIjpbXSwiaWdub3JlTGlzdCI6W10sInNvdXJjZXMiOlsiRHJhd2VyLnZ1ZSJdLCJzb3VyY2VzQ29udGVudCI6WyI8c2NyaXB0IHNldHVwIGxhbmc9XCJ0c1wiPlxuaW1wb3J0IHsgbmV4dFRpY2ssIG9uQmVmb3JlVW5tb3VudCwgcmVmLCB3YXRjaCB9IGZyb20gJ3Z1ZSc7XG5cbmltcG9ydCB7XG4gIGNyZWF0ZVVpSWQsXG4gIGZvY3VzRmlyc3QsXG4gIHJlc3RvcmVGb2N1cyxcbiAgdHJhcEZvY3VzLFxufSBmcm9tICcuL2ZvY3VzLW1hbmFnZW1lbnQnO1xuXG5pbnRlcmZhY2UgUHJvcHMge1xuICBvcGVuOiBib29sZWFuO1xuICB0aXRsZTogc3RyaW5nO1xuICBjbG9zZUxhYmVsPzogc3RyaW5nO1xuICBkZXNjcmlwdGlvbj86IHN0cmluZztcbiAgYnVzeT86IGJvb2xlYW47XG59XG5cbmNvbnN0IHByb3BzID0gd2l0aERlZmF1bHRzKGRlZmluZVByb3BzPFByb3BzPigpLCB7XG4gIGNsb3NlTGFiZWw6ICflhbPpl60nLFxuICBkZXNjcmlwdGlvbjogJycsXG4gIGJ1c3k6IGZhbHNlLFxufSk7XG5jb25zdCBlbWl0ID0gZGVmaW5lRW1pdHM8eyBjbG9zZTogW10gfT4oKTtcbnR5cGUgSHRtbEVsZW1lbnQgPSBJbnN0YW5jZVR5cGU8dHlwZW9mIGdsb2JhbFRoaXMuSFRNTEVsZW1lbnQ+O1xuY29uc3QgZHJhd2VyID0gcmVmPEh0bWxFbGVtZW50PigpO1xubGV0IG9wZW5lcjogSHRtbEVsZW1lbnQgfCBudWxsID0gbnVsbDtcbmNvbnN0IHRpdGxlSWQgPSBjcmVhdGVVaUlkKCdkcmF3ZXItdGl0bGUnKTtcbmNvbnN0IGRlc2NyaXB0aW9uSWQgPSBjcmVhdGVVaUlkKCdkcmF3ZXItZGVzY3JpcHRpb24nKTtcblxud2F0Y2goKCkgPT4gcHJvcHMub3BlbiwgKG9wZW4pID0+IHtcbiAgaWYgKG9wZW4pIHtcbiAgICBvcGVuZXIgPSBnbG9iYWxUaGlzLmRvY3VtZW50LmFjdGl2ZUVsZW1lbnQgaW5zdGFuY2VvZiBnbG9iYWxUaGlzLkhUTUxFbGVtZW50XG4gICAgICA/IGdsb2JhbFRoaXMuZG9jdW1lbnQuYWN0aXZlRWxlbWVudFxuICAgICAgOiBudWxsO1xuICAgIHZvaWQgbmV4dFRpY2soKCkgPT4ge1xuICAgICAgaWYgKGRyYXdlci52YWx1ZSkgZm9jdXNGaXJzdChkcmF3ZXIudmFsdWUpO1xuICAgIH0pO1xuICB9IGVsc2Uge1xuICAgIHJlc3RvcmVGb2N1cyhvcGVuZXIpO1xuICAgIG9wZW5lciA9IG51bGw7XG4gIH1cbn0sIHsgaW1tZWRpYXRlOiB0cnVlIH0pO1xuXG5vbkJlZm9yZVVubW91bnQoKCkgPT4ge1xuICBpZiAocHJvcHMub3BlbikgcmVzdG9yZUZvY3VzKG9wZW5lcik7XG59KTtcblxuZnVuY3Rpb24gcmVxdWVzdENsb3NlKCk6IHZvaWQge1xuICBpZiAoIXByb3BzLmJ1c3kpIGVtaXQoJ2Nsb3NlJyk7XG59XG5cbmZ1bmN0aW9uIG9uS2V5ZG93bihldmVudDogZ2xvYmFsVGhpcy5LZXlib2FyZEV2ZW50KTogdm9pZCB7XG4gIGlmIChldmVudC5rZXkgPT09ICdFc2NhcGUnKSB7XG4gICAgZXZlbnQucHJldmVudERlZmF1bHQoKTtcbiAgICByZXF1ZXN0Q2xvc2UoKTtcbiAgICByZXR1cm47XG4gIH1cbiAgaWYgKGRyYXdlci52YWx1ZSkgdHJhcEZvY3VzKGRyYXdlci52YWx1ZSwgZXZlbnQpO1xufVxuPC9zY3JpcHQ+XG5cbjx0ZW1wbGF0ZT5cbiAgPGRpdlxuICAgIHYtaWY9XCJvcGVuXCJcbiAgICBjbGFzcz1cImRyYXdlci1iYWNrZHJvcFwiXG4gICAgQGNsaWNrLnNlbGY9XCJyZXF1ZXN0Q2xvc2VcIlxuICA+XG4gICAgPGFzaWRlXG4gICAgICByZWY9XCJkcmF3ZXJcIlxuICAgICAgY2xhc3M9XCJkcmF3ZXJcIlxuICAgICAgcm9sZT1cImRpYWxvZ1wiXG4gICAgICBhcmlhLW1vZGFsPVwidHJ1ZVwiXG4gICAgICA6YXJpYS1sYWJlbGxlZGJ5PVwidGl0bGVJZFwiXG4gICAgICA6YXJpYS1kZXNjcmliZWRieT1cImRlc2NyaXB0aW9uID8gZGVzY3JpcHRpb25JZCA6IHVuZGVmaW5lZFwiXG4gICAgICA6YXJpYS1idXN5PVwiYnVzeSA/ICd0cnVlJyA6IHVuZGVmaW5lZFwiXG4gICAgICB0YWJpbmRleD1cIi0xXCJcbiAgICAgIEBrZXlkb3duPVwib25LZXlkb3duXCJcbiAgICA+XG4gICAgICA8aGVhZGVyIGNsYXNzPVwiZHJhd2VyX19oZWFkZXJcIj5cbiAgICAgICAgPGgyIDppZD1cInRpdGxlSWRcIj5cbiAgICAgICAgICB7eyB0aXRsZSB9fVxuICAgICAgICA8L2gyPlxuICAgICAgICA8YnV0dG9uXG4gICAgICAgICAgY2xhc3M9XCJpY29uLWJ1dHRvblwiXG4gICAgICAgICAgdHlwZT1cImJ1dHRvblwiXG4gICAgICAgICAgOmFyaWEtbGFiZWw9XCJjbG9zZUxhYmVsXCJcbiAgICAgICAgICA6ZGlzYWJsZWQ9XCJidXN5XCJcbiAgICAgICAgICBAY2xpY2s9XCJyZXF1ZXN0Q2xvc2VcIlxuICAgICAgICA+XG4gICAgICAgICAgw5dcbiAgICAgICAgPC9idXR0b24+XG4gICAgICA8L2hlYWRlcj5cbiAgICAgIDxwXG4gICAgICAgIHYtaWY9XCJkZXNjcmlwdGlvblwiXG4gICAgICAgIDppZD1cImRlc2NyaXB0aW9uSWRcIlxuICAgICAgICBjbGFzcz1cImRyYXdlcl9fZGVzY3JpcHRpb25cIlxuICAgICAgPlxuICAgICAgICB7eyBkZXNjcmlwdGlvbiB9fVxuICAgICAgPC9wPlxuICAgICAgPGRpdiBjbGFzcz1cImRyYXdlcl9fYm9keVwiPlxuICAgICAgICA8c2xvdCAvPlxuICAgICAgPC9kaXY+XG4gICAgICA8Zm9vdGVyXG4gICAgICAgIHYtaWY9XCIkc2xvdHMuYWN0aW9uc1wiXG4gICAgICAgIGNsYXNzPVwiZHJhd2VyX19hY3Rpb25zXCJcbiAgICAgID5cbiAgICAgICAgPHNsb3QgbmFtZT1cImFjdGlvbnNcIiAvPlxuICAgICAgPC9mb290ZXI+XG4gICAgPC9hc2lkZT5cbiAgPC9kaXY+XG48L3RlbXBsYXRlPlxuIl0sImZpbGUiOiIvaG9tZS9kb25nbGk5MTEvbXVsdGljYV93b3Jrc3BhY2VzL2pveWhvLTFhMzkwMTdiZjA2Zi9qb3loby0zNS1kNjhjOThmN2E0MDUvd29ya3RyZWUvYXBwcy93ZWIvc3JjL3VpL0RyYXdlci52dWUifQ==