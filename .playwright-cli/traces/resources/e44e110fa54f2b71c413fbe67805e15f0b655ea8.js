import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/ui/DataTable.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "DataTable",
  props: {
    rows: { type: Array, required: true },
    columns: { type: Array, required: true },
    rowKey: { type: String, required: true },
    ariaLabel: { type: String, required: false, default: "\u6570\u636E\u8868\u683C" },
    state: { type: String, required: false, default: "ready" },
    errorMessage: { type: String, required: false, default: "\u5217\u8868\u6682\u65F6\u4E0D\u53EF\u7528\u3002" },
    retryLabel: { type: String, required: false, default: "\u91CD\u65B0\u52A0\u8F7D" }
  },
  emits: ["retry"],
  setup(__props, { expose: __expose, emit: __emit }) {
    __expose();
    const props = __props;
    const emit = __emit;
    function value(row, key) {
      const item = row[key];
      return item === null || item === void 0 ? "\u2014" : String(item);
    }
    function keyFor(row, index) {
      return `${String(row[props.rowKey] ?? index)}`;
    }
    const __returned__ = { props, emit, value, keyFor };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
import { openBlock as _openBlock, createElementBlock as _createElementBlock, createCommentVNode as _createCommentVNode, toDisplayString as _toDisplayString, createElementVNode as _createElementVNode, renderList as _renderList, Fragment as _Fragment, renderSlot as _renderSlot, createTextVNode as _createTextVNode } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
const _hoisted_1 = {
  key: 0,
  class: "table-state",
  role: "status",
  "aria-live": "polite",
  "aria-busy": "true"
};
const _hoisted_2 = {
  key: 1,
  class: "table-state table-state--error",
  role: "alert",
  "aria-live": "assertive"
};
const _hoisted_3 = {
  key: 2,
  class: "table-state",
  role: "status",
  "aria-live": "polite"
};
const _hoisted_4 = {
  key: 3,
  class: "table-scroll"
};
const _hoisted_5 = ["aria-label"];
const _hoisted_6 = {
  key: 0,
  scope: "col"
};
const _hoisted_7 = { key: 0 };
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return $props.state === "loading" ? (_openBlock(), _createElementBlock("div", _hoisted_1, " \u6B63\u5728\u52A0\u8F7D\u6570\u636E ")) : $props.state === "error" ? (_openBlock(), _createElementBlock("div", _hoisted_2, [
    _createElementVNode(
      "p",
      null,
      _toDisplayString($props.errorMessage),
      1
      /* TEXT */
    ),
    _createElementVNode(
      "button",
      {
        class: "button button--quiet",
        type: "button",
        onClick: _cache[0] || (_cache[0] = ($event) => $setup.emit("retry"))
      },
      _toDisplayString($props.retryLabel),
      1
      /* TEXT */
    )
  ])) : $props.state === "empty" || $props.rows.length === 0 ? (_openBlock(), _createElementBlock("div", _hoisted_3, " \u6682\u65E0\u6570\u636E ")) : (_openBlock(), _createElementBlock("div", _hoisted_4, [
    _createElementVNode("table", { "aria-label": $props.ariaLabel }, [
      _createElementVNode("thead", null, [
        _createElementVNode("tr", null, [
          (_openBlock(true), _createElementBlock(
            _Fragment,
            null,
            _renderList($props.columns, (column) => {
              return _openBlock(), _createElementBlock(
                "th",
                {
                  key: column.key,
                  scope: "col"
                },
                _toDisplayString(column.label),
                1
                /* TEXT */
              );
            }),
            128
            /* KEYED_FRAGMENT */
          )),
          _ctx.$slots.actions ? (_openBlock(), _createElementBlock("th", _hoisted_6, " \u64CD\u4F5C ")) : _createCommentVNode("v-if", true)
        ])
      ]),
      _createElementVNode("tbody", null, [
        (_openBlock(true), _createElementBlock(
          _Fragment,
          null,
          _renderList($props.rows, (row, index) => {
            return _openBlock(), _createElementBlock("tr", {
              key: $setup.keyFor(row, index)
            }, [
              (_openBlock(true), _createElementBlock(
                _Fragment,
                null,
                _renderList($props.columns, (column) => {
                  return _openBlock(), _createElementBlock("td", {
                    key: column.key
                  }, [
                    _renderSlot(_ctx.$slots, `cell-${column.key}`, {
                      row,
                      value: $setup.value(row, column.key)
                    }, () => [
                      _createTextVNode(
                        _toDisplayString($setup.value(row, column.key)),
                        1
                        /* TEXT */
                      )
                    ])
                  ]);
                }),
                128
                /* KEYED_FRAGMENT */
              )),
              _ctx.$slots.actions ? (_openBlock(), _createElementBlock("td", _hoisted_7, [
                _renderSlot(_ctx.$slots, "actions", { row })
              ])) : _createCommentVNode("v-if", true)
            ]);
          }),
          128
          /* KEYED_FRAGMENT */
        ))
      ])
    ], 8, _hoisted_5)
  ]));
}
_sfc_main.__hmrId = "e00f08d3";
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-d68c98f7a405/worktree/apps/web/src/ui/DataTable.vue"]]);

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJtYXBwaW5ncyI6Ijs7Ozs7Ozs7Ozs7Ozs7O0FBa0JBLFVBQU0sUUFBUTtBQU1kLFVBQU0sT0FBTztBQUViLGFBQVMsTUFBTSxLQUE4QixLQUFxQjtBQUNoRSxZQUFNLE9BQU8sSUFBSSxHQUFHO0FBQ3BCLGFBQU8sU0FBUyxRQUFRLFNBQVMsU0FBWSxXQUFNLE9BQU8sSUFBSTtBQUFBLElBQ2hFO0FBRUEsYUFBUyxPQUFPLEtBQThCLE9BQXVCO0FBQ25FLGFBQU8sR0FBRyxPQUFPLElBQUksTUFBTSxNQUFNLEtBQUssS0FBSyxDQUFDO0FBQUEsSUFDOUM7Ozs7Ozs7OztFQU1JLE9BQU07QUFBQSxFQUNOLE1BQUs7QUFBQSxFQUNMLGFBQVU7QUFBQSxFQUNWLGFBQVU7Ozs7RUFNVixPQUFNO0FBQUEsRUFDTixNQUFLO0FBQUEsRUFDTCxhQUFVOzs7O0VBYVYsT0FBTTtBQUFBLEVBQ04sTUFBSztBQUFBLEVBQ0wsYUFBVTs7OztFQU1WLE9BQU07Ozs7O0VBY0UsT0FBTTs7OztTQS9DUixpQkFBSywyQkFEYixvQkFRTSxPQVJOLFlBTUMsd0NBRUQsS0FFYSxpQkFBSyx5QkFEbEIsb0JBY00sT0FkTixZQWNNO0FBQUEsSUFSSjtBQUFBLE1BQXlCO0FBQUE7QUFBQSx1QkFBbkIsbUJBQVk7QUFBQTtBQUFBO0FBQUE7QUFBQSxJQUNsQjtBQUFBLE1BTVM7QUFBQTtBQUFBLFFBTFAsT0FBTTtBQUFBLFFBQ04sTUFBSztBQUFBLFFBQ0osU0FBSyxzQ0FBRSxZQUFJO0FBQUE7dUJBRVQsaUJBQVU7QUFBQTtBQUFBO0FBQUE7QUFBQSxRQUlKLGlCQUFLLFdBQWdCLFlBQUssV0FBTSxtQkFEN0Msb0JBT00sT0FQTixZQUtDLDRCQUVELG9CQUNBLG9CQWdETSxPQWhETixZQWdETTtBQUFBLElBNUNKLG9CQTJDUSxXQTNDQSxjQUFZLGlCQUFTO0FBQUEsTUFDM0Isb0JBZ0JRO0FBQUEsUUFmTixvQkFjSztBQUFBLDZCQWJIO0FBQUEsWUFNSztBQUFBO0FBQUEsd0JBTGMsZ0JBQU8sQ0FBakIsV0FBTTttQ0FEZjtBQUFBLGdCQU1LO0FBQUE7QUFBQSxrQkFKRixLQUFLLE9BQU87QUFBQSxrQkFDYixPQUFNO0FBQUE7aUNBRUgsT0FBTyxLQUFLO0FBQUE7QUFBQTtBQUFBO0FBQUE7Ozs7VUFHVCxZQUFPLHlCQURmLG9CQUtLLE1BTEwsWUFHQyxnQkFFRDs7O01BR0osb0JBd0JRO0FBQUEsMkJBdkJOO0FBQUEsVUFzQks7QUFBQTtBQUFBLHNCQXJCb0IsYUFBSSxDQUFuQixLQUFLLFVBQUs7aUNBRHBCLG9CQXNCSztBQUFBLGNBcEJGLEtBQUssY0FBTyxLQUFLLEtBQUs7QUFBQTtpQ0FFdkI7QUFBQSxnQkFXSztBQUFBO0FBQUEsNEJBVmMsZ0JBQU8sQ0FBakIsV0FBTTt1Q0FEZixvQkFXSztBQUFBLG9CQVRGLEtBQUssT0FBTztBQUFBO29CQUViLFlBTU8scUJBTFUsT0FBTyxHQUFHO0FBQUEsc0JBQ3hCO0FBQUEsc0JBQ0EsT0FBTyxhQUFNLEtBQUssT0FBTyxHQUFHO0FBQUEsdUJBSC9CLE1BTU87QUFBQTt5Q0FERixhQUFNLEtBQUssT0FBTyxHQUFHO0FBQUE7QUFBQTtBQUFBO0FBQUE7Ozs7OztjQUdsQixZQUFPLHlCQUFqQixvQkFLSztBQUFBLGdCQUpILFlBR0UsMEJBREMsSUFBUTtBQUFBIiwibmFtZXMiOltdLCJpZ25vcmVMaXN0IjpbXSwic291cmNlcyI6WyJEYXRhVGFibGUudnVlIl0sInNvdXJjZXNDb250ZW50IjpbIjxzY3JpcHQgc2V0dXAgbGFuZz1cInRzXCI+XG5leHBvcnQgaW50ZXJmYWNlIFRhYmxlQ29sdW1uIHtcbiAgcmVhZG9ubHkga2V5OiBzdHJpbmc7XG4gIHJlYWRvbmx5IGxhYmVsOiBzdHJpbmc7XG59XG5cbmV4cG9ydCB0eXBlIFRhYmxlU3RhdGUgPSAncmVhZHknIHwgJ2xvYWRpbmcnIHwgJ2Vycm9yJyB8ICdlbXB0eSc7XG5cbmludGVyZmFjZSBQcm9wcyB7XG4gIHJvd3M6IHJlYWRvbmx5IFJlY29yZDxzdHJpbmcsIHVua25vd24+W107XG4gIGNvbHVtbnM6IHJlYWRvbmx5IFRhYmxlQ29sdW1uW107XG4gIHJvd0tleTogc3RyaW5nO1xuICBhcmlhTGFiZWw/OiBzdHJpbmc7XG4gIHN0YXRlPzogVGFibGVTdGF0ZTtcbiAgZXJyb3JNZXNzYWdlPzogc3RyaW5nO1xuICByZXRyeUxhYmVsPzogc3RyaW5nO1xufVxuXG5jb25zdCBwcm9wcyA9IHdpdGhEZWZhdWx0cyhkZWZpbmVQcm9wczxQcm9wcz4oKSwge1xuICBhcmlhTGFiZWw6ICfmlbDmja7ooajmoLwnLFxuICBzdGF0ZTogJ3JlYWR5JyxcbiAgZXJyb3JNZXNzYWdlOiAn5YiX6KGo5pqC5pe25LiN5Y+v55So44CCJyxcbiAgcmV0cnlMYWJlbDogJ+mHjeaWsOWKoOi9vScsXG59KTtcbmNvbnN0IGVtaXQgPSBkZWZpbmVFbWl0czx7IHJldHJ5OiBbXSB9PigpO1xuXG5mdW5jdGlvbiB2YWx1ZShyb3c6IFJlY29yZDxzdHJpbmcsIHVua25vd24+LCBrZXk6IHN0cmluZyk6IHN0cmluZyB7XG4gIGNvbnN0IGl0ZW0gPSByb3dba2V5XTtcbiAgcmV0dXJuIGl0ZW0gPT09IG51bGwgfHwgaXRlbSA9PT0gdW5kZWZpbmVkID8gJ+KAlCcgOiBTdHJpbmcoaXRlbSk7XG59XG5cbmZ1bmN0aW9uIGtleUZvcihyb3c6IFJlY29yZDxzdHJpbmcsIHVua25vd24+LCBpbmRleDogbnVtYmVyKTogc3RyaW5nIHtcbiAgcmV0dXJuIGAke1N0cmluZyhyb3dbcHJvcHMucm93S2V5XSA/PyBpbmRleCl9YDtcbn1cbjwvc2NyaXB0PlxuXG48dGVtcGxhdGU+XG4gIDxkaXZcbiAgICB2LWlmPVwic3RhdGUgPT09ICdsb2FkaW5nJ1wiXG4gICAgY2xhc3M9XCJ0YWJsZS1zdGF0ZVwiXG4gICAgcm9sZT1cInN0YXR1c1wiXG4gICAgYXJpYS1saXZlPVwicG9saXRlXCJcbiAgICBhcmlhLWJ1c3k9XCJ0cnVlXCJcbiAgPlxuICAgIOato+WcqOWKoOi9veaVsOaNrlxuICA8L2Rpdj5cbiAgPGRpdlxuICAgIHYtZWxzZS1pZj1cInN0YXRlID09PSAnZXJyb3InXCJcbiAgICBjbGFzcz1cInRhYmxlLXN0YXRlIHRhYmxlLXN0YXRlLS1lcnJvclwiXG4gICAgcm9sZT1cImFsZXJ0XCJcbiAgICBhcmlhLWxpdmU9XCJhc3NlcnRpdmVcIlxuICA+XG4gICAgPHA+e3sgZXJyb3JNZXNzYWdlIH19PC9wPlxuICAgIDxidXR0b25cbiAgICAgIGNsYXNzPVwiYnV0dG9uIGJ1dHRvbi0tcXVpZXRcIlxuICAgICAgdHlwZT1cImJ1dHRvblwiXG4gICAgICBAY2xpY2s9XCJlbWl0KCdyZXRyeScpXCJcbiAgICA+XG4gICAgICB7eyByZXRyeUxhYmVsIH19XG4gICAgPC9idXR0b24+XG4gIDwvZGl2PlxuICA8ZGl2XG4gICAgdi1lbHNlLWlmPVwic3RhdGUgPT09ICdlbXB0eScgfHwgcm93cy5sZW5ndGggPT09IDBcIlxuICAgIGNsYXNzPVwidGFibGUtc3RhdGVcIlxuICAgIHJvbGU9XCJzdGF0dXNcIlxuICAgIGFyaWEtbGl2ZT1cInBvbGl0ZVwiXG4gID5cbiAgICDmmoLml6DmlbDmja5cbiAgPC9kaXY+XG4gIDxkaXZcbiAgICB2LWVsc2VcbiAgICBjbGFzcz1cInRhYmxlLXNjcm9sbFwiXG4gID5cbiAgICA8dGFibGUgOmFyaWEtbGFiZWw9XCJhcmlhTGFiZWxcIj5cbiAgICAgIDx0aGVhZD5cbiAgICAgICAgPHRyPlxuICAgICAgICAgIDx0aFxuICAgICAgICAgICAgdi1mb3I9XCJjb2x1bW4gaW4gY29sdW1uc1wiXG4gICAgICAgICAgICA6a2V5PVwiY29sdW1uLmtleVwiXG4gICAgICAgICAgICBzY29wZT1cImNvbFwiXG4gICAgICAgICAgPlxuICAgICAgICAgICAge3sgY29sdW1uLmxhYmVsIH19XG4gICAgICAgICAgPC90aD5cbiAgICAgICAgICA8dGhcbiAgICAgICAgICAgIHYtaWY9XCIkc2xvdHMuYWN0aW9uc1wiXG4gICAgICAgICAgICBzY29wZT1cImNvbFwiXG4gICAgICAgICAgPlxuICAgICAgICAgICAg5pON5L2cXG4gICAgICAgICAgPC90aD5cbiAgICAgICAgPC90cj5cbiAgICAgIDwvdGhlYWQ+XG4gICAgICA8dGJvZHk+XG4gICAgICAgIDx0clxuICAgICAgICAgIHYtZm9yPVwiKHJvdywgaW5kZXgpIGluIHJvd3NcIlxuICAgICAgICAgIDprZXk9XCJrZXlGb3Iocm93LCBpbmRleClcIlxuICAgICAgICA+XG4gICAgICAgICAgPHRkXG4gICAgICAgICAgICB2LWZvcj1cImNvbHVtbiBpbiBjb2x1bW5zXCJcbiAgICAgICAgICAgIDprZXk9XCJjb2x1bW4ua2V5XCJcbiAgICAgICAgICA+XG4gICAgICAgICAgICA8c2xvdFxuICAgICAgICAgICAgICA6bmFtZT1cImBjZWxsLSR7Y29sdW1uLmtleX1gXCJcbiAgICAgICAgICAgICAgOnJvdz1cInJvd1wiXG4gICAgICAgICAgICAgIDp2YWx1ZT1cInZhbHVlKHJvdywgY29sdW1uLmtleSlcIlxuICAgICAgICAgICAgPlxuICAgICAgICAgICAgICB7eyB2YWx1ZShyb3csIGNvbHVtbi5rZXkpIH19XG4gICAgICAgICAgICA8L3Nsb3Q+XG4gICAgICAgICAgPC90ZD5cbiAgICAgICAgICA8dGQgdi1pZj1cIiRzbG90cy5hY3Rpb25zXCI+XG4gICAgICAgICAgICA8c2xvdFxuICAgICAgICAgICAgICBuYW1lPVwiYWN0aW9uc1wiXG4gICAgICAgICAgICAgIDpyb3c9XCJyb3dcIlxuICAgICAgICAgICAgLz5cbiAgICAgICAgICA8L3RkPlxuICAgICAgICA8L3RyPlxuICAgICAgPC90Ym9keT5cbiAgICA8L3RhYmxlPlxuICA8L2Rpdj5cbjwvdGVtcGxhdGU+XG4iXSwiZmlsZSI6Ii9ob21lL2RvbmdsaTkxMS9tdWx0aWNhX3dvcmtzcGFjZXMvam95aG8tMWEzOTAxN2JmMDZmL2pveWhvLTM1LWQ2OGM5OGY3YTQwNS93b3JrdHJlZS9hcHBzL3dlYi9zcmMvdWkvRGF0YVRhYmxlLnZ1ZSJ9