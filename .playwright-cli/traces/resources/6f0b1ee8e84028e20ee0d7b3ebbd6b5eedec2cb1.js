import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/pages/InventoryReservationDetailPage.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=0d21b3aa";
import { computed, inject, ref } from "/node_modules/.vite/deps/vue.js?v=0d21b3aa";
import { useQuery, useQueryClient } from "/node_modules/.vite/deps/@tanstack_vue-query.js?v=c7a165e3";
import { RouterLink, useRoute } from "/node_modules/.vite/deps/vue-router.js?v=b4e703ee";
import { INVENTORY_API_KEY, requireInventoryApi, resolveV2Mutation } from "/src/core/inventory-api.ts";
import { invalidateV2Queries, reservationMutationInvalidations, reservationQueryKey } from "/src/core/v2-cache.ts";
import { isConflictError, toDomainApiError } from "/src/core/domain-api.ts";
import { asDecimalString } from "/src/core/formatters.ts";
import ConflictDialog from "/src/ui/ConflictDialog.vue";
import PageState from "/src/ui/PageState.vue";
import QuantityText from "/src/ui/QuantityText.vue";
import ProblemSummary from "/src/ui/ProblemSummary.vue";
import { listState, pageStateMessage, problemCurrentEtag, problemCurrentVersion, problemRequestId } from "/src/pages/domain-page-helpers.ts";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "InventoryReservationDetailPage",
  setup(__props, { expose: __expose }) {
    __expose();
    const api = requireInventoryApi(inject(INVENTORY_API_KEY));
    const route = useRoute();
    const queryClient = useQueryClient();
    const reservationId = computed(() => String(route.params.reservationId));
    const reservationQuery = useQuery({ queryKey: computed(() => reservationQueryKey(reservationId.value)), queryFn: () => api.getReservation(reservationId.value) });
    const action = ref("RELEASE");
    const reasonCode = ref("USER_RELEASE");
    const note = ref("");
    const quantity = ref("");
    const pending = ref(false);
    const success = ref("");
    const conflictOpen = ref(false);
    const state = computed(() => listState(reservationQuery.isPending.value, reservationQuery.data.value ? 1 : void 0, reservationQuery.error.value));
    const copy = computed(() => pageStateMessage(state.value));
    const reservation = computed(() => reservationQuery.data.value?.data);
    const etag = computed(() => reservationQuery.data.value?.etag ?? "");
    const firstLine = computed(() => reservation.value?.lines[0]);
    const errors = computed(() => reservationQuery.error.value ? toDomainApiError(reservationQuery.error.value).problem : void 0);
    const mutationProblem = ref();
    function can(capability) {
      return api.capabilities === void 0 || api.capabilities.includes(capability);
    }
    function retry() {
      void reservationQuery.refetch();
    }
    async function submit() {
      if (!etag.value || !firstLine.value || pending.value) return;
      pending.value = true;
      success.value = "";
      mutationProblem.value = void 0;
      try {
        const line = { reservationLineId: firstLine.value.id, quantity: quantity.value || firstLine.value.activeQuantity };
        const result = action.value === "RELEASE" ? await api.releaseReservation(reservationId.value, { action: "RELEASE", reasonCode: reasonCode.value, note: note.value, lines: [line] }, etag.value) : await api.issueReservation(reservationId.value, { action: "ISSUE", lines: [line] }, etag.value);
        const resolved = await resolveV2Mutation(result);
        success.value = `\u64CD\u4F5C\u5DF2\u5B8C\u6210\uFF0C\u6700\u65B0\u9884\u7559\u72B6\u6001\uFF1A${resolved.data.reservation.status}`;
        await invalidateV2Queries(queryClient, reservationMutationInvalidations({
          reservationId: resolved.data.reservation.id,
          operationId: resolved.data.operation.id,
          orderId: resolved.data.reservation.orderId,
          paymentId: resolved.data.reservation.paymentId
        }));
        await reservationQuery.refetch();
      } catch (error) {
        mutationProblem.value = toDomainApiError(error).problem;
        if (isConflictError(error)) conflictOpen.value = true;
      } finally {
        pending.value = false;
      }
    }
    async function refreshAndClose() {
      conflictOpen.value = false;
      await reservationQuery.refetch();
    }
    const __returned__ = { api, route, queryClient, reservationId, reservationQuery, action, reasonCode, note, quantity, pending, success, conflictOpen, state, copy, reservation, etag, firstLine, errors, mutationProblem, can, retry, submit, refreshAndClose, get RouterLink() {
      return RouterLink;
    }, get isConflictError() {
      return isConflictError;
    }, get asDecimalString() {
      return asDecimalString;
    }, ConflictDialog, PageState, QuantityText, ProblemSummary, get problemCurrentEtag() {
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
import { createTextVNode as _createTextVNode, withCtx as _withCtx, createVNode as _createVNode, createElementVNode as _createElementVNode, openBlock as _openBlock, createBlock as _createBlock, createCommentVNode as _createCommentVNode, toDisplayString as _toDisplayString, createElementBlock as _createElementBlock, renderList as _renderList, Fragment as _Fragment, vModelSelect as _vModelSelect, withDirectives as _withDirectives, vModelText as _vModelText } from "/node_modules/.vite/deps/vue.js?v=0d21b3aa";
const _hoisted_1 = { class: "page domain-page detail-page" };
const _hoisted_2 = {
  key: 0,
  class: "success-notice",
  role: "status",
  "aria-live": "polite"
};
const _hoisted_3 = { class: "detail-grid" };
const _hoisted_4 = { class: "detail-card" };
const _hoisted_5 = { key: 1 };
const _hoisted_6 = { key: 1 };
const _hoisted_7 = { class: "detail-card" };
const _hoisted_8 = {
  key: 3,
  class: "command-panel"
};
const _hoisted_9 = { class: "list-toolbar" };
const _hoisted_10 = { class: "command-actions" };
const _hoisted_11 = ["disabled"];
const _hoisted_12 = {
  key: 0,
  class: "muted-action"
};
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return _openBlock(), _createElementBlock("div", _hoisted_1, [
    _createVNode($setup["RouterLink"], {
      class: "back-link",
      to: "/inventory?tab=reservations"
    }, {
      default: _withCtx(() => [..._cache[5] || (_cache[5] = [
        _createTextVNode(
          " \u2190 \u8FD4\u56DE\u9884\u7559 ",
          -1
          /* CACHED */
        )
      ])]),
      _: 1
      /* STABLE */
    }),
    _cache[23] || (_cache[23] = _createElementVNode(
      "section",
      { class: "page-intro domain-page__intro" },
      [
        _createElementVNode("div", null, [
          _createElementVNode("p", { class: "eyebrow" }, " \u5E93\u5B58\u9884\u7559 "),
          _createElementVNode("h1", null, "\u9884\u7559\u8BE6\u60C5"),
          _createElementVNode("p", null, "\u6761\u4EF6\u5199\u5165\u5FC5\u987B\u643A\u5E26\u6700\u65B0 ETag\uFF1B\u5199\u64CD\u4F5C\u6210\u529F\u540E\u53EA\u6309\u670D\u52A1\u7AEF\u8FD4\u56DE\u5237\u65B0\uFF0C\u4E0D\u505A\u4E50\u89C2\u66F4\u65B0\u3002")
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
      "request-id": $setup.problemRequestId($setup.reservationQuery.error.value),
      "action-label": "\u91CD\u65B0\u52A0\u8F7D",
      onAction: $setup.retry
    }, null, 8, ["state", "heading", "message", "request-id"])) : $setup.reservation ? (_openBlock(), _createElementBlock(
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
        $setup.errors && !$setup.isConflictError($setup.reservationQuery.error.value) ? (_openBlock(), _createBlock($setup["ProblemSummary"], {
          key: 1,
          problem: $setup.errors
        }, null, 8, ["problem"])) : _createCommentVNode("v-if", true),
        $setup.mutationProblem ? (_openBlock(), _createBlock($setup["ProblemSummary"], {
          key: 2,
          problem: $setup.mutationProblem
        }, null, 8, ["problem"])) : _createCommentVNode("v-if", true),
        _createElementVNode("section", _hoisted_3, [
          _createElementVNode("article", _hoisted_4, [
            _cache[11] || (_cache[11] = _createElementVNode(
              "h2",
              null,
              "\u9884\u7559\u4FE1\u606F",
              -1
              /* CACHED */
            )),
            _createElementVNode("dl", null, [
              _createElementVNode("div", null, [
                _cache[6] || (_cache[6] = _createElementVNode(
                  "dt",
                  null,
                  "ID",
                  -1
                  /* CACHED */
                )),
                _createElementVNode(
                  "dd",
                  null,
                  _toDisplayString($setup.reservation.id),
                  1
                  /* TEXT */
                )
              ]),
              _createElementVNode("div", null, [
                _cache[7] || (_cache[7] = _createElementVNode(
                  "dt",
                  null,
                  "\u8BA2\u5355",
                  -1
                  /* CACHED */
                )),
                _createElementVNode("dd", null, [
                  $setup.can("order.read") ? (_openBlock(), _createBlock($setup["RouterLink"], {
                    key: 0,
                    to: `/orders/${$setup.reservation.orderId}`
                  }, {
                    default: _withCtx(() => [
                      _createTextVNode(
                        _toDisplayString($setup.reservation.orderId),
                        1
                        /* TEXT */
                      )
                    ]),
                    _: 1
                    /* STABLE */
                  }, 8, ["to"])) : (_openBlock(), _createElementBlock(
                    "span",
                    _hoisted_5,
                    _toDisplayString($setup.reservation.orderId),
                    1
                    /* TEXT */
                  ))
                ])
              ]),
              _createElementVNode("div", null, [
                _cache[8] || (_cache[8] = _createElementVNode(
                  "dt",
                  null,
                  "\u6536\u6B3E",
                  -1
                  /* CACHED */
                )),
                _createElementVNode("dd", null, [
                  $setup.can("payment.read") ? (_openBlock(), _createBlock($setup["RouterLink"], {
                    key: 0,
                    to: `/payments/${$setup.reservation.paymentId}`
                  }, {
                    default: _withCtx(() => [
                      _createTextVNode(
                        _toDisplayString($setup.reservation.paymentId),
                        1
                        /* TEXT */
                      )
                    ]),
                    _: 1
                    /* STABLE */
                  }, 8, ["to"])) : (_openBlock(), _createElementBlock(
                    "span",
                    _hoisted_6,
                    _toDisplayString($setup.reservation.paymentId),
                    1
                    /* TEXT */
                  ))
                ])
              ]),
              _createElementVNode("div", null, [
                _cache[9] || (_cache[9] = _createElementVNode(
                  "dt",
                  null,
                  "\u72B6\u6001",
                  -1
                  /* CACHED */
                )),
                _createElementVNode(
                  "dd",
                  null,
                  _toDisplayString($setup.reservation.status),
                  1
                  /* TEXT */
                )
              ]),
              _createElementVNode("div", null, [
                _cache[10] || (_cache[10] = _createElementVNode(
                  "dt",
                  null,
                  "ETag",
                  -1
                  /* CACHED */
                )),
                _createElementVNode(
                  "dd",
                  null,
                  _toDisplayString($setup.etag || "\u7F3A\u5C11\u7248\u672C\u6807\u8BC6"),
                  1
                  /* TEXT */
                )
              ])
            ])
          ]),
          _createElementVNode("article", _hoisted_7, [
            _cache[14] || (_cache[14] = _createElementVNode(
              "h2",
              null,
              "\u53EF\u6267\u884C\u6570\u91CF",
              -1
              /* CACHED */
            )),
            _createElementVNode("dl", null, [
              (_openBlock(true), _createElementBlock(
                _Fragment,
                null,
                _renderList($setup.reservation.lines, (line) => {
                  return _openBlock(), _createElementBlock("div", {
                    key: line.id
                  }, [
                    _createElementVNode(
                      "dt",
                      null,
                      _toDisplayString(line.skuId),
                      1
                      /* TEXT */
                    ),
                    _createElementVNode("dd", null, [
                      _createVNode($setup["QuantityText"], {
                        value: $setup.asDecimalString(line.activeQuantity),
                        unit: line.unit
                      }, null, 8, ["value", "unit"]),
                      _cache[12] || (_cache[12] = _createTextVNode()),
                      _cache[13] || (_cache[13] = _createElementVNode(
                        "small",
                        null,
                        "\u53EF\u7528",
                        -1
                        /* CACHED */
                      ))
                    ])
                  ]);
                }),
                128
                /* KEYED_FRAGMENT */
              ))
            ])
          ])
        ]),
        $setup.can("inventory.adjust") ? (_openBlock(), _createElementBlock("section", _hoisted_8, [
          _cache[21] || (_cache[21] = _createElementVNode(
            "h2",
            null,
            "\u6267\u884C\u9884\u7559\u547D\u4EE4",
            -1
            /* CACHED */
          )),
          _cache[22] || (_cache[22] = _createElementVNode(
            "p",
            { class: "muted-copy" },
            " \u5F53\u524D\u8EAB\u4EFD\u53EA\u6709\u5728\u670D\u52A1\u7AEF\u6388\u4E88 `inventory.adjust` \u4E14\u9875\u9762\u6355\u83B7 ETag \u540E\u624D\u80FD\u5199\u5165\u3002 ",
            -1
            /* CACHED */
          )),
          _createElementVNode("div", _hoisted_9, [
            _cache[19] || (_cache[19] = _createElementVNode(
              "label",
              { for: "reservation-action" },
              "\u52A8\u4F5C",
              -1
              /* CACHED */
            )),
            _withDirectives(_createElementVNode(
              "select",
              {
                id: "reservation-action",
                "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => $setup.action = $event)
              },
              [..._cache[15] || (_cache[15] = [
                _createElementVNode(
                  "option",
                  { value: "RELEASE" },
                  " \u91CA\u653E ",
                  -1
                  /* CACHED */
                ),
                _createElementVNode(
                  "option",
                  { value: "ISSUE" },
                  " \u51FA\u5E93 ",
                  -1
                  /* CACHED */
                )
              ])],
              512
              /* NEED_PATCH */
            ), [
              [_vModelSelect, $setup.action]
            ]),
            _cache[20] || (_cache[20] = _createElementVNode(
              "label",
              { for: "reservation-quantity" },
              "\u6570\u91CF",
              -1
              /* CACHED */
            )),
            _withDirectives(_createElementVNode(
              "input",
              {
                id: "reservation-quantity",
                "onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => $setup.quantity = $event),
                inputmode: "decimal",
                placeholder: "0.000000"
              },
              null,
              512
              /* NEED_PATCH */
            ), [
              [_vModelText, $setup.quantity]
            ]),
            $setup.action === "RELEASE" ? (_openBlock(), _createElementBlock(
              _Fragment,
              { key: 0 },
              [
                _cache[17] || (_cache[17] = _createElementVNode(
                  "label",
                  { for: "reservation-reason" },
                  "\u539F\u56E0",
                  -1
                  /* CACHED */
                )),
                _withDirectives(_createElementVNode(
                  "select",
                  {
                    id: "reservation-reason",
                    "onUpdate:modelValue": _cache[2] || (_cache[2] = ($event) => $setup.reasonCode = $event)
                  },
                  [..._cache[16] || (_cache[16] = [
                    _createElementVNode(
                      "option",
                      { value: "USER_RELEASE" },
                      " \u7528\u6237\u91CA\u653E ",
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
                  [_vModelSelect, $setup.reasonCode]
                ]),
                _cache[18] || (_cache[18] = _createElementVNode(
                  "label",
                  { for: "reservation-note" },
                  "\u5907\u6CE8",
                  -1
                  /* CACHED */
                )),
                _withDirectives(_createElementVNode(
                  "input",
                  {
                    id: "reservation-note",
                    "onUpdate:modelValue": _cache[3] || (_cache[3] = ($event) => $setup.note = $event)
                  },
                  null,
                  512
                  /* NEED_PATCH */
                ), [
                  [_vModelText, $setup.note]
                ])
              ],
              64
              /* STABLE_FRAGMENT */
            )) : _createCommentVNode("v-if", true)
          ]),
          _createElementVNode("div", _hoisted_10, [
            _createElementVNode("button", {
              class: "button",
              type: "button",
              disabled: $setup.pending || !$setup.etag || !$setup.firstLine,
              onClick: $setup.submit
            }, _toDisplayString($setup.pending ? "\u63D0\u4EA4\u4E2D\u2026" : $setup.action === "RELEASE" ? "\u91CA\u653E\u9884\u7559" : "\u6267\u884C\u51FA\u5E93"), 9, _hoisted_11),
            !$setup.etag ? (_openBlock(), _createElementBlock("span", _hoisted_12, "\u7F3A\u5C11 ETag\uFF0C\u8BF7\u5237\u65B0\u540E\u518D\u5199\u5165\u3002")) : _createCommentVNode("v-if", true)
          ])
        ])) : _createCommentVNode("v-if", true),
        _createVNode($setup["ConflictDialog"], {
          open: $setup.conflictOpen,
          "current-version": $setup.problemCurrentVersion($setup.reservationQuery.error.value),
          "current-etag": $setup.problemCurrentEtag($setup.reservationQuery.error.value),
          "request-id": $setup.problemRequestId($setup.reservationQuery.error.value),
          onRefresh: $setup.refreshAndClose,
          onClose: _cache[4] || (_cache[4] = ($event) => $setup.conflictOpen = false)
        }, null, 8, ["open", "current-version", "current-etag", "request-id"])
      ],
      64
      /* STABLE_FRAGMENT */
    )) : _createCommentVNode("v-if", true)
  ]);
}
_sfc_main.__hmrId = "194d2fed";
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-49bb8f21901b/worktree/apps/web/src/pages/InventoryReservationDetailPage.vue"]]);

//# sourceMappingURL=data:application/json;base64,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QUFBQSxnQ0FBUTtBQUFBLGtCQVNqQztBQUFBO0FBQUEsb0JBUlAsSUFBRztBQUFBLGlGQUNNLG9CQUFVO0FBQUE7O29CQUVuQjtBQUFBLHNCQUVTO0FBQUEsd0JBRkQsT0FBTSxlQUFjO0FBQUEsc0JBQUM7QUFBQSxzQkFFN0I7QUFBQTtBQUFBO0FBQUEsb0JBQVM7QUFBQSxzQkFFQTtBQUFBLHdCQUZRLE9BQU0sa0JBQWlCO0FBQUEsc0JBQUM7QUFBQSxzQkFFekM7QUFBQTtBQUFBO0FBQUE7Ozs7a0NBTlMsaUJBQVU7QUFBQTs0Q0FPWjtBQUFBLGtCQUF3QztBQUFBLG9CQUFqQyxLQUFJLG1CQUFrQjtBQUFBLGtCQUFDO0FBQUEsa0JBQUU7QUFBQTtBQUFBO0FBQUEsZ0NBQVE7QUFBQSxrQkFHaEQ7QUFBQTtBQUFBLG9CQUZDLElBQUc7QUFBQSxpRkFDTSxjQUFJO0FBQUE7Ozs7O2dDQUFKLFdBQUk7QUFBQTs7Ozs7O1VBR2Isb0JBWUEsT0FaQSxhQVlBO0FBQUEsWUFYSixvQkFPUztBQUFBLGNBTlAsT0FBTTtBQUFBLGNBQ04sTUFBSztBQUFBLGNBQ0osVUFBVSxrQkFBTyxDQUFLLGVBQUksQ0FBSztBQUFBLGNBQy9CLFNBQU87QUFBQSxnQ0FFTCxpQkFBTyw2QkFBWSxrQkFBTTtBQUFBLGFBRXJCLDZCQURBLG9CQUdlLFFBSGYsYUFHUix5RUFBZ0I7OztRQUdyQixhQU9FO0FBQUEsVUFOQyxNQUFNO0FBQUEsVUFDTixtQkFBaUIsNkJBQXNCLHdCQUFpQixNQUFNLEtBQUs7QUFBQSxVQUNuRSxnQkFBYywwQkFBbUIsd0JBQWlCLE1BQU0sS0FBSztBQUFBLFVBQzdELGNBQVksd0JBQWlCLHdCQUFpQixNQUFNLEtBQUs7QUFBQSxVQUN6RCxXQUFTO0FBQUEsVUFDVCxTQUFLLHNDQUFFLHNCQUFZO0FBQUEiLCJuYW1lcyI6W10sImlnbm9yZUxpc3QiOltdLCJzb3VyY2VzIjpbIkludmVudG9yeVJlc2VydmF0aW9uRGV0YWlsUGFnZS52dWUiXSwic291cmNlc0NvbnRlbnQiOlsiPHNjcmlwdCBzZXR1cCBsYW5nPVwidHNcIj5cbmltcG9ydCB7IGNvbXB1dGVkLCBpbmplY3QsIHJlZiB9IGZyb20gJ3Z1ZSc7XG5pbXBvcnQgeyB1c2VRdWVyeSwgdXNlUXVlcnlDbGllbnQgfSBmcm9tICdAdGFuc3RhY2svdnVlLXF1ZXJ5JztcbmltcG9ydCB7IFJvdXRlckxpbmssIHVzZVJvdXRlIH0gZnJvbSAndnVlLXJvdXRlcic7XG5cbmltcG9ydCB7IElOVkVOVE9SWV9BUElfS0VZLCByZXF1aXJlSW52ZW50b3J5QXBpLCByZXNvbHZlVjJNdXRhdGlvbiB9IGZyb20gJy4uL2NvcmUvaW52ZW50b3J5LWFwaSc7XG5pbXBvcnQgeyBpbnZhbGlkYXRlVjJRdWVyaWVzLCByZXNlcnZhdGlvbk11dGF0aW9uSW52YWxpZGF0aW9ucywgcmVzZXJ2YXRpb25RdWVyeUtleSB9IGZyb20gJy4uL2NvcmUvdjItY2FjaGUnO1xuaW1wb3J0IHsgaXNDb25mbGljdEVycm9yLCB0b0RvbWFpbkFwaUVycm9yIH0gZnJvbSAnLi4vY29yZS9kb21haW4tYXBpJztcbmltcG9ydCB7IGFzRGVjaW1hbFN0cmluZyB9IGZyb20gJy4uL2NvcmUvZm9ybWF0dGVycyc7XG5pbXBvcnQgQ29uZmxpY3REaWFsb2cgZnJvbSAnLi4vdWkvQ29uZmxpY3REaWFsb2cudnVlJztcbmltcG9ydCBQYWdlU3RhdGUgZnJvbSAnLi4vdWkvUGFnZVN0YXRlLnZ1ZSc7XG5pbXBvcnQgUXVhbnRpdHlUZXh0IGZyb20gJy4uL3VpL1F1YW50aXR5VGV4dC52dWUnO1xuaW1wb3J0IFByb2JsZW1TdW1tYXJ5IGZyb20gJy4uL3VpL1Byb2JsZW1TdW1tYXJ5LnZ1ZSc7XG5pbXBvcnQgeyBsaXN0U3RhdGUsIHBhZ2VTdGF0ZU1lc3NhZ2UsIHByb2JsZW1DdXJyZW50RXRhZywgcHJvYmxlbUN1cnJlbnRWZXJzaW9uLCBwcm9ibGVtUmVxdWVzdElkIH0gZnJvbSAnLi9kb21haW4tcGFnZS1oZWxwZXJzJztcblxuY29uc3QgYXBpID0gcmVxdWlyZUludmVudG9yeUFwaShpbmplY3QoSU5WRU5UT1JZX0FQSV9LRVkpKTtcbmNvbnN0IHJvdXRlID0gdXNlUm91dGUoKTtcbmNvbnN0IHF1ZXJ5Q2xpZW50ID0gdXNlUXVlcnlDbGllbnQoKTtcbmNvbnN0IHJlc2VydmF0aW9uSWQgPSBjb21wdXRlZCgoKSA9PiBTdHJpbmcocm91dGUucGFyYW1zLnJlc2VydmF0aW9uSWQpKTtcbmNvbnN0IHJlc2VydmF0aW9uUXVlcnkgPSB1c2VRdWVyeSh7IHF1ZXJ5S2V5OiBjb21wdXRlZCgoKSA9PiByZXNlcnZhdGlvblF1ZXJ5S2V5KHJlc2VydmF0aW9uSWQudmFsdWUpKSwgcXVlcnlGbjogKCkgPT4gYXBpLmdldFJlc2VydmF0aW9uKHJlc2VydmF0aW9uSWQudmFsdWUpIH0pO1xuY29uc3QgYWN0aW9uID0gcmVmPCdSRUxFQVNFJyB8ICdJU1NVRSc+KCdSRUxFQVNFJyk7XG5jb25zdCByZWFzb25Db2RlID0gcmVmPCdVU0VSX1JFTEVBU0UnIHwgJ0RBVEFfQ09SUkVDVElPTic+KCdVU0VSX1JFTEVBU0UnKTtcbmNvbnN0IG5vdGUgPSByZWYoJycpO1xuY29uc3QgcXVhbnRpdHkgPSByZWYoJycpO1xuY29uc3QgcGVuZGluZyA9IHJlZihmYWxzZSk7XG5jb25zdCBzdWNjZXNzID0gcmVmKCcnKTtcbmNvbnN0IGNvbmZsaWN0T3BlbiA9IHJlZihmYWxzZSk7XG5jb25zdCBzdGF0ZSA9IGNvbXB1dGVkKCgpID0+IGxpc3RTdGF0ZShyZXNlcnZhdGlvblF1ZXJ5LmlzUGVuZGluZy52YWx1ZSwgcmVzZXJ2YXRpb25RdWVyeS5kYXRhLnZhbHVlID8gMSA6IHVuZGVmaW5lZCwgcmVzZXJ2YXRpb25RdWVyeS5lcnJvci52YWx1ZSkpO1xuY29uc3QgY29weSA9IGNvbXB1dGVkKCgpID0+IHBhZ2VTdGF0ZU1lc3NhZ2Uoc3RhdGUudmFsdWUpKTtcbmNvbnN0IHJlc2VydmF0aW9uID0gY29tcHV0ZWQoKCkgPT4gcmVzZXJ2YXRpb25RdWVyeS5kYXRhLnZhbHVlPy5kYXRhKTtcbmNvbnN0IGV0YWcgPSBjb21wdXRlZCgoKSA9PiByZXNlcnZhdGlvblF1ZXJ5LmRhdGEudmFsdWU/LmV0YWcgPz8gJycpO1xuY29uc3QgZmlyc3RMaW5lID0gY29tcHV0ZWQoKCkgPT4gcmVzZXJ2YXRpb24udmFsdWU/LmxpbmVzWzBdKTtcbmNvbnN0IGVycm9ycyA9IGNvbXB1dGVkKCgpID0+IHJlc2VydmF0aW9uUXVlcnkuZXJyb3IudmFsdWUgPyB0b0RvbWFpbkFwaUVycm9yKHJlc2VydmF0aW9uUXVlcnkuZXJyb3IudmFsdWUpLnByb2JsZW0gOiB1bmRlZmluZWQpO1xuY29uc3QgbXV0YXRpb25Qcm9ibGVtID0gcmVmPFJldHVyblR5cGU8dHlwZW9mIHRvRG9tYWluQXBpRXJyb3I+Wydwcm9ibGVtJ10+KCk7XG5cbmZ1bmN0aW9uIGNhbihjYXBhYmlsaXR5OiBzdHJpbmcpOiBib29sZWFuIHsgcmV0dXJuIGFwaS5jYXBhYmlsaXRpZXMgPT09IHVuZGVmaW5lZCB8fCBhcGkuY2FwYWJpbGl0aWVzLmluY2x1ZGVzKGNhcGFiaWxpdHkpOyB9XG5mdW5jdGlvbiByZXRyeSgpOiB2b2lkIHsgdm9pZCByZXNlcnZhdGlvblF1ZXJ5LnJlZmV0Y2goKTsgfVxuYXN5bmMgZnVuY3Rpb24gc3VibWl0KCk6IFByb21pc2U8dm9pZD4ge1xuICBpZiAoIWV0YWcudmFsdWUgfHwgIWZpcnN0TGluZS52YWx1ZSB8fCBwZW5kaW5nLnZhbHVlKSByZXR1cm47XG4gIHBlbmRpbmcudmFsdWUgPSB0cnVlO1xuICBzdWNjZXNzLnZhbHVlID0gJyc7XG4gIG11dGF0aW9uUHJvYmxlbS52YWx1ZSA9IHVuZGVmaW5lZDtcbiAgdHJ5IHtcbiAgICBjb25zdCBsaW5lID0geyByZXNlcnZhdGlvbkxpbmVJZDogZmlyc3RMaW5lLnZhbHVlLmlkLCBxdWFudGl0eTogcXVhbnRpdHkudmFsdWUgfHwgZmlyc3RMaW5lLnZhbHVlLmFjdGl2ZVF1YW50aXR5IH07XG4gICAgY29uc3QgcmVzdWx0ID0gYWN0aW9uLnZhbHVlID09PSAnUkVMRUFTRSdcbiAgICAgID8gYXdhaXQgYXBpLnJlbGVhc2VSZXNlcnZhdGlvbihyZXNlcnZhdGlvbklkLnZhbHVlLCB7IGFjdGlvbjogJ1JFTEVBU0UnLCByZWFzb25Db2RlOiByZWFzb25Db2RlLnZhbHVlLCBub3RlOiBub3RlLnZhbHVlLCBsaW5lczogW2xpbmVdIH0sIGV0YWcudmFsdWUpXG4gICAgICA6IGF3YWl0IGFwaS5pc3N1ZVJlc2VydmF0aW9uKHJlc2VydmF0aW9uSWQudmFsdWUsIHsgYWN0aW9uOiAnSVNTVUUnLCBsaW5lczogW2xpbmVdIH0sIGV0YWcudmFsdWUpO1xuICAgIGNvbnN0IHJlc29sdmVkID0gYXdhaXQgcmVzb2x2ZVYyTXV0YXRpb24ocmVzdWx0KTtcbiAgICBzdWNjZXNzLnZhbHVlID0gYOaTjeS9nOW3suWujOaIkO+8jOacgOaWsOmihOeVmeeKtuaAge+8miR7cmVzb2x2ZWQuZGF0YS5yZXNlcnZhdGlvbi5zdGF0dXN9YDtcbiAgICBhd2FpdCBpbnZhbGlkYXRlVjJRdWVyaWVzKHF1ZXJ5Q2xpZW50LCByZXNlcnZhdGlvbk11dGF0aW9uSW52YWxpZGF0aW9ucyh7XG4gICAgICByZXNlcnZhdGlvbklkOiByZXNvbHZlZC5kYXRhLnJlc2VydmF0aW9uLmlkLFxuICAgICAgb3BlcmF0aW9uSWQ6IHJlc29sdmVkLmRhdGEub3BlcmF0aW9uLmlkLFxuICAgICAgb3JkZXJJZDogcmVzb2x2ZWQuZGF0YS5yZXNlcnZhdGlvbi5vcmRlcklkLFxuICAgICAgcGF5bWVudElkOiByZXNvbHZlZC5kYXRhLnJlc2VydmF0aW9uLnBheW1lbnRJZCxcbiAgICB9KSk7XG4gICAgYXdhaXQgcmVzZXJ2YXRpb25RdWVyeS5yZWZldGNoKCk7XG4gIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgbXV0YXRpb25Qcm9ibGVtLnZhbHVlID0gdG9Eb21haW5BcGlFcnJvcihlcnJvcikucHJvYmxlbTtcbiAgICBpZiAoaXNDb25mbGljdEVycm9yKGVycm9yKSkgY29uZmxpY3RPcGVuLnZhbHVlID0gdHJ1ZTtcbiAgfSBmaW5hbGx5IHsgcGVuZGluZy52YWx1ZSA9IGZhbHNlOyB9XG59XG5hc3luYyBmdW5jdGlvbiByZWZyZXNoQW5kQ2xvc2UoKTogUHJvbWlzZTx2b2lkPiB7IGNvbmZsaWN0T3Blbi52YWx1ZSA9IGZhbHNlOyBhd2FpdCByZXNlcnZhdGlvblF1ZXJ5LnJlZmV0Y2goKTsgfVxuPC9zY3JpcHQ+XG5cbjx0ZW1wbGF0ZT5cbiAgPGRpdiBjbGFzcz1cInBhZ2UgZG9tYWluLXBhZ2UgZGV0YWlsLXBhZ2VcIj5cbiAgICA8Um91dGVyTGlua1xuICAgICAgY2xhc3M9XCJiYWNrLWxpbmtcIlxuICAgICAgdG89XCIvaW52ZW50b3J5P3RhYj1yZXNlcnZhdGlvbnNcIlxuICAgID5cbiAgICAgIOKGkCDov5Tlm57pooTnlZlcbiAgICA8L1JvdXRlckxpbms+XG4gICAgPHNlY3Rpb24gY2xhc3M9XCJwYWdlLWludHJvIGRvbWFpbi1wYWdlX19pbnRyb1wiPlxuICAgICAgPGRpdj5cbiAgICAgICAgPHAgY2xhc3M9XCJleWVicm93XCI+XG4gICAgICAgICAg5bqT5a2Y6aKE55WZXG4gICAgICAgIDwvcD48aDE+6aKE55WZ6K+m5oOFPC9oMT48cD7mnaHku7blhpnlhaXlv4XpobvmkLrluKbmnIDmlrAgRVRhZ++8m+WGmeaTjeS9nOaIkOWKn+WQjuWPquaMieacjeWKoeerr+i/lOWbnuWIt+aWsO+8jOS4jeWBmuS5kOinguabtOaWsOOAgjwvcD5cbiAgICAgIDwvZGl2PlxuICAgIDwvc2VjdGlvbj5cbiAgICA8UGFnZVN0YXRlXG4gICAgICB2LWlmPVwic3RhdGUgIT09ICdyZWFkeSdcIlxuICAgICAgOnN0YXRlPVwic3RhdGVcIlxuICAgICAgOmhlYWRpbmc9XCJjb3B5LmhlYWRpbmdcIlxuICAgICAgOm1lc3NhZ2U9XCJjb3B5Lm1lc3NhZ2VcIlxuICAgICAgOnJlcXVlc3QtaWQ9XCJwcm9ibGVtUmVxdWVzdElkKHJlc2VydmF0aW9uUXVlcnkuZXJyb3IudmFsdWUpXCJcbiAgICAgIGFjdGlvbi1sYWJlbD1cIumHjeaWsOWKoOi9vVwiXG4gICAgICBAYWN0aW9uPVwicmV0cnlcIlxuICAgIC8+XG4gICAgPHRlbXBsYXRlIHYtZWxzZS1pZj1cInJlc2VydmF0aW9uXCI+XG4gICAgICA8cFxuICAgICAgICB2LWlmPVwic3VjY2Vzc1wiXG4gICAgICAgIGNsYXNzPVwic3VjY2Vzcy1ub3RpY2VcIlxuICAgICAgICByb2xlPVwic3RhdHVzXCJcbiAgICAgICAgYXJpYS1saXZlPVwicG9saXRlXCJcbiAgICAgID5cbiAgICAgICAge3sgc3VjY2VzcyB9fVxuICAgICAgPC9wPlxuICAgICAgPFByb2JsZW1TdW1tYXJ5XG4gICAgICAgIHYtaWY9XCJlcnJvcnMgJiYgIWlzQ29uZmxpY3RFcnJvcihyZXNlcnZhdGlvblF1ZXJ5LmVycm9yLnZhbHVlKVwiXG4gICAgICAgIDpwcm9ibGVtPVwiZXJyb3JzXCJcbiAgICAgIC8+XG4gICAgICA8UHJvYmxlbVN1bW1hcnlcbiAgICAgICAgdi1pZj1cIm11dGF0aW9uUHJvYmxlbVwiXG4gICAgICAgIDpwcm9ibGVtPVwibXV0YXRpb25Qcm9ibGVtXCJcbiAgICAgIC8+XG4gICAgICA8c2VjdGlvbiBjbGFzcz1cImRldGFpbC1ncmlkXCI+XG4gICAgICAgIDxhcnRpY2xlIGNsYXNzPVwiZGV0YWlsLWNhcmRcIj5cbiAgICAgICAgICA8aDI+6aKE55WZ5L+h5oGvPC9oMj48ZGw+XG4gICAgICAgICAgICA8ZGl2PjxkdD5JRDwvZHQ+PGRkPnt7IHJlc2VydmF0aW9uLmlkIH19PC9kZD48L2Rpdj48ZGl2PlxuICAgICAgICAgICAgICA8ZHQ+6K6i5Y2VPC9kdD48ZGQ+XG4gICAgICAgICAgICAgICAgPFJvdXRlckxpbmtcbiAgICAgICAgICAgICAgICAgIHYtaWY9XCJjYW4oJ29yZGVyLnJlYWQnKVwiXG4gICAgICAgICAgICAgICAgICA6dG89XCJgL29yZGVycy8ke3Jlc2VydmF0aW9uLm9yZGVySWR9YFwiXG4gICAgICAgICAgICAgICAgPlxuICAgICAgICAgICAgICAgICAge3sgcmVzZXJ2YXRpb24ub3JkZXJJZCB9fVxuICAgICAgICAgICAgICAgIDwvUm91dGVyTGluaz48c3BhbiB2LWVsc2U+e3sgcmVzZXJ2YXRpb24ub3JkZXJJZCB9fTwvc3Bhbj5cbiAgICAgICAgICAgICAgPC9kZD5cbiAgICAgICAgICAgIDwvZGl2PjxkaXY+XG4gICAgICAgICAgICAgIDxkdD7mlLbmrL48L2R0PjxkZD5cbiAgICAgICAgICAgICAgICA8Um91dGVyTGlua1xuICAgICAgICAgICAgICAgICAgdi1pZj1cImNhbigncGF5bWVudC5yZWFkJylcIlxuICAgICAgICAgICAgICAgICAgOnRvPVwiYC9wYXltZW50cy8ke3Jlc2VydmF0aW9uLnBheW1lbnRJZH1gXCJcbiAgICAgICAgICAgICAgICA+XG4gICAgICAgICAgICAgICAgICB7eyByZXNlcnZhdGlvbi5wYXltZW50SWQgfX1cbiAgICAgICAgICAgICAgICA8L1JvdXRlckxpbms+PHNwYW4gdi1lbHNlPnt7IHJlc2VydmF0aW9uLnBheW1lbnRJZCB9fTwvc3Bhbj5cbiAgICAgICAgICAgICAgPC9kZD5cbiAgICAgICAgICAgIDwvZGl2PjxkaXY+PGR0PueKtuaAgTwvZHQ+PGRkPnt7IHJlc2VydmF0aW9uLnN0YXR1cyB9fTwvZGQ+PC9kaXY+PGRpdj48ZHQ+RVRhZzwvZHQ+PGRkPnt7IGV0YWcgfHwgJ+e8uuWwkeeJiOacrOagh+ivhicgfX08L2RkPjwvZGl2PlxuICAgICAgICAgIDwvZGw+XG4gICAgICAgIDwvYXJ0aWNsZT5cbiAgICAgICAgPGFydGljbGUgY2xhc3M9XCJkZXRhaWwtY2FyZFwiPlxuICAgICAgICAgIDxoMj7lj6/miafooYzmlbDph488L2gyPjxkbD5cbiAgICAgICAgICAgIDxkaXZcbiAgICAgICAgICAgICAgdi1mb3I9XCJsaW5lIGluIHJlc2VydmF0aW9uLmxpbmVzXCJcbiAgICAgICAgICAgICAgOmtleT1cImxpbmUuaWRcIlxuICAgICAgICAgICAgPlxuICAgICAgICAgICAgICA8ZHQ+e3sgbGluZS5za3VJZCB9fTwvZHQ+PGRkPlxuICAgICAgICAgICAgICAgIDxRdWFudGl0eVRleHRcbiAgICAgICAgICAgICAgICAgIDp2YWx1ZT1cImFzRGVjaW1hbFN0cmluZyhsaW5lLmFjdGl2ZVF1YW50aXR5KVwiXG4gICAgICAgICAgICAgICAgICA6dW5pdD1cImxpbmUudW5pdFwiXG4gICAgICAgICAgICAgICAgLz4gPHNtYWxsPuWPr+eUqDwvc21hbGw+XG4gICAgICAgICAgICAgIDwvZGQ+XG4gICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICA8L2RsPlxuICAgICAgICA8L2FydGljbGU+XG4gICAgICA8L3NlY3Rpb24+XG4gICAgICA8c2VjdGlvblxuICAgICAgICB2LWlmPVwiY2FuKCdpbnZlbnRvcnkuYWRqdXN0JylcIlxuICAgICAgICBjbGFzcz1cImNvbW1hbmQtcGFuZWxcIlxuICAgICAgPlxuICAgICAgICA8aDI+5omn6KGM6aKE55WZ5ZG95LukPC9oMj48cCBjbGFzcz1cIm11dGVkLWNvcHlcIj5cbiAgICAgICAgICDlvZPliY3ouqvku73lj6rmnInlnKjmnI3liqHnq6/mjojkuoggYGludmVudG9yeS5hZGp1c3RgIOS4lOmhtemdouaNleiOtyBFVGFnIOWQjuaJjeiDveWGmeWFpeOAglxuICAgICAgICA8L3A+PGRpdiBjbGFzcz1cImxpc3QtdG9vbGJhclwiPlxuICAgICAgICAgIDxsYWJlbCBmb3I9XCJyZXNlcnZhdGlvbi1hY3Rpb25cIj7liqjkvZw8L2xhYmVsPjxzZWxlY3RcbiAgICAgICAgICAgIGlkPVwicmVzZXJ2YXRpb24tYWN0aW9uXCJcbiAgICAgICAgICAgIHYtbW9kZWw9XCJhY3Rpb25cIlxuICAgICAgICAgID5cbiAgICAgICAgICAgIDxvcHRpb24gdmFsdWU9XCJSRUxFQVNFXCI+XG4gICAgICAgICAgICAgIOmHiuaUvlxuICAgICAgICAgICAgPC9vcHRpb24+PG9wdGlvbiB2YWx1ZT1cIklTU1VFXCI+XG4gICAgICAgICAgICAgIOWHuuW6k1xuICAgICAgICAgICAgPC9vcHRpb24+XG4gICAgICAgICAgPC9zZWxlY3Q+PGxhYmVsIGZvcj1cInJlc2VydmF0aW9uLXF1YW50aXR5XCI+5pWw6YePPC9sYWJlbD48aW5wdXRcbiAgICAgICAgICAgIGlkPVwicmVzZXJ2YXRpb24tcXVhbnRpdHlcIlxuICAgICAgICAgICAgdi1tb2RlbD1cInF1YW50aXR5XCJcbiAgICAgICAgICAgIGlucHV0bW9kZT1cImRlY2ltYWxcIlxuICAgICAgICAgICAgcGxhY2Vob2xkZXI9XCIwLjAwMDAwMFwiXG4gICAgICAgICAgPjx0ZW1wbGF0ZSB2LWlmPVwiYWN0aW9uID09PSAnUkVMRUFTRSdcIj5cbiAgICAgICAgICAgIDxsYWJlbCBmb3I9XCJyZXNlcnZhdGlvbi1yZWFzb25cIj7ljp/lm6A8L2xhYmVsPjxzZWxlY3RcbiAgICAgICAgICAgICAgaWQ9XCJyZXNlcnZhdGlvbi1yZWFzb25cIlxuICAgICAgICAgICAgICB2LW1vZGVsPVwicmVhc29uQ29kZVwiXG4gICAgICAgICAgICA+XG4gICAgICAgICAgICAgIDxvcHRpb24gdmFsdWU9XCJVU0VSX1JFTEVBU0VcIj5cbiAgICAgICAgICAgICAgICDnlKjmiLfph4rmlL5cbiAgICAgICAgICAgICAgPC9vcHRpb24+PG9wdGlvbiB2YWx1ZT1cIkRBVEFfQ09SUkVDVElPTlwiPlxuICAgICAgICAgICAgICAgIOaVsOaNruS/ruato1xuICAgICAgICAgICAgICA8L29wdGlvbj5cbiAgICAgICAgICAgIDwvc2VsZWN0PjxsYWJlbCBmb3I9XCJyZXNlcnZhdGlvbi1ub3RlXCI+5aSH5rOoPC9sYWJlbD48aW5wdXRcbiAgICAgICAgICAgICAgaWQ9XCJyZXNlcnZhdGlvbi1ub3RlXCJcbiAgICAgICAgICAgICAgdi1tb2RlbD1cIm5vdGVcIlxuICAgICAgICAgICAgPlxuICAgICAgICAgIDwvdGVtcGxhdGU+XG4gICAgICAgIDwvZGl2PjxkaXYgY2xhc3M9XCJjb21tYW5kLWFjdGlvbnNcIj5cbiAgICAgICAgICA8YnV0dG9uXG4gICAgICAgICAgICBjbGFzcz1cImJ1dHRvblwiXG4gICAgICAgICAgICB0eXBlPVwiYnV0dG9uXCJcbiAgICAgICAgICAgIDpkaXNhYmxlZD1cInBlbmRpbmcgfHwgIWV0YWcgfHwgIWZpcnN0TGluZVwiXG4gICAgICAgICAgICBAY2xpY2s9XCJzdWJtaXRcIlxuICAgICAgICAgID5cbiAgICAgICAgICAgIHt7IHBlbmRpbmcgPyAn5o+Q5Lqk5Lit4oCmJyA6IGFjdGlvbiA9PT0gJ1JFTEVBU0UnID8gJ+mHiuaUvumihOeVmScgOiAn5omn6KGM5Ye65bqTJyB9fVxuICAgICAgICAgIDwvYnV0dG9uPjxzcGFuXG4gICAgICAgICAgICB2LWlmPVwiIWV0YWdcIlxuICAgICAgICAgICAgY2xhc3M9XCJtdXRlZC1hY3Rpb25cIlxuICAgICAgICAgID7nvLrlsJEgRVRhZ++8jOivt+WIt+aWsOWQjuWGjeWGmeWFpeOAgjwvc3Bhbj5cbiAgICAgICAgPC9kaXY+XG4gICAgICA8L3NlY3Rpb24+XG4gICAgICA8Q29uZmxpY3REaWFsb2dcbiAgICAgICAgOm9wZW49XCJjb25mbGljdE9wZW5cIlxuICAgICAgICA6Y3VycmVudC12ZXJzaW9uPVwicHJvYmxlbUN1cnJlbnRWZXJzaW9uKHJlc2VydmF0aW9uUXVlcnkuZXJyb3IudmFsdWUpXCJcbiAgICAgICAgOmN1cnJlbnQtZXRhZz1cInByb2JsZW1DdXJyZW50RXRhZyhyZXNlcnZhdGlvblF1ZXJ5LmVycm9yLnZhbHVlKVwiXG4gICAgICAgIDpyZXF1ZXN0LWlkPVwicHJvYmxlbVJlcXVlc3RJZChyZXNlcnZhdGlvblF1ZXJ5LmVycm9yLnZhbHVlKVwiXG4gICAgICAgIEByZWZyZXNoPVwicmVmcmVzaEFuZENsb3NlXCJcbiAgICAgICAgQGNsb3NlPVwiY29uZmxpY3RPcGVuID0gZmFsc2VcIlxuICAgICAgLz5cbiAgICA8L3RlbXBsYXRlPlxuICA8L2Rpdj5cbjwvdGVtcGxhdGU+XG4iXSwiZmlsZSI6Ii9ob21lL2RvbmdsaTkxMS9tdWx0aWNhX3dvcmtzcGFjZXMvam95aG8tMWEzOTAxN2JmMDZmL2pveWhvLTM1LTQ5YmI4ZjIxOTAxYi93b3JrdHJlZS9hcHBzL3dlYi9zcmMvcGFnZXMvSW52ZW50b3J5UmVzZXJ2YXRpb25EZXRhaWxQYWdlLnZ1ZSJ9