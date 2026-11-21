import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/ui/RecoveryFixturePanel.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { ref } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import {
  runRecoveryFixture
} from "/src/core/recovery-fixtures.ts";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "RecoveryFixturePanel",
  setup(__props, { expose: __expose }) {
    __expose();
    const scenario = ref(502);
    const evidence = ref();
    const running = ref(false);
    const errorMessage = ref();
    async function runScenario() {
      running.value = true;
      errorMessage.value = void 0;
      evidence.value = void 0;
      try {
        evidence.value = await runRecoveryFixture(scenario.value);
      } catch (error) {
        errorMessage.value = error instanceof Error ? error.message : "Fixture failed.";
      } finally {
        running.value = false;
      }
    }
    const __returned__ = { scenario, evidence, running, errorMessage, runScenario };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
import { createElementVNode as _createElementVNode, vModelSelect as _vModelSelect, withDirectives as _withDirectives, toDisplayString as _toDisplayString, openBlock as _openBlock, createElementBlock as _createElementBlock, createCommentVNode as _createCommentVNode } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
const _hoisted_1 = {
  class: "ui-harness-page__recovery",
  "aria-labelledby": "recovery-fixture-title"
};
const _hoisted_2 = ["disabled"];
const _hoisted_3 = {
  key: 0,
  class: "state-panel state-panel--error",
  "data-testid": "recovery-fixture-error",
  role: "alert"
};
const _hoisted_4 = {
  key: 1,
  class: "ui-harness-page__evidence",
  "data-testid": "recovery-fixture-evidence"
};
const _hoisted_5 = {
  key: 2,
  class: "table-state",
  "data-testid": "recovery-fixture-empty"
};
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return _openBlock(), _createElementBlock("section", _hoisted_1, [
    _cache[2] || (_cache[2] = _createElementVNode(
      "div",
      { class: "page-intro" },
      [
        _createElementVNode("div", null, [
          _createElementVNode("p", { class: "eyebrow" }, " \u672C\u5730 fixture / Mock \u8BC1\u636E "),
          _createElementVNode("h2", { id: "recovery-fixture-title" }, " \u7ED3\u679C\u672A\u77E5\u4E0E session epoch \u9694\u79BB "),
          _createElementVNode("p", null, " \u53EA\u9A71\u52A8\u5185\u5B58 ContractAdapter\uFF1B\u4E0D\u4F1A\u8FDE\u63A5\u771F\u5B9E API\u3001\u6570\u636E\u5E93\u6216\u751F\u4EA7\u8FB9\u754C\u3002 ")
        ])
      ],
      -1
      /* CACHED */
    )),
    _cache[3] || (_cache[3] = _createElementVNode(
      "label",
      { for: "recovery-scenario" },
      "\u573A\u666F",
      -1
      /* CACHED */
    )),
    _withDirectives(_createElementVNode(
      "select",
      {
        id: "recovery-scenario",
        "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => $setup.scenario = $event),
        "data-testid": "recovery-scenario"
      },
      [..._cache[1] || (_cache[1] = [
        _createElementVNode(
          "option",
          { value: 502 },
          " 502 result-unknown \u2192 status recovery ",
          -1
          /* CACHED */
        ),
        _createElementVNode(
          "option",
          { value: 503 },
          " 503 result-unknown \u2192 status recovery ",
          -1
          /* CACHED */
        ),
        _createElementVNode(
          "option",
          { value: "session-epoch" },
          " session A \u2192 session B epoch isolation ",
          -1
          /* CACHED */
        )
      ])],
      512
      /* NEED_PATCH */
    ), [
      [_vModelSelect, $setup.scenario]
    ]),
    _createElementVNode("button", {
      class: "button",
      type: "button",
      "data-testid": "run-recovery-fixture",
      disabled: $setup.running,
      onClick: $setup.runScenario
    }, _toDisplayString($setup.running ? "\u8FD0\u884C\u4E2D\u2026" : "\u8FD0\u884C fixture"), 9, _hoisted_2),
    $setup.errorMessage ? (_openBlock(), _createElementBlock(
      "p",
      _hoisted_3,
      _toDisplayString($setup.errorMessage),
      1
      /* TEXT */
    )) : _createCommentVNode("v-if", true),
    $setup.evidence ? (_openBlock(), _createElementBlock(
      "pre",
      _hoisted_4,
      _toDisplayString(JSON.stringify($setup.evidence, null, 2)),
      1
      /* TEXT */
    )) : (_openBlock(), _createElementBlock("p", _hoisted_5, " \u5C1A\u672A\u8FD0\u884C fixture\u3002 "))
  ]);
}
_sfc_main.__hmrId = "f810bb20";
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-d68c98f7a405/worktree/apps/web/src/ui/RecoveryFixturePanel.vue"]]);

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJtYXBwaW5ncyI6IjtBQUNBLFNBQVMsV0FBVztBQUVwQjtBQUFBLEVBQ0U7QUFBQSxPQUdLOzs7OztBQUVQLFVBQU0sV0FBVyxJQUE2QixHQUFHO0FBQ2pELFVBQU0sV0FBVyxJQUE2QjtBQUM5QyxVQUFNLFVBQVUsSUFBSSxLQUFLO0FBQ3pCLFVBQU0sZUFBZSxJQUFZO0FBRWpDLG1CQUFlLGNBQTZCO0FBQzFDLGNBQVEsUUFBUTtBQUNoQixtQkFBYSxRQUFRO0FBQ3JCLGVBQVMsUUFBUTtBQUNqQixVQUFJO0FBQ0YsaUJBQVMsUUFBUSxNQUFNLG1CQUFtQixTQUFTLEtBQUs7QUFBQSxNQUMxRCxTQUFTLE9BQU87QUFDZCxxQkFBYSxRQUFRLGlCQUFpQixRQUFRLE1BQU0sVUFBVTtBQUFBLE1BQ2hFLFVBQUU7QUFDQSxnQkFBUSxRQUFRO0FBQUEsTUFDbEI7QUFBQSxJQUNGOzs7Ozs7OztFQUtJLE9BQU07QUFBQSxFQUNOLG1CQUFnQjs7Ozs7RUEwQ2QsT0FBTTtBQUFBLEVBQ04sZUFBWTtBQUFBLEVBQ1osTUFBSzs7OztFQU1MLE9BQU07QUFBQSxFQUNOLGVBQVk7Ozs7RUFJWixPQUFNO0FBQUEsRUFDTixlQUFZOzs7dUJBMURoQixvQkE4RFUsV0E5RFYsWUE4RFU7QUFBQSw4QkExRFI7QUFBQSxNQVlNO0FBQUEsUUFaRCxPQUFNLGFBQVk7QUFBQTtBQUFBLFFBQ3JCLG9CQVVNO0FBQUEsVUFUSixvQkFFSSxPQUZELE9BQU0sVUFBUyxHQUFDLDRDQUVuQjtBQUFBLFVBQ0Esb0JBRUssUUFGRCxJQUFHLHlCQUF3QixHQUFDLDZEQUVoQztBQUFBLFVBQ0Esb0JBRUksV0FGRCw0SkFFSDtBQUFBOzs7Ozs4QkFHSjtBQUFBLE1BQXlDO0FBQUEsUUFBbEMsS0FBSSxvQkFBbUI7QUFBQSxNQUFDO0FBQUEsTUFBRTtBQUFBO0FBQUE7QUFBQSxvQkFDakM7QUFBQSxNQWNTO0FBQUE7QUFBQSxRQWJQLElBQUc7QUFBQSxxRUFDTSxrQkFBUTtBQUFBLFFBQ2pCLGVBQVk7QUFBQTs7UUFFWjtBQUFBLFVBRVM7QUFBQSxZQUZBLE9BQU8sSUFBRztBQUFBLFVBQUU7QUFBQSxVQUVyQjtBQUFBO0FBQUE7QUFBQSxRQUNBO0FBQUEsVUFFUztBQUFBLFlBRkEsT0FBTyxJQUFHO0FBQUEsVUFBRTtBQUFBLFVBRXJCO0FBQUE7QUFBQTtBQUFBLFFBQ0E7QUFBQSxVQUVTO0FBQUEsWUFGRCxPQUFNLGdCQUFlO0FBQUEsVUFBQztBQUFBLFVBRTlCO0FBQUE7QUFBQTtBQUFBOzs7O3NCQVhTLGVBQVE7QUFBQTtJQWFuQixvQkFRUztBQUFBLE1BUFAsT0FBTTtBQUFBLE1BQ04sTUFBSztBQUFBLE1BQ0wsZUFBWTtBQUFBLE1BQ1gsVUFBVTtBQUFBLE1BQ1YsU0FBTztBQUFBLHdCQUVMLGlCQUFPO0FBQUEsSUFHSixxQ0FEUjtBQUFBLE1BT0k7QUFBQSxNQVBKO0FBQUEsTUFPSSxpQkFEQyxtQkFBWTtBQUFBO0FBQUE7QUFBQTtJQUdULGlDQURSO0FBQUEsTUFJOEM7QUFBQSxNQUo5QztBQUFBLE1BSThDLGlCQUExQyxLQUFLLFVBQVUsaUJBQVE7QUFBQTtBQUFBO0FBQUEsd0JBQzNCLG9CQU1JLEtBTkosWUFJQywwQ0FFRDtBQUFBIiwibmFtZXMiOltdLCJpZ25vcmVMaXN0IjpbXSwic291cmNlcyI6WyJSZWNvdmVyeUZpeHR1cmVQYW5lbC52dWUiXSwic291cmNlc0NvbnRlbnQiOlsiPHNjcmlwdCBzZXR1cCBsYW5nPVwidHNcIj5cbmltcG9ydCB7IHJlZiB9IGZyb20gJ3Z1ZSc7XG5cbmltcG9ydCB7XG4gIHJ1blJlY292ZXJ5Rml4dHVyZSxcbiAgdHlwZSBSZWNvdmVyeUZpeHR1cmVFdmlkZW5jZSxcbiAgdHlwZSBSZWNvdmVyeUZpeHR1cmVTY2VuYXJpbyxcbn0gZnJvbSAnLi4vY29yZS9yZWNvdmVyeS1maXh0dXJlcyc7XG5cbmNvbnN0IHNjZW5hcmlvID0gcmVmPFJlY292ZXJ5Rml4dHVyZVNjZW5hcmlvPig1MDIpO1xuY29uc3QgZXZpZGVuY2UgPSByZWY8UmVjb3ZlcnlGaXh0dXJlRXZpZGVuY2U+KCk7XG5jb25zdCBydW5uaW5nID0gcmVmKGZhbHNlKTtcbmNvbnN0IGVycm9yTWVzc2FnZSA9IHJlZjxzdHJpbmc+KCk7XG5cbmFzeW5jIGZ1bmN0aW9uIHJ1blNjZW5hcmlvKCk6IFByb21pc2U8dm9pZD4ge1xuICBydW5uaW5nLnZhbHVlID0gdHJ1ZTtcbiAgZXJyb3JNZXNzYWdlLnZhbHVlID0gdW5kZWZpbmVkO1xuICBldmlkZW5jZS52YWx1ZSA9IHVuZGVmaW5lZDtcbiAgdHJ5IHtcbiAgICBldmlkZW5jZS52YWx1ZSA9IGF3YWl0IHJ1blJlY292ZXJ5Rml4dHVyZShzY2VuYXJpby52YWx1ZSk7XG4gIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgZXJyb3JNZXNzYWdlLnZhbHVlID0gZXJyb3IgaW5zdGFuY2VvZiBFcnJvciA/IGVycm9yLm1lc3NhZ2UgOiAnRml4dHVyZSBmYWlsZWQuJztcbiAgfSBmaW5hbGx5IHtcbiAgICBydW5uaW5nLnZhbHVlID0gZmFsc2U7XG4gIH1cbn1cbjwvc2NyaXB0PlxuXG48dGVtcGxhdGU+XG4gIDxzZWN0aW9uXG4gICAgY2xhc3M9XCJ1aS1oYXJuZXNzLXBhZ2VfX3JlY292ZXJ5XCJcbiAgICBhcmlhLWxhYmVsbGVkYnk9XCJyZWNvdmVyeS1maXh0dXJlLXRpdGxlXCJcbiAgPlxuICAgIDxkaXYgY2xhc3M9XCJwYWdlLWludHJvXCI+XG4gICAgICA8ZGl2PlxuICAgICAgICA8cCBjbGFzcz1cImV5ZWJyb3dcIj5cbiAgICAgICAgICDmnKzlnLAgZml4dHVyZSAvIE1vY2sg6K+B5o2uXG4gICAgICAgIDwvcD5cbiAgICAgICAgPGgyIGlkPVwicmVjb3ZlcnktZml4dHVyZS10aXRsZVwiPlxuICAgICAgICAgIOe7k+aenOacquefpeS4jiBzZXNzaW9uIGVwb2NoIOmalOemu1xuICAgICAgICA8L2gyPlxuICAgICAgICA8cD5cbiAgICAgICAgICDlj6rpqbHliqjlhoXlrZggQ29udHJhY3RBZGFwdGVy77yb5LiN5Lya6L+e5o6l55yf5a6eIEFQSeOAgeaVsOaNruW6k+aIlueUn+S6p+i+ueeVjOOAglxuICAgICAgICA8L3A+XG4gICAgICA8L2Rpdj5cbiAgICA8L2Rpdj5cbiAgICA8bGFiZWwgZm9yPVwicmVjb3Zlcnktc2NlbmFyaW9cIj7lnLrmma88L2xhYmVsPlxuICAgIDxzZWxlY3RcbiAgICAgIGlkPVwicmVjb3Zlcnktc2NlbmFyaW9cIlxuICAgICAgdi1tb2RlbD1cInNjZW5hcmlvXCJcbiAgICAgIGRhdGEtdGVzdGlkPVwicmVjb3Zlcnktc2NlbmFyaW9cIlxuICAgID5cbiAgICAgIDxvcHRpb24gOnZhbHVlPVwiNTAyXCI+XG4gICAgICAgIDUwMiByZXN1bHQtdW5rbm93biDihpIgc3RhdHVzIHJlY292ZXJ5XG4gICAgICA8L29wdGlvbj5cbiAgICAgIDxvcHRpb24gOnZhbHVlPVwiNTAzXCI+XG4gICAgICAgIDUwMyByZXN1bHQtdW5rbm93biDihpIgc3RhdHVzIHJlY292ZXJ5XG4gICAgICA8L29wdGlvbj5cbiAgICAgIDxvcHRpb24gdmFsdWU9XCJzZXNzaW9uLWVwb2NoXCI+XG4gICAgICAgIHNlc3Npb24gQSDihpIgc2Vzc2lvbiBCIGVwb2NoIGlzb2xhdGlvblxuICAgICAgPC9vcHRpb24+XG4gICAgPC9zZWxlY3Q+XG4gICAgPGJ1dHRvblxuICAgICAgY2xhc3M9XCJidXR0b25cIlxuICAgICAgdHlwZT1cImJ1dHRvblwiXG4gICAgICBkYXRhLXRlc3RpZD1cInJ1bi1yZWNvdmVyeS1maXh0dXJlXCJcbiAgICAgIDpkaXNhYmxlZD1cInJ1bm5pbmdcIlxuICAgICAgQGNsaWNrPVwicnVuU2NlbmFyaW9cIlxuICAgID5cbiAgICAgIHt7IHJ1bm5pbmcgPyAn6L+Q6KGM5Lit4oCmJyA6ICfov5DooYwgZml4dHVyZScgfX1cbiAgICA8L2J1dHRvbj5cbiAgICA8cFxuICAgICAgdi1pZj1cImVycm9yTWVzc2FnZVwiXG4gICAgICBjbGFzcz1cInN0YXRlLXBhbmVsIHN0YXRlLXBhbmVsLS1lcnJvclwiXG4gICAgICBkYXRhLXRlc3RpZD1cInJlY292ZXJ5LWZpeHR1cmUtZXJyb3JcIlxuICAgICAgcm9sZT1cImFsZXJ0XCJcbiAgICA+XG4gICAgICB7eyBlcnJvck1lc3NhZ2UgfX1cbiAgICA8L3A+XG4gICAgPHByZVxuICAgICAgdi1pZj1cImV2aWRlbmNlXCJcbiAgICAgIGNsYXNzPVwidWktaGFybmVzcy1wYWdlX19ldmlkZW5jZVwiXG4gICAgICBkYXRhLXRlc3RpZD1cInJlY292ZXJ5LWZpeHR1cmUtZXZpZGVuY2VcIlxuICAgID57eyBKU09OLnN0cmluZ2lmeShldmlkZW5jZSwgbnVsbCwgMikgfX08L3ByZT5cbiAgICA8cFxuICAgICAgdi1lbHNlXG4gICAgICBjbGFzcz1cInRhYmxlLXN0YXRlXCJcbiAgICAgIGRhdGEtdGVzdGlkPVwicmVjb3ZlcnktZml4dHVyZS1lbXB0eVwiXG4gICAgPlxuICAgICAg5bCa5pyq6L+Q6KGMIGZpeHR1cmXjgIJcbiAgICA8L3A+XG4gIDwvc2VjdGlvbj5cbjwvdGVtcGxhdGU+XG4iXSwiZmlsZSI6Ii9ob21lL2RvbmdsaTkxMS9tdWx0aWNhX3dvcmtzcGFjZXMvam95aG8tMWEzOTAxN2JmMDZmL2pveWhvLTM1LWQ2OGM5OGY3YTQwNS93b3JrdHJlZS9hcHBzL3dlYi9zcmMvdWkvUmVjb3ZlcnlGaXh0dXJlUGFuZWwudnVlIn0=