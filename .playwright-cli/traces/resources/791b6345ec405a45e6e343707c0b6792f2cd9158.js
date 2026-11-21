import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/pages/InventoryOperationDetailPage.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { computed, inject, ref } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { useQuery, useQueryClient } from "/node_modules/.vite/deps/@tanstack_vue-query.js?v=4e42ef50";
import { RouterLink, useRoute } from "/node_modules/.vite/deps/vue-router.js?v=4e42ef50";
import { INVENTORY_API_KEY, requireInventoryApi, resolveV2Mutation } from "/src/core/inventory-api.ts";
import { invalidateV2Queries, operationMutationInvalidations, operationQueryKey } from "/src/core/v2-cache.ts";
import { isConflictError, toDomainApiError } from "/src/core/domain-api.ts";
import ConflictDialog from "/src/ui/ConflictDialog.vue";
import PageState from "/src/ui/PageState.vue";
import ProblemSummary from "/src/ui/ProblemSummary.vue";
import QuantityText from "/src/ui/QuantityText.vue";
import { asDecimalString } from "/src/core/formatters.ts";
import { listState, pageStateMessage, problemCurrentEtag, problemCurrentVersion, problemRequestId } from "/src/pages/domain-page-helpers.ts";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "InventoryOperationDetailPage",
  setup(__props, { expose: __expose }) {
    __expose();
    const api = requireInventoryApi(inject(INVENTORY_API_KEY));
    const route = useRoute();
    const queryClient = useQueryClient();
    const id = computed(() => String(route.params.operationId));
    const query = useQuery({ queryKey: computed(() => operationQueryKey(id.value)), queryFn: () => api.getOperation(id.value) });
    const reason = ref("DATA_CORRECTION");
    const note = ref("");
    const pending = ref(false);
    const conflict = ref(false);
    const success = ref("");
    const mutationProblem = ref();
    const state = computed(() => listState(query.isPending.value, query.data.value ? 1 : void 0, query.error.value));
    const copy = computed(() => pageStateMessage(state.value));
    const problem = computed(() => query.error.value ? toDomainApiError(query.error.value).problem : void 0);
    function can(capability) {
      return api.capabilities === void 0 || api.capabilities.includes(capability);
    }
    async function reverse() {
      const etag = query.data.value?.etag;
      if (!etag || pending.value || !note.value.trim()) return;
      pending.value = true;
      mutationProblem.value = void 0;
      try {
        const resolved = await resolveV2Mutation(await api.reverseOperation(id.value, { action: "REVERSE", reasonCode: reason.value, note: note.value.trim() }, etag));
        success.value = "\u51B2\u9500\u5DF2\u5B8C\u6210\u3002";
        const context = resolved.data.reservationId === null ? { operationId: id.value } : { operationId: id.value, reservationId: resolved.data.reservationId };
        await invalidateV2Queries(queryClient, operationMutationInvalidations(context));
        await query.refetch();
      } catch (error) {
        mutationProblem.value = toDomainApiError(error).problem;
        if (isConflictError(error)) conflict.value = true;
      } finally {
        pending.value = false;
      }
    }
    const __returned__ = { api, route, queryClient, id, query, reason, note, pending, conflict, success, mutationProblem, state, copy, problem, can, reverse, get RouterLink() {
      return RouterLink;
    }, ConflictDialog, PageState, ProblemSummary, QuantityText, get asDecimalString() {
      return asDecimalString;
    }, get problemCurrentEtag() {
      return problemCurrentEtag;
    }, get problemCurrentVersion() {
      return problemCurrentVersion;
    }, get problemRequestId() {
      return problemRequestId;
    } };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
import { createTextVNode as _createTextVNode, withCtx as _withCtx, createVNode as _createVNode, createElementVNode as _createElementVNode, openBlock as _openBlock, createBlock as _createBlock, createCommentVNode as _createCommentVNode, toDisplayString as _toDisplayString, createElementBlock as _createElementBlock, renderList as _renderList, Fragment as _Fragment, vModelSelect as _vModelSelect, withDirectives as _withDirectives, vModelText as _vModelText } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
const _hoisted_1 = { class: "page domain-page detail-page" };
const _hoisted_2 = {
  key: 0,
  class: "success-notice",
  role: "status"
};
const _hoisted_3 = { class: "detail-card" };
const _hoisted_4 = { class: "table-scroll" };
const _hoisted_5 = { "aria-label": "\u64CD\u4F5C\u884C" };
const _hoisted_6 = {
  key: 3,
  class: "command-panel"
};
const _hoisted_7 = { class: "list-toolbar" };
const _hoisted_8 = { class: "command-actions" };
const _hoisted_9 = ["disabled"];
const _hoisted_10 = {
  key: 0,
  class: "muted-action"
};
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return _openBlock(), _createElementBlock("div", _hoisted_1, [
    _createVNode($setup["RouterLink"], {
      class: "back-link",
      to: "/inventory?tab=movements"
    }, {
      default: _withCtx(() => [..._cache[4] || (_cache[4] = [
        _createTextVNode(
          " \u2190 \u8FD4\u56DE\u6D41\u6C34 ",
          -1
          /* CACHED */
        )
      ])]),
      _: 1
      /* STABLE */
    }),
    _cache[14] || (_cache[14] = _createElementVNode(
      "section",
      { class: "page-intro domain-page__intro" },
      [
        _createElementVNode("div", null, [
          _createElementVNode("p", { class: "eyebrow" }, " \u5E93\u5B58\u64CD\u4F5C "),
          _createElementVNode("h1", null, "\u64CD\u4F5C\u8BE6\u60C5"),
          _createElementVNode("p", null, "\u51B2\u9500\u662F\u5E26 ETag \u7684\u65B0\u547D\u4EE4\uFF0C\u4E0D\u4F1A\u8986\u76D6\u539F\u64CD\u4F5C\uFF0C\u4E5F\u4E0D\u4F1A\u5728\u5BA2\u6237\u7AEF\u5148\u6539\u4F59\u989D\u3002")
        ])
      ],
      -1
      /* CACHED */
    )),
    $setup.state !== "ready" ? (_openBlock(), _createBlock($setup["PageState"], {
      key: 0,
      state: $setup.state,
      heading: $setup.copy.heading,
      message: $setup.copy.message,
      "request-id": $setup.problemRequestId($setup.query.error.value),
      "action-label": "\u91CD\u65B0\u52A0\u8F7D",
      onAction: $setup.query.refetch
    }, null, 8, ["state", "heading", "message", "request-id", "onAction"])) : $setup.query.data.value ? (_openBlock(), _createElementBlock(
      _Fragment,
      { key: 1 },
      [
        $setup.success ? (_openBlock(), _createElementBlock(
          "p",
          _hoisted_2,
          _toDisplayString($setup.success),
          1
          /* TEXT */
        )) : _createCommentVNode("v-if", true),
        $setup.problem ? (_openBlock(), _createBlock($setup["ProblemSummary"], {
          key: 1,
          problem: $setup.problem
        }, null, 8, ["problem"])) : _createCommentVNode("v-if", true),
        $setup.mutationProblem ? (_openBlock(), _createBlock($setup["ProblemSummary"], {
          key: 2,
          problem: $setup.mutationProblem
        }, null, 8, ["problem"])) : _createCommentVNode("v-if", true),
        _createElementVNode("article", _hoisted_3, [
          _createElementVNode(
            "h2",
            null,
            _toDisplayString($setup.query.data.value.data.operationType) + " \xB7 " + _toDisplayString($setup.query.data.value.data.status),
            1
            /* TEXT */
          ),
          _createElementVNode("dl", null, [
            _createElementVNode("div", null, [
              _cache[5] || (_cache[5] = _createElementVNode(
                "dt",
                null,
                "ID",
                -1
                /* CACHED */
              )),
              _createElementVNode(
                "dd",
                null,
                _toDisplayString($setup.query.data.value.data.id),
                1
                /* TEXT */
              )
            ]),
            _createElementVNode("div", null, [
              _cache[6] || (_cache[6] = _createElementVNode(
                "dt",
                null,
                "\u539F\u56E0",
                -1
                /* CACHED */
              )),
              _createElementVNode(
                "dd",
                null,
                _toDisplayString($setup.query.data.value.data.reasonCode ?? "\u2014"),
                1
                /* TEXT */
              )
            ]),
            _createElementVNode("div", null, [
              _cache[7] || (_cache[7] = _createElementVNode(
                "dt",
                null,
                "\u5907\u6CE8",
                -1
                /* CACHED */
              )),
              _createElementVNode(
                "dd",
                null,
                _toDisplayString($setup.query.data.value.data.note ?? "\u2014"),
                1
                /* TEXT */
              )
            ]),
            _createElementVNode("div", null, [
              _cache[8] || (_cache[8] = _createElementVNode(
                "dt",
                null,
                "ETag",
                -1
                /* CACHED */
              )),
              _createElementVNode(
                "dd",
                null,
                _toDisplayString($setup.query.data.value.etag || "\u7F3A\u5C11\u7248\u672C\u6807\u8BC6"),
                1
                /* TEXT */
              )
            ])
          ])
        ]),
        _createElementVNode("section", _hoisted_4, [
          _createElementVNode("table", _hoisted_5, [
            _cache[9] || (_cache[9] = _createElementVNode(
              "thead",
              null,
              [
                _createElementVNode("tr", null, [
                  _createElementVNode("th", null, "SKU"),
                  _createElementVNode("th", null, "\u5730\u70B9"),
                  _createElementVNode("th", null, "\u6570\u91CF"),
                  _createElementVNode("th", null, "\u5728\u624B\u53D8\u5316")
                ])
              ],
              -1
              /* CACHED */
            )),
            _createElementVNode("tbody", null, [
              (_openBlock(true), _createElementBlock(
                _Fragment,
                null,
                _renderList($setup.query.data.value.data.lines, (line) => {
                  return _openBlock(), _createElementBlock("tr", {
                    key: line.id
                  }, [
                    _createElementVNode(
                      "td",
                      null,
                      _toDisplayString(line.skuId),
                      1
                      /* TEXT */
                    ),
                    _createElementVNode(
                      "td",
                      null,
                      _toDisplayString(line.locationId),
                      1
                      /* TEXT */
                    ),
                    _createElementVNode("td", null, [
                      _createVNode($setup["QuantityText"], {
                        value: $setup.asDecimalString(line.quantity),
                        unit: line.unit
                      }, null, 8, ["value", "unit"])
                    ]),
                    _createElementVNode(
                      "td",
                      null,
                      _toDisplayString(line.onHandDelta),
                      1
                      /* TEXT */
                    )
                  ]);
                }),
                128
                /* KEYED_FRAGMENT */
              ))
            ])
          ])
        ]),
        $setup.can("inventory.adjust") && $setup.query.data.value.data.status === "POSTED" ? (_openBlock(), _createElementBlock("section", _hoisted_6, [
          _cache[13] || (_cache[13] = _createElementVNode(
            "h2",
            null,
            "\u51B2\u9500\u64CD\u4F5C",
            -1
            /* CACHED */
          )),
          _createElementVNode("div", _hoisted_7, [
            _cache[11] || (_cache[11] = _createElementVNode(
              "label",
              { for: "reverse-reason" },
              "\u539F\u56E0",
              -1
              /* CACHED */
            )),
            _withDirectives(_createElementVNode(
              "select",
              {
                id: "reverse-reason",
                "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => $setup.reason = $event)
              },
              [..._cache[10] || (_cache[10] = [
                _createElementVNode(
                  "option",
                  { value: "DUPLICATE_ENTRY" },
                  " \u91CD\u590D\u5F55\u5165 ",
                  -1
                  /* CACHED */
                ),
                _createElementVNode(
                  "option",
                  { value: "WRONG_QUANTITY" },
                  " \u6570\u91CF\u9519\u8BEF ",
                  -1
                  /* CACHED */
                ),
                _createElementVNode(
                  "option",
                  { value: "WRONG_SKU_LOCATION" },
                  " SKU/\u5730\u70B9\u9519\u8BEF ",
                  -1
                  /* CACHED */
                ),
                _createElementVNode(
                  "option",
                  { value: "DATA_CORRECTION" },
                  " \u6570\u636E\u4FEE\u6B63 ",
                  -1
                  /* CACHED */
                )
              ])],
              512
              /* NEED_PATCH */
            ), [
              [_vModelSelect, $setup.reason]
            ]),
            _cache[12] || (_cache[12] = _createElementVNode(
              "label",
              { for: "reverse-note" },
              "\u8BF4\u660E",
              -1
              /* CACHED */
            )),
            _withDirectives(_createElementVNode(
              "input",
              {
                id: "reverse-note",
                "onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => $setup.note = $event)
              },
              null,
              512
              /* NEED_PATCH */
            ), [
              [_vModelText, $setup.note]
            ])
          ]),
          _createElementVNode("div", _hoisted_8, [
            _createElementVNode("button", {
              class: "button",
              type: "button",
              disabled: $setup.pending || !$setup.query.data.value.etag || !$setup.note.trim(),
              onClick: $setup.reverse
            }, _toDisplayString($setup.pending ? "\u63D0\u4EA4\u4E2D\u2026" : "\u51B2\u9500\u64CD\u4F5C"), 9, _hoisted_9),
            !$setup.query.data.value.etag ? (_openBlock(), _createElementBlock("span", _hoisted_10, "\u7F3A\u5C11 ETag\uFF0C\u8BF7\u5237\u65B0\u540E\u518D\u5199\u5165\u3002")) : _createCommentVNode("v-if", true)
          ])
        ])) : _createCommentVNode("v-if", true),
        _createVNode($setup["ConflictDialog"], {
          open: $setup.conflict,
          "current-version": $setup.problemCurrentVersion($setup.mutationProblem),
          "current-etag": $setup.problemCurrentEtag($setup.mutationProblem),
          "request-id": $setup.problemRequestId($setup.mutationProblem),
          onRefresh: _cache[2] || (_cache[2] = ($event) => {
            $setup.conflict = false;
            $setup.query.refetch();
          }),
          onClose: _cache[3] || (_cache[3] = ($event) => $setup.conflict = false)
        }, null, 8, ["open", "current-version", "current-etag", "request-id"])
      ],
      64
      /* STABLE_FRAGMENT */
    )) : _createCommentVNode("v-if", true)
  ]);
}
_sfc_main.__hmrId = "5a555072";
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-d68c98f7a405/worktree/apps/web/src/pages/InventoryOperationDetailPage.vue"]]);

//# sourceMappingURL=data:application/json;base64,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O0FBQUEsY0FBb0M7QUFBQSxnQkFBN0IsS0FBSSxlQUFjO0FBQUEsY0FBQztBQUFBLGNBQUU7QUFBQTtBQUFBO0FBQUEsNEJBQVE7QUFBQSxjQUc1QztBQUFBO0FBQUEsZ0JBRkMsSUFBRztBQUFBLDZFQUNNLGNBQUk7QUFBQTs7Ozs7NEJBQUosV0FBSTtBQUFBOztVQUVYLG9CQVlBLE9BWkEsWUFZQTtBQUFBLFlBWEosb0JBT1M7QUFBQSxjQU5QLE9BQU07QUFBQSxjQUNOLE1BQUs7QUFBQSxjQUNKLFVBQVUsa0JBQU8sQ0FBSyxhQUFNLEtBQUssTUFBTSxRQUFJLENBQUssWUFBSyxLQUFJO0FBQUEsY0FDekQsU0FBTztBQUFBLGdDQUVMLGlCQUFPO0FBQUEsYUFFSCxhQUFNLEtBQUssTUFBTSxzQkFEakIsb0JBR2UsUUFIZixhQUdSLHlFQUFnQjs7O1FBRVgsYUFPUjtBQUFBLFVBTkMsTUFBTTtBQUFBLFVBQ04sbUJBQWlCLDZCQUFzQixzQkFBZTtBQUFBLFVBQ3RELGdCQUFjLDBCQUFtQixzQkFBZTtBQUFBLFVBQ2hELGNBQVksd0JBQWlCLHNCQUFlO0FBQUEsVUFDNUMsV0FBTztBQUFFLDhCQUFRO0FBQVUseUJBQU0sUUFBTztBQUFBO0FBQUEsVUFDeEMsU0FBSyxzQ0FBRSxrQkFBUTtBQUFBIiwibmFtZXMiOltdLCJpZ25vcmVMaXN0IjpbXSwic291cmNlcyI6WyJJbnZlbnRvcnlPcGVyYXRpb25EZXRhaWxQYWdlLnZ1ZSJdLCJzb3VyY2VzQ29udGVudCI6WyI8c2NyaXB0IHNldHVwIGxhbmc9XCJ0c1wiPlxuaW1wb3J0IHsgY29tcHV0ZWQsIGluamVjdCwgcmVmIH0gZnJvbSAndnVlJztcbmltcG9ydCB7IHVzZVF1ZXJ5LCB1c2VRdWVyeUNsaWVudCB9IGZyb20gJ0B0YW5zdGFjay92dWUtcXVlcnknO1xuaW1wb3J0IHsgUm91dGVyTGluaywgdXNlUm91dGUgfSBmcm9tICd2dWUtcm91dGVyJztcblxuaW1wb3J0IHsgSU5WRU5UT1JZX0FQSV9LRVksIHJlcXVpcmVJbnZlbnRvcnlBcGksIHJlc29sdmVWMk11dGF0aW9uIH0gZnJvbSAnLi4vY29yZS9pbnZlbnRvcnktYXBpJztcbmltcG9ydCB7IGludmFsaWRhdGVWMlF1ZXJpZXMsIG9wZXJhdGlvbk11dGF0aW9uSW52YWxpZGF0aW9ucywgb3BlcmF0aW9uUXVlcnlLZXkgfSBmcm9tICcuLi9jb3JlL3YyLWNhY2hlJztcbmltcG9ydCB7IGlzQ29uZmxpY3RFcnJvciwgdG9Eb21haW5BcGlFcnJvciB9IGZyb20gJy4uL2NvcmUvZG9tYWluLWFwaSc7XG5pbXBvcnQgQ29uZmxpY3REaWFsb2cgZnJvbSAnLi4vdWkvQ29uZmxpY3REaWFsb2cudnVlJztcbmltcG9ydCBQYWdlU3RhdGUgZnJvbSAnLi4vdWkvUGFnZVN0YXRlLnZ1ZSc7XG5pbXBvcnQgUHJvYmxlbVN1bW1hcnkgZnJvbSAnLi4vdWkvUHJvYmxlbVN1bW1hcnkudnVlJztcbmltcG9ydCBRdWFudGl0eVRleHQgZnJvbSAnLi4vdWkvUXVhbnRpdHlUZXh0LnZ1ZSc7XG5pbXBvcnQgeyBhc0RlY2ltYWxTdHJpbmcgfSBmcm9tICcuLi9jb3JlL2Zvcm1hdHRlcnMnO1xuaW1wb3J0IHsgbGlzdFN0YXRlLCBwYWdlU3RhdGVNZXNzYWdlLCBwcm9ibGVtQ3VycmVudEV0YWcsIHByb2JsZW1DdXJyZW50VmVyc2lvbiwgcHJvYmxlbVJlcXVlc3RJZCB9IGZyb20gJy4vZG9tYWluLXBhZ2UtaGVscGVycyc7XG5cbmNvbnN0IGFwaSA9IHJlcXVpcmVJbnZlbnRvcnlBcGkoaW5qZWN0KElOVkVOVE9SWV9BUElfS0VZKSk7XG5jb25zdCByb3V0ZSA9IHVzZVJvdXRlKCk7XG5jb25zdCBxdWVyeUNsaWVudCA9IHVzZVF1ZXJ5Q2xpZW50KCk7XG5jb25zdCBpZCA9IGNvbXB1dGVkKCgpID0+IFN0cmluZyhyb3V0ZS5wYXJhbXMub3BlcmF0aW9uSWQpKTtcbmNvbnN0IHF1ZXJ5ID0gdXNlUXVlcnkoeyBxdWVyeUtleTogY29tcHV0ZWQoKCkgPT4gb3BlcmF0aW9uUXVlcnlLZXkoaWQudmFsdWUpKSwgcXVlcnlGbjogKCkgPT4gYXBpLmdldE9wZXJhdGlvbihpZC52YWx1ZSkgfSk7XG5jb25zdCByZWFzb24gPSByZWY8J0RVUExJQ0FURV9FTlRSWScgfCAnV1JPTkdfUVVBTlRJVFknIHwgJ1dST05HX1NLVV9MT0NBVElPTicgfCAnREFUQV9DT1JSRUNUSU9OJz4oJ0RBVEFfQ09SUkVDVElPTicpO1xuY29uc3Qgbm90ZSA9IHJlZignJyk7XG5jb25zdCBwZW5kaW5nID0gcmVmKGZhbHNlKTtcbmNvbnN0IGNvbmZsaWN0ID0gcmVmKGZhbHNlKTtcbmNvbnN0IHN1Y2Nlc3MgPSByZWYoJycpO1xuY29uc3QgbXV0YXRpb25Qcm9ibGVtID0gcmVmPFJldHVyblR5cGU8dHlwZW9mIHRvRG9tYWluQXBpRXJyb3I+Wydwcm9ibGVtJ10+KCk7XG5jb25zdCBzdGF0ZSA9IGNvbXB1dGVkKCgpID0+IGxpc3RTdGF0ZShxdWVyeS5pc1BlbmRpbmcudmFsdWUsIHF1ZXJ5LmRhdGEudmFsdWUgPyAxIDogdW5kZWZpbmVkLCBxdWVyeS5lcnJvci52YWx1ZSkpO1xuY29uc3QgY29weSA9IGNvbXB1dGVkKCgpID0+IHBhZ2VTdGF0ZU1lc3NhZ2Uoc3RhdGUudmFsdWUpKTtcbmNvbnN0IHByb2JsZW0gPSBjb21wdXRlZCgoKSA9PiBxdWVyeS5lcnJvci52YWx1ZSA/IHRvRG9tYWluQXBpRXJyb3IocXVlcnkuZXJyb3IudmFsdWUpLnByb2JsZW0gOiB1bmRlZmluZWQpO1xuZnVuY3Rpb24gY2FuKGNhcGFiaWxpdHk6IHN0cmluZyk6IGJvb2xlYW4geyByZXR1cm4gYXBpLmNhcGFiaWxpdGllcyA9PT0gdW5kZWZpbmVkIHx8IGFwaS5jYXBhYmlsaXRpZXMuaW5jbHVkZXMoY2FwYWJpbGl0eSk7IH1cbmFzeW5jIGZ1bmN0aW9uIHJldmVyc2UoKTogUHJvbWlzZTx2b2lkPiB7XG4gIGNvbnN0IGV0YWcgPSBxdWVyeS5kYXRhLnZhbHVlPy5ldGFnO1xuICBpZiAoIWV0YWcgfHwgcGVuZGluZy52YWx1ZSB8fCAhbm90ZS52YWx1ZS50cmltKCkpIHJldHVybjtcbiAgcGVuZGluZy52YWx1ZSA9IHRydWU7XG4gIG11dGF0aW9uUHJvYmxlbS52YWx1ZSA9IHVuZGVmaW5lZDtcbiAgdHJ5IHtcbiAgICBjb25zdCByZXNvbHZlZCA9IGF3YWl0IHJlc29sdmVWMk11dGF0aW9uKGF3YWl0IGFwaS5yZXZlcnNlT3BlcmF0aW9uKGlkLnZhbHVlLCB7IGFjdGlvbjogJ1JFVkVSU0UnLCByZWFzb25Db2RlOiByZWFzb24udmFsdWUsIG5vdGU6IG5vdGUudmFsdWUudHJpbSgpIH0sIGV0YWcpKTtcbiAgICBzdWNjZXNzLnZhbHVlID0gJ+WGsumUgOW3suWujOaIkOOAgic7XG4gICAgY29uc3QgY29udGV4dCA9IHJlc29sdmVkLmRhdGEucmVzZXJ2YXRpb25JZCA9PT0gbnVsbFxuICAgICAgPyB7IG9wZXJhdGlvbklkOiBpZC52YWx1ZSB9XG4gICAgICA6IHsgb3BlcmF0aW9uSWQ6IGlkLnZhbHVlLCByZXNlcnZhdGlvbklkOiByZXNvbHZlZC5kYXRhLnJlc2VydmF0aW9uSWQgfTtcbiAgICBhd2FpdCBpbnZhbGlkYXRlVjJRdWVyaWVzKHF1ZXJ5Q2xpZW50LCBvcGVyYXRpb25NdXRhdGlvbkludmFsaWRhdGlvbnMoY29udGV4dCkpO1xuICAgIGF3YWl0IHF1ZXJ5LnJlZmV0Y2goKTtcbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICBtdXRhdGlvblByb2JsZW0udmFsdWUgPSB0b0RvbWFpbkFwaUVycm9yKGVycm9yKS5wcm9ibGVtO1xuICAgIGlmIChpc0NvbmZsaWN0RXJyb3IoZXJyb3IpKSBjb25mbGljdC52YWx1ZSA9IHRydWU7XG4gIH0gZmluYWxseSB7IHBlbmRpbmcudmFsdWUgPSBmYWxzZTsgfVxufVxuPC9zY3JpcHQ+XG5cbjx0ZW1wbGF0ZT5cbiAgPGRpdiBjbGFzcz1cInBhZ2UgZG9tYWluLXBhZ2UgZGV0YWlsLXBhZ2VcIj5cbiAgICA8Um91dGVyTGlua1xuICAgICAgY2xhc3M9XCJiYWNrLWxpbmtcIlxuICAgICAgdG89XCIvaW52ZW50b3J5P3RhYj1tb3ZlbWVudHNcIlxuICAgID5cbiAgICAgIOKGkCDov5Tlm57mtYHmsLRcbiAgICA8L1JvdXRlckxpbms+PHNlY3Rpb24gY2xhc3M9XCJwYWdlLWludHJvIGRvbWFpbi1wYWdlX19pbnRyb1wiPlxuICAgICAgPGRpdj5cbiAgICAgICAgPHAgY2xhc3M9XCJleWVicm93XCI+XG4gICAgICAgICAg5bqT5a2Y5pON5L2cXG4gICAgICAgIDwvcD48aDE+5pON5L2c6K+m5oOFPC9oMT48cD7lhrLplIDmmK/luKYgRVRhZyDnmoTmlrDlkb3ku6TvvIzkuI3kvJropobnm5bljp/mk43kvZzvvIzkuZ/kuI3kvJrlnKjlrqLmiLfnq6/lhYjmlLnkvZnpop3jgII8L3A+XG4gICAgICA8L2Rpdj5cbiAgICA8L3NlY3Rpb24+PFBhZ2VTdGF0ZVxuICAgICAgdi1pZj1cInN0YXRlICE9PSAncmVhZHknXCJcbiAgICAgIDpzdGF0ZT1cInN0YXRlXCJcbiAgICAgIDpoZWFkaW5nPVwiY29weS5oZWFkaW5nXCJcbiAgICAgIDptZXNzYWdlPVwiY29weS5tZXNzYWdlXCJcbiAgICAgIDpyZXF1ZXN0LWlkPVwicHJvYmxlbVJlcXVlc3RJZChxdWVyeS5lcnJvci52YWx1ZSlcIlxuICAgICAgYWN0aW9uLWxhYmVsPVwi6YeN5paw5Yqg6L29XCJcbiAgICAgIEBhY3Rpb249XCJxdWVyeS5yZWZldGNoXCJcbiAgICAvPjx0ZW1wbGF0ZSB2LWVsc2UtaWY9XCJxdWVyeS5kYXRhLnZhbHVlXCI+XG4gICAgICA8cFxuICAgICAgICB2LWlmPVwic3VjY2Vzc1wiXG4gICAgICAgIGNsYXNzPVwic3VjY2Vzcy1ub3RpY2VcIlxuICAgICAgICByb2xlPVwic3RhdHVzXCJcbiAgICAgID5cbiAgICAgICAge3sgc3VjY2VzcyB9fVxuICAgICAgPC9wPjxQcm9ibGVtU3VtbWFyeVxuICAgICAgICB2LWlmPVwicHJvYmxlbVwiXG4gICAgICAgIDpwcm9ibGVtPVwicHJvYmxlbVwiXG4gICAgICAvPjxQcm9ibGVtU3VtbWFyeVxuICAgICAgICB2LWlmPVwibXV0YXRpb25Qcm9ibGVtXCJcbiAgICAgICAgOnByb2JsZW09XCJtdXRhdGlvblByb2JsZW1cIlxuICAgICAgLz48YXJ0aWNsZSBjbGFzcz1cImRldGFpbC1jYXJkXCI+XG4gICAgICAgIDxoMj57eyBxdWVyeS5kYXRhLnZhbHVlLmRhdGEub3BlcmF0aW9uVHlwZSB9fSDCtyB7eyBxdWVyeS5kYXRhLnZhbHVlLmRhdGEuc3RhdHVzIH19PC9oMj48ZGw+PGRpdj48ZHQ+SUQ8L2R0PjxkZD57eyBxdWVyeS5kYXRhLnZhbHVlLmRhdGEuaWQgfX08L2RkPjwvZGl2PjxkaXY+PGR0PuWOn+WboDwvZHQ+PGRkPnt7IHF1ZXJ5LmRhdGEudmFsdWUuZGF0YS5yZWFzb25Db2RlID8/ICfigJQnIH19PC9kZD48L2Rpdj48ZGl2PjxkdD7lpIfms6g8L2R0PjxkZD57eyBxdWVyeS5kYXRhLnZhbHVlLmRhdGEubm90ZSA/PyAn4oCUJyB9fTwvZGQ+PC9kaXY+PGRpdj48ZHQ+RVRhZzwvZHQ+PGRkPnt7IHF1ZXJ5LmRhdGEudmFsdWUuZXRhZyB8fCAn57y65bCR54mI5pys5qCH6K+GJyB9fTwvZGQ+PC9kaXY+PC9kbD5cbiAgICAgIDwvYXJ0aWNsZT48c2VjdGlvbiBjbGFzcz1cInRhYmxlLXNjcm9sbFwiPlxuICAgICAgICA8dGFibGUgYXJpYS1sYWJlbD1cIuaTjeS9nOihjFwiPlxuICAgICAgICAgIDx0aGVhZD48dHI+PHRoPlNLVTwvdGg+PHRoPuWcsOeCuTwvdGg+PHRoPuaVsOmHjzwvdGg+PHRoPuWcqOaJi+WPmOWMljwvdGg+PC90cj48L3RoZWFkPjx0Ym9keT5cbiAgICAgICAgICAgIDx0clxuICAgICAgICAgICAgICB2LWZvcj1cImxpbmUgaW4gcXVlcnkuZGF0YS52YWx1ZS5kYXRhLmxpbmVzXCJcbiAgICAgICAgICAgICAgOmtleT1cImxpbmUuaWRcIlxuICAgICAgICAgICAgPlxuICAgICAgICAgICAgICA8dGQ+e3sgbGluZS5za3VJZCB9fTwvdGQ+PHRkPnt7IGxpbmUubG9jYXRpb25JZCB9fTwvdGQ+PHRkPlxuICAgICAgICAgICAgICAgIDxRdWFudGl0eVRleHRcbiAgICAgICAgICAgICAgICAgIDp2YWx1ZT1cImFzRGVjaW1hbFN0cmluZyhsaW5lLnF1YW50aXR5KVwiXG4gICAgICAgICAgICAgICAgICA6dW5pdD1cImxpbmUudW5pdFwiXG4gICAgICAgICAgICAgICAgLz5cbiAgICAgICAgICAgICAgPC90ZD48dGQ+e3sgbGluZS5vbkhhbmREZWx0YSB9fTwvdGQ+XG4gICAgICAgICAgICA8L3RyPlxuICAgICAgICAgIDwvdGJvZHk+XG4gICAgICAgIDwvdGFibGU+XG4gICAgICA8L3NlY3Rpb24+PHNlY3Rpb25cbiAgICAgICAgdi1pZj1cImNhbignaW52ZW50b3J5LmFkanVzdCcpICYmIHF1ZXJ5LmRhdGEudmFsdWUuZGF0YS5zdGF0dXMgPT09ICdQT1NURUQnXCJcbiAgICAgICAgY2xhc3M9XCJjb21tYW5kLXBhbmVsXCJcbiAgICAgID5cbiAgICAgICAgPGgyPuWGsumUgOaTjeS9nDwvaDI+PGRpdiBjbGFzcz1cImxpc3QtdG9vbGJhclwiPlxuICAgICAgICAgIDxsYWJlbCBmb3I9XCJyZXZlcnNlLXJlYXNvblwiPuWOn+WboDwvbGFiZWw+PHNlbGVjdFxuICAgICAgICAgICAgaWQ9XCJyZXZlcnNlLXJlYXNvblwiXG4gICAgICAgICAgICB2LW1vZGVsPVwicmVhc29uXCJcbiAgICAgICAgICA+XG4gICAgICAgICAgICA8b3B0aW9uIHZhbHVlPVwiRFVQTElDQVRFX0VOVFJZXCI+XG4gICAgICAgICAgICAgIOmHjeWkjeW9leWFpVxuICAgICAgICAgICAgPC9vcHRpb24+PG9wdGlvbiB2YWx1ZT1cIldST05HX1FVQU5USVRZXCI+XG4gICAgICAgICAgICAgIOaVsOmHj+mUmeivr1xuICAgICAgICAgICAgPC9vcHRpb24+PG9wdGlvbiB2YWx1ZT1cIldST05HX1NLVV9MT0NBVElPTlwiPlxuICAgICAgICAgICAgICBTS1Uv5Zyw54K56ZSZ6K+vXG4gICAgICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwiREFUQV9DT1JSRUNUSU9OXCI+XG4gICAgICAgICAgICAgIOaVsOaNruS/ruato1xuICAgICAgICAgICAgPC9vcHRpb24+XG4gICAgICAgICAgPC9zZWxlY3Q+PGxhYmVsIGZvcj1cInJldmVyc2Utbm90ZVwiPuivtOaYjjwvbGFiZWw+PGlucHV0XG4gICAgICAgICAgICBpZD1cInJldmVyc2Utbm90ZVwiXG4gICAgICAgICAgICB2LW1vZGVsPVwibm90ZVwiXG4gICAgICAgICAgPlxuICAgICAgICA8L2Rpdj48ZGl2IGNsYXNzPVwiY29tbWFuZC1hY3Rpb25zXCI+XG4gICAgICAgICAgPGJ1dHRvblxuICAgICAgICAgICAgY2xhc3M9XCJidXR0b25cIlxuICAgICAgICAgICAgdHlwZT1cImJ1dHRvblwiXG4gICAgICAgICAgICA6ZGlzYWJsZWQ9XCJwZW5kaW5nIHx8ICFxdWVyeS5kYXRhLnZhbHVlLmV0YWcgfHwgIW5vdGUudHJpbSgpXCJcbiAgICAgICAgICAgIEBjbGljaz1cInJldmVyc2VcIlxuICAgICAgICAgID5cbiAgICAgICAgICAgIHt7IHBlbmRpbmcgPyAn5o+Q5Lqk5Lit4oCmJyA6ICflhrLplIDmk43kvZwnIH19XG4gICAgICAgICAgPC9idXR0b24+PHNwYW5cbiAgICAgICAgICAgIHYtaWY9XCIhcXVlcnkuZGF0YS52YWx1ZS5ldGFnXCJcbiAgICAgICAgICAgIGNsYXNzPVwibXV0ZWQtYWN0aW9uXCJcbiAgICAgICAgICA+57y65bCRIEVUYWfvvIzor7fliLfmlrDlkI7lho3lhpnlhaXjgII8L3NwYW4+XG4gICAgICAgIDwvZGl2PlxuICAgICAgPC9zZWN0aW9uPjxDb25mbGljdERpYWxvZ1xuICAgICAgICA6b3Blbj1cImNvbmZsaWN0XCJcbiAgICAgICAgOmN1cnJlbnQtdmVyc2lvbj1cInByb2JsZW1DdXJyZW50VmVyc2lvbihtdXRhdGlvblByb2JsZW0pXCJcbiAgICAgICAgOmN1cnJlbnQtZXRhZz1cInByb2JsZW1DdXJyZW50RXRhZyhtdXRhdGlvblByb2JsZW0pXCJcbiAgICAgICAgOnJlcXVlc3QtaWQ9XCJwcm9ibGVtUmVxdWVzdElkKG11dGF0aW9uUHJvYmxlbSlcIlxuICAgICAgICBAcmVmcmVzaD1cImNvbmZsaWN0ID0gZmFsc2U7IHF1ZXJ5LnJlZmV0Y2goKVwiXG4gICAgICAgIEBjbG9zZT1cImNvbmZsaWN0ID0gZmFsc2VcIlxuICAgICAgLz5cbiAgICA8L3RlbXBsYXRlPlxuICA8L2Rpdj5cbjwvdGVtcGxhdGU+XG4iXSwiZmlsZSI6Ii9ob21lL2RvbmdsaTkxMS9tdWx0aWNhX3dvcmtzcGFjZXMvam95aG8tMWEzOTAxN2JmMDZmL2pveWhvLTM1LWQ2OGM5OGY3YTQwNS93b3JrdHJlZS9hcHBzL3dlYi9zcmMvcGFnZXMvSW52ZW50b3J5T3BlcmF0aW9uRGV0YWlsUGFnZS52dWUifQ==