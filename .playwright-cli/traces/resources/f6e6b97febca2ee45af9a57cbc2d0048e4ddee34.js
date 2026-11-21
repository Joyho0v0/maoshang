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
        if (isConflictError(error)) conflictOpen.value = true;
      } finally {
        pending.value = false;
      }
    }
    async function refreshAndClose() {
      conflictOpen.value = false;
      await reservationQuery.refetch();
    }
    const __returned__ = { api, route, queryClient, reservationId, reservationQuery, action, reasonCode, note, quantity, pending, success, conflictOpen, state, copy, reservation, etag, firstLine, errors, can, retry, submit, refreshAndClose, get RouterLink() {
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
  key: 2,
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

//# sourceMappingURL=data:application/json;base64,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QUFDO0FBQUEsc0JBRTdCO0FBQUE7QUFBQTtBQUFBLG9CQUFTO0FBQUEsc0JBRUE7QUFBQSx3QkFGUSxPQUFNLGtCQUFpQjtBQUFBLHNCQUFDO0FBQUEsc0JBRXpDO0FBQUE7QUFBQTtBQUFBOzs7O2tDQU5TLGlCQUFVO0FBQUE7NENBT1o7QUFBQSxrQkFBd0M7QUFBQSxvQkFBakMsS0FBSSxtQkFBa0I7QUFBQSxrQkFBQztBQUFBLGtCQUFFO0FBQUE7QUFBQTtBQUFBLGdDQUFRO0FBQUEsa0JBR2hEO0FBQUE7QUFBQSxvQkFGQyxJQUFHO0FBQUEsaUZBQ00sY0FBSTtBQUFBOzs7OztnQ0FBSixXQUFJO0FBQUE7Ozs7OztVQUdiLG9CQVlBLE9BWkEsYUFZQTtBQUFBLFlBWEosb0JBT1M7QUFBQSxjQU5QLE9BQU07QUFBQSxjQUNOLE1BQUs7QUFBQSxjQUNKLFVBQVUsa0JBQU8sQ0FBSyxlQUFJLENBQUs7QUFBQSxjQUMvQixTQUFPO0FBQUEsZ0NBRUwsaUJBQU8sNkJBQVksa0JBQU07QUFBQSxhQUVyQiw2QkFEQSxvQkFHZSxRQUhmLGFBR1IseUVBQWdCOzs7UUFHckIsYUFPRTtBQUFBLFVBTkMsTUFBTTtBQUFBLFVBQ04sbUJBQWlCLDZCQUFzQix3QkFBaUIsTUFBTSxLQUFLO0FBQUEsVUFDbkUsZ0JBQWMsMEJBQW1CLHdCQUFpQixNQUFNLEtBQUs7QUFBQSxVQUM3RCxjQUFZLHdCQUFpQix3QkFBaUIsTUFBTSxLQUFLO0FBQUEsVUFDekQsV0FBUztBQUFBLFVBQ1QsU0FBSyxzQ0FBRSxzQkFBWTtBQUFBIiwibmFtZXMiOltdLCJpZ25vcmVMaXN0IjpbXSwic291cmNlcyI6WyJJbnZlbnRvcnlSZXNlcnZhdGlvbkRldGFpbFBhZ2UudnVlIl0sInNvdXJjZXNDb250ZW50IjpbIjxzY3JpcHQgc2V0dXAgbGFuZz1cInRzXCI+XG5pbXBvcnQgeyBjb21wdXRlZCwgaW5qZWN0LCByZWYgfSBmcm9tICd2dWUnO1xuaW1wb3J0IHsgdXNlUXVlcnksIHVzZVF1ZXJ5Q2xpZW50IH0gZnJvbSAnQHRhbnN0YWNrL3Z1ZS1xdWVyeSc7XG5pbXBvcnQgeyBSb3V0ZXJMaW5rLCB1c2VSb3V0ZSB9IGZyb20gJ3Z1ZS1yb3V0ZXInO1xuXG5pbXBvcnQgeyBJTlZFTlRPUllfQVBJX0tFWSwgcmVxdWlyZUludmVudG9yeUFwaSwgcmVzb2x2ZVYyTXV0YXRpb24gfSBmcm9tICcuLi9jb3JlL2ludmVudG9yeS1hcGknO1xuaW1wb3J0IHsgaW52YWxpZGF0ZVYyUXVlcmllcywgcmVzZXJ2YXRpb25NdXRhdGlvbkludmFsaWRhdGlvbnMsIHJlc2VydmF0aW9uUXVlcnlLZXkgfSBmcm9tICcuLi9jb3JlL3YyLWNhY2hlJztcbmltcG9ydCB7IGlzQ29uZmxpY3RFcnJvciwgdG9Eb21haW5BcGlFcnJvciB9IGZyb20gJy4uL2NvcmUvZG9tYWluLWFwaSc7XG5pbXBvcnQgeyBhc0RlY2ltYWxTdHJpbmcgfSBmcm9tICcuLi9jb3JlL2Zvcm1hdHRlcnMnO1xuaW1wb3J0IENvbmZsaWN0RGlhbG9nIGZyb20gJy4uL3VpL0NvbmZsaWN0RGlhbG9nLnZ1ZSc7XG5pbXBvcnQgUGFnZVN0YXRlIGZyb20gJy4uL3VpL1BhZ2VTdGF0ZS52dWUnO1xuaW1wb3J0IFF1YW50aXR5VGV4dCBmcm9tICcuLi91aS9RdWFudGl0eVRleHQudnVlJztcbmltcG9ydCBQcm9ibGVtU3VtbWFyeSBmcm9tICcuLi91aS9Qcm9ibGVtU3VtbWFyeS52dWUnO1xuaW1wb3J0IHsgbGlzdFN0YXRlLCBwYWdlU3RhdGVNZXNzYWdlLCBwcm9ibGVtQ3VycmVudEV0YWcsIHByb2JsZW1DdXJyZW50VmVyc2lvbiwgcHJvYmxlbVJlcXVlc3RJZCB9IGZyb20gJy4vZG9tYWluLXBhZ2UtaGVscGVycyc7XG5cbmNvbnN0IGFwaSA9IHJlcXVpcmVJbnZlbnRvcnlBcGkoaW5qZWN0KElOVkVOVE9SWV9BUElfS0VZKSk7XG5jb25zdCByb3V0ZSA9IHVzZVJvdXRlKCk7XG5jb25zdCBxdWVyeUNsaWVudCA9IHVzZVF1ZXJ5Q2xpZW50KCk7XG5jb25zdCByZXNlcnZhdGlvbklkID0gY29tcHV0ZWQoKCkgPT4gU3RyaW5nKHJvdXRlLnBhcmFtcy5yZXNlcnZhdGlvbklkKSk7XG5jb25zdCByZXNlcnZhdGlvblF1ZXJ5ID0gdXNlUXVlcnkoeyBxdWVyeUtleTogY29tcHV0ZWQoKCkgPT4gcmVzZXJ2YXRpb25RdWVyeUtleShyZXNlcnZhdGlvbklkLnZhbHVlKSksIHF1ZXJ5Rm46ICgpID0+IGFwaS5nZXRSZXNlcnZhdGlvbihyZXNlcnZhdGlvbklkLnZhbHVlKSB9KTtcbmNvbnN0IGFjdGlvbiA9IHJlZjwnUkVMRUFTRScgfCAnSVNTVUUnPignUkVMRUFTRScpO1xuY29uc3QgcmVhc29uQ29kZSA9IHJlZjwnVVNFUl9SRUxFQVNFJyB8ICdEQVRBX0NPUlJFQ1RJT04nPignVVNFUl9SRUxFQVNFJyk7XG5jb25zdCBub3RlID0gcmVmKCcnKTtcbmNvbnN0IHF1YW50aXR5ID0gcmVmKCcnKTtcbmNvbnN0IHBlbmRpbmcgPSByZWYoZmFsc2UpO1xuY29uc3Qgc3VjY2VzcyA9IHJlZignJyk7XG5jb25zdCBjb25mbGljdE9wZW4gPSByZWYoZmFsc2UpO1xuY29uc3Qgc3RhdGUgPSBjb21wdXRlZCgoKSA9PiBsaXN0U3RhdGUocmVzZXJ2YXRpb25RdWVyeS5pc1BlbmRpbmcudmFsdWUsIHJlc2VydmF0aW9uUXVlcnkuZGF0YS52YWx1ZSA/IDEgOiB1bmRlZmluZWQsIHJlc2VydmF0aW9uUXVlcnkuZXJyb3IudmFsdWUpKTtcbmNvbnN0IGNvcHkgPSBjb21wdXRlZCgoKSA9PiBwYWdlU3RhdGVNZXNzYWdlKHN0YXRlLnZhbHVlKSk7XG5jb25zdCByZXNlcnZhdGlvbiA9IGNvbXB1dGVkKCgpID0+IHJlc2VydmF0aW9uUXVlcnkuZGF0YS52YWx1ZT8uZGF0YSk7XG5jb25zdCBldGFnID0gY29tcHV0ZWQoKCkgPT4gcmVzZXJ2YXRpb25RdWVyeS5kYXRhLnZhbHVlPy5ldGFnID8/ICcnKTtcbmNvbnN0IGZpcnN0TGluZSA9IGNvbXB1dGVkKCgpID0+IHJlc2VydmF0aW9uLnZhbHVlPy5saW5lc1swXSk7XG5jb25zdCBlcnJvcnMgPSBjb21wdXRlZCgoKSA9PiByZXNlcnZhdGlvblF1ZXJ5LmVycm9yLnZhbHVlID8gdG9Eb21haW5BcGlFcnJvcihyZXNlcnZhdGlvblF1ZXJ5LmVycm9yLnZhbHVlKS5wcm9ibGVtIDogdW5kZWZpbmVkKTtcblxuZnVuY3Rpb24gY2FuKGNhcGFiaWxpdHk6IHN0cmluZyk6IGJvb2xlYW4geyByZXR1cm4gYXBpLmNhcGFiaWxpdGllcyA9PT0gdW5kZWZpbmVkIHx8IGFwaS5jYXBhYmlsaXRpZXMuaW5jbHVkZXMoY2FwYWJpbGl0eSk7IH1cbmZ1bmN0aW9uIHJldHJ5KCk6IHZvaWQgeyB2b2lkIHJlc2VydmF0aW9uUXVlcnkucmVmZXRjaCgpOyB9XG5hc3luYyBmdW5jdGlvbiBzdWJtaXQoKTogUHJvbWlzZTx2b2lkPiB7XG4gIGlmICghZXRhZy52YWx1ZSB8fCAhZmlyc3RMaW5lLnZhbHVlIHx8IHBlbmRpbmcudmFsdWUpIHJldHVybjtcbiAgcGVuZGluZy52YWx1ZSA9IHRydWU7XG4gIHN1Y2Nlc3MudmFsdWUgPSAnJztcbiAgdHJ5IHtcbiAgICBjb25zdCBsaW5lID0geyByZXNlcnZhdGlvbkxpbmVJZDogZmlyc3RMaW5lLnZhbHVlLmlkLCBxdWFudGl0eTogcXVhbnRpdHkudmFsdWUgfHwgZmlyc3RMaW5lLnZhbHVlLmFjdGl2ZVF1YW50aXR5IH07XG4gICAgY29uc3QgcmVzdWx0ID0gYWN0aW9uLnZhbHVlID09PSAnUkVMRUFTRSdcbiAgICAgID8gYXdhaXQgYXBpLnJlbGVhc2VSZXNlcnZhdGlvbihyZXNlcnZhdGlvbklkLnZhbHVlLCB7IGFjdGlvbjogJ1JFTEVBU0UnLCByZWFzb25Db2RlOiByZWFzb25Db2RlLnZhbHVlLCBub3RlOiBub3RlLnZhbHVlLCBsaW5lczogW2xpbmVdIH0sIGV0YWcudmFsdWUpXG4gICAgICA6IGF3YWl0IGFwaS5pc3N1ZVJlc2VydmF0aW9uKHJlc2VydmF0aW9uSWQudmFsdWUsIHsgYWN0aW9uOiAnSVNTVUUnLCBsaW5lczogW2xpbmVdIH0sIGV0YWcudmFsdWUpO1xuICAgIGNvbnN0IHJlc29sdmVkID0gYXdhaXQgcmVzb2x2ZVYyTXV0YXRpb24ocmVzdWx0KTtcbiAgICBzdWNjZXNzLnZhbHVlID0gYOaTjeS9nOW3suWujOaIkO+8jOacgOaWsOmihOeVmeeKtuaAge+8miR7cmVzb2x2ZWQuZGF0YS5yZXNlcnZhdGlvbi5zdGF0dXN9YDtcbiAgICBhd2FpdCBpbnZhbGlkYXRlVjJRdWVyaWVzKHF1ZXJ5Q2xpZW50LCByZXNlcnZhdGlvbk11dGF0aW9uSW52YWxpZGF0aW9ucyh7XG4gICAgICByZXNlcnZhdGlvbklkOiByZXNvbHZlZC5kYXRhLnJlc2VydmF0aW9uLmlkLFxuICAgICAgb3BlcmF0aW9uSWQ6IHJlc29sdmVkLmRhdGEub3BlcmF0aW9uLmlkLFxuICAgICAgb3JkZXJJZDogcmVzb2x2ZWQuZGF0YS5yZXNlcnZhdGlvbi5vcmRlcklkLFxuICAgICAgcGF5bWVudElkOiByZXNvbHZlZC5kYXRhLnJlc2VydmF0aW9uLnBheW1lbnRJZCxcbiAgICB9KSk7XG4gICAgYXdhaXQgcmVzZXJ2YXRpb25RdWVyeS5yZWZldGNoKCk7XG4gIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgaWYgKGlzQ29uZmxpY3RFcnJvcihlcnJvcikpIGNvbmZsaWN0T3Blbi52YWx1ZSA9IHRydWU7XG4gIH0gZmluYWxseSB7IHBlbmRpbmcudmFsdWUgPSBmYWxzZTsgfVxufVxuYXN5bmMgZnVuY3Rpb24gcmVmcmVzaEFuZENsb3NlKCk6IFByb21pc2U8dm9pZD4geyBjb25mbGljdE9wZW4udmFsdWUgPSBmYWxzZTsgYXdhaXQgcmVzZXJ2YXRpb25RdWVyeS5yZWZldGNoKCk7IH1cbjwvc2NyaXB0PlxuXG48dGVtcGxhdGU+XG4gIDxkaXYgY2xhc3M9XCJwYWdlIGRvbWFpbi1wYWdlIGRldGFpbC1wYWdlXCI+XG4gICAgPFJvdXRlckxpbmtcbiAgICAgIGNsYXNzPVwiYmFjay1saW5rXCJcbiAgICAgIHRvPVwiL2ludmVudG9yeT90YWI9cmVzZXJ2YXRpb25zXCJcbiAgICA+XG4gICAgICDihpAg6L+U5Zue6aKE55WZXG4gICAgPC9Sb3V0ZXJMaW5rPlxuICAgIDxzZWN0aW9uIGNsYXNzPVwicGFnZS1pbnRybyBkb21haW4tcGFnZV9faW50cm9cIj5cbiAgICAgIDxkaXY+XG4gICAgICAgIDxwIGNsYXNzPVwiZXllYnJvd1wiPlxuICAgICAgICAgIOW6k+WtmOmihOeVmVxuICAgICAgICA8L3A+PGgxPumihOeVmeivpuaDhTwvaDE+PHA+5p2h5Lu25YaZ5YWl5b+F6aG75pC65bim5pyA5pawIEVUYWfvvJvlhpnmk43kvZzmiJDlip/lkI7lj6rmjInmnI3liqHnq6/ov5Tlm57liLfmlrDvvIzkuI3lgZrkuZDop4Lmm7TmlrDjgII8L3A+XG4gICAgICA8L2Rpdj5cbiAgICA8L3NlY3Rpb24+XG4gICAgPFBhZ2VTdGF0ZVxuICAgICAgdi1pZj1cInN0YXRlICE9PSAncmVhZHknXCJcbiAgICAgIDpzdGF0ZT1cInN0YXRlXCJcbiAgICAgIDpoZWFkaW5nPVwiY29weS5oZWFkaW5nXCJcbiAgICAgIDptZXNzYWdlPVwiY29weS5tZXNzYWdlXCJcbiAgICAgIDpyZXF1ZXN0LWlkPVwicHJvYmxlbVJlcXVlc3RJZChyZXNlcnZhdGlvblF1ZXJ5LmVycm9yLnZhbHVlKVwiXG4gICAgICBhY3Rpb24tbGFiZWw9XCLph43mlrDliqDovb1cIlxuICAgICAgQGFjdGlvbj1cInJldHJ5XCJcbiAgICAvPlxuICAgIDx0ZW1wbGF0ZSB2LWVsc2UtaWY9XCJyZXNlcnZhdGlvblwiPlxuICAgICAgPHBcbiAgICAgICAgdi1pZj1cInN1Y2Nlc3NcIlxuICAgICAgICBjbGFzcz1cInN1Y2Nlc3Mtbm90aWNlXCJcbiAgICAgICAgcm9sZT1cInN0YXR1c1wiXG4gICAgICAgIGFyaWEtbGl2ZT1cInBvbGl0ZVwiXG4gICAgICA+XG4gICAgICAgIHt7IHN1Y2Nlc3MgfX1cbiAgICAgIDwvcD5cbiAgICAgIDxQcm9ibGVtU3VtbWFyeVxuICAgICAgICB2LWlmPVwiZXJyb3JzICYmICFpc0NvbmZsaWN0RXJyb3IocmVzZXJ2YXRpb25RdWVyeS5lcnJvci52YWx1ZSlcIlxuICAgICAgICA6cHJvYmxlbT1cImVycm9yc1wiXG4gICAgICAvPlxuICAgICAgPHNlY3Rpb24gY2xhc3M9XCJkZXRhaWwtZ3JpZFwiPlxuICAgICAgICA8YXJ0aWNsZSBjbGFzcz1cImRldGFpbC1jYXJkXCI+XG4gICAgICAgICAgPGgyPumihOeVmeS/oeaBrzwvaDI+PGRsPlxuICAgICAgICAgICAgPGRpdj48ZHQ+SUQ8L2R0PjxkZD57eyByZXNlcnZhdGlvbi5pZCB9fTwvZGQ+PC9kaXY+PGRpdj5cbiAgICAgICAgICAgICAgPGR0PuiuouWNlTwvZHQ+PGRkPlxuICAgICAgICAgICAgICAgIDxSb3V0ZXJMaW5rXG4gICAgICAgICAgICAgICAgICB2LWlmPVwiY2FuKCdvcmRlci5yZWFkJylcIlxuICAgICAgICAgICAgICAgICAgOnRvPVwiYC9vcmRlcnMvJHtyZXNlcnZhdGlvbi5vcmRlcklkfWBcIlxuICAgICAgICAgICAgICAgID5cbiAgICAgICAgICAgICAgICAgIHt7IHJlc2VydmF0aW9uLm9yZGVySWQgfX1cbiAgICAgICAgICAgICAgICA8L1JvdXRlckxpbms+PHNwYW4gdi1lbHNlPnt7IHJlc2VydmF0aW9uLm9yZGVySWQgfX08L3NwYW4+XG4gICAgICAgICAgICAgIDwvZGQ+XG4gICAgICAgICAgICA8L2Rpdj48ZGl2PlxuICAgICAgICAgICAgICA8ZHQ+5pS25qy+PC9kdD48ZGQ+XG4gICAgICAgICAgICAgICAgPFJvdXRlckxpbmtcbiAgICAgICAgICAgICAgICAgIHYtaWY9XCJjYW4oJ3BheW1lbnQucmVhZCcpXCJcbiAgICAgICAgICAgICAgICAgIDp0bz1cImAvcGF5bWVudHMvJHtyZXNlcnZhdGlvbi5wYXltZW50SWR9YFwiXG4gICAgICAgICAgICAgICAgPlxuICAgICAgICAgICAgICAgICAge3sgcmVzZXJ2YXRpb24ucGF5bWVudElkIH19XG4gICAgICAgICAgICAgICAgPC9Sb3V0ZXJMaW5rPjxzcGFuIHYtZWxzZT57eyByZXNlcnZhdGlvbi5wYXltZW50SWQgfX08L3NwYW4+XG4gICAgICAgICAgICAgIDwvZGQ+XG4gICAgICAgICAgICA8L2Rpdj48ZGl2PjxkdD7nirbmgIE8L2R0PjxkZD57eyByZXNlcnZhdGlvbi5zdGF0dXMgfX08L2RkPjwvZGl2PjxkaXY+PGR0PkVUYWc8L2R0PjxkZD57eyBldGFnIHx8ICfnvLrlsJHniYjmnKzmoIfor4YnIH19PC9kZD48L2Rpdj5cbiAgICAgICAgICA8L2RsPlxuICAgICAgICA8L2FydGljbGU+XG4gICAgICAgIDxhcnRpY2xlIGNsYXNzPVwiZGV0YWlsLWNhcmRcIj5cbiAgICAgICAgICA8aDI+5Y+v5omn6KGM5pWw6YePPC9oMj48ZGw+XG4gICAgICAgICAgICA8ZGl2XG4gICAgICAgICAgICAgIHYtZm9yPVwibGluZSBpbiByZXNlcnZhdGlvbi5saW5lc1wiXG4gICAgICAgICAgICAgIDprZXk9XCJsaW5lLmlkXCJcbiAgICAgICAgICAgID5cbiAgICAgICAgICAgICAgPGR0Pnt7IGxpbmUuc2t1SWQgfX08L2R0PjxkZD5cbiAgICAgICAgICAgICAgICA8UXVhbnRpdHlUZXh0XG4gICAgICAgICAgICAgICAgICA6dmFsdWU9XCJhc0RlY2ltYWxTdHJpbmcobGluZS5hY3RpdmVRdWFudGl0eSlcIlxuICAgICAgICAgICAgICAgICAgOnVuaXQ9XCJsaW5lLnVuaXRcIlxuICAgICAgICAgICAgICAgIC8+IDxzbWFsbD7lj6/nlKg8L3NtYWxsPlxuICAgICAgICAgICAgICA8L2RkPlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgPC9kbD5cbiAgICAgICAgPC9hcnRpY2xlPlxuICAgICAgPC9zZWN0aW9uPlxuICAgICAgPHNlY3Rpb25cbiAgICAgICAgdi1pZj1cImNhbignaW52ZW50b3J5LmFkanVzdCcpXCJcbiAgICAgICAgY2xhc3M9XCJjb21tYW5kLXBhbmVsXCJcbiAgICAgID5cbiAgICAgICAgPGgyPuaJp+ihjOmihOeVmeWRveS7pDwvaDI+PHAgY2xhc3M9XCJtdXRlZC1jb3B5XCI+XG4gICAgICAgICAg5b2T5YmN6Lqr5Lu95Y+q5pyJ5Zyo5pyN5Yqh56uv5o6I5LqIIGBpbnZlbnRvcnkuYWRqdXN0YCDkuJTpobXpnaLmjZXojrcgRVRhZyDlkI7miY3og73lhpnlhaXjgIJcbiAgICAgICAgPC9wPjxkaXYgY2xhc3M9XCJsaXN0LXRvb2xiYXJcIj5cbiAgICAgICAgICA8bGFiZWwgZm9yPVwicmVzZXJ2YXRpb24tYWN0aW9uXCI+5Yqo5L2cPC9sYWJlbD48c2VsZWN0XG4gICAgICAgICAgICBpZD1cInJlc2VydmF0aW9uLWFjdGlvblwiXG4gICAgICAgICAgICB2LW1vZGVsPVwiYWN0aW9uXCJcbiAgICAgICAgICA+XG4gICAgICAgICAgICA8b3B0aW9uIHZhbHVlPVwiUkVMRUFTRVwiPlxuICAgICAgICAgICAgICDph4rmlL5cbiAgICAgICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCJJU1NVRVwiPlxuICAgICAgICAgICAgICDlh7rlupNcbiAgICAgICAgICAgIDwvb3B0aW9uPlxuICAgICAgICAgIDwvc2VsZWN0PjxsYWJlbCBmb3I9XCJyZXNlcnZhdGlvbi1xdWFudGl0eVwiPuaVsOmHjzwvbGFiZWw+PGlucHV0XG4gICAgICAgICAgICBpZD1cInJlc2VydmF0aW9uLXF1YW50aXR5XCJcbiAgICAgICAgICAgIHYtbW9kZWw9XCJxdWFudGl0eVwiXG4gICAgICAgICAgICBpbnB1dG1vZGU9XCJkZWNpbWFsXCJcbiAgICAgICAgICAgIHBsYWNlaG9sZGVyPVwiMC4wMDAwMDBcIlxuICAgICAgICAgID48dGVtcGxhdGUgdi1pZj1cImFjdGlvbiA9PT0gJ1JFTEVBU0UnXCI+XG4gICAgICAgICAgICA8bGFiZWwgZm9yPVwicmVzZXJ2YXRpb24tcmVhc29uXCI+5Y6f5ZugPC9sYWJlbD48c2VsZWN0XG4gICAgICAgICAgICAgIGlkPVwicmVzZXJ2YXRpb24tcmVhc29uXCJcbiAgICAgICAgICAgICAgdi1tb2RlbD1cInJlYXNvbkNvZGVcIlxuICAgICAgICAgICAgPlxuICAgICAgICAgICAgICA8b3B0aW9uIHZhbHVlPVwiVVNFUl9SRUxFQVNFXCI+XG4gICAgICAgICAgICAgICAg55So5oi36YeK5pS+XG4gICAgICAgICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCJEQVRBX0NPUlJFQ1RJT05cIj5cbiAgICAgICAgICAgICAgICDmlbDmja7kv67mraNcbiAgICAgICAgICAgICAgPC9vcHRpb24+XG4gICAgICAgICAgICA8L3NlbGVjdD48bGFiZWwgZm9yPVwicmVzZXJ2YXRpb24tbm90ZVwiPuWkh+azqDwvbGFiZWw+PGlucHV0XG4gICAgICAgICAgICAgIGlkPVwicmVzZXJ2YXRpb24tbm90ZVwiXG4gICAgICAgICAgICAgIHYtbW9kZWw9XCJub3RlXCJcbiAgICAgICAgICAgID5cbiAgICAgICAgICA8L3RlbXBsYXRlPlxuICAgICAgICA8L2Rpdj48ZGl2IGNsYXNzPVwiY29tbWFuZC1hY3Rpb25zXCI+XG4gICAgICAgICAgPGJ1dHRvblxuICAgICAgICAgICAgY2xhc3M9XCJidXR0b25cIlxuICAgICAgICAgICAgdHlwZT1cImJ1dHRvblwiXG4gICAgICAgICAgICA6ZGlzYWJsZWQ9XCJwZW5kaW5nIHx8ICFldGFnIHx8ICFmaXJzdExpbmVcIlxuICAgICAgICAgICAgQGNsaWNrPVwic3VibWl0XCJcbiAgICAgICAgICA+XG4gICAgICAgICAgICB7eyBwZW5kaW5nID8gJ+aPkOS6pOS4reKApicgOiBhY3Rpb24gPT09ICdSRUxFQVNFJyA/ICfph4rmlL7pooTnlZknIDogJ+aJp+ihjOWHuuW6kycgfX1cbiAgICAgICAgICA8L2J1dHRvbj48c3BhblxuICAgICAgICAgICAgdi1pZj1cIiFldGFnXCJcbiAgICAgICAgICAgIGNsYXNzPVwibXV0ZWQtYWN0aW9uXCJcbiAgICAgICAgICA+57y65bCRIEVUYWfvvIzor7fliLfmlrDlkI7lho3lhpnlhaXjgII8L3NwYW4+XG4gICAgICAgIDwvZGl2PlxuICAgICAgPC9zZWN0aW9uPlxuICAgICAgPENvbmZsaWN0RGlhbG9nXG4gICAgICAgIDpvcGVuPVwiY29uZmxpY3RPcGVuXCJcbiAgICAgICAgOmN1cnJlbnQtdmVyc2lvbj1cInByb2JsZW1DdXJyZW50VmVyc2lvbihyZXNlcnZhdGlvblF1ZXJ5LmVycm9yLnZhbHVlKVwiXG4gICAgICAgIDpjdXJyZW50LWV0YWc9XCJwcm9ibGVtQ3VycmVudEV0YWcocmVzZXJ2YXRpb25RdWVyeS5lcnJvci52YWx1ZSlcIlxuICAgICAgICA6cmVxdWVzdC1pZD1cInByb2JsZW1SZXF1ZXN0SWQocmVzZXJ2YXRpb25RdWVyeS5lcnJvci52YWx1ZSlcIlxuICAgICAgICBAcmVmcmVzaD1cInJlZnJlc2hBbmRDbG9zZVwiXG4gICAgICAgIEBjbG9zZT1cImNvbmZsaWN0T3BlbiA9IGZhbHNlXCJcbiAgICAgIC8+XG4gICAgPC90ZW1wbGF0ZT5cbiAgPC9kaXY+XG48L3RlbXBsYXRlPlxuIl0sImZpbGUiOiIvaG9tZS9kb25nbGk5MTEvbXVsdGljYV93b3Jrc3BhY2VzL2pveWhvLTFhMzkwMTdiZjA2Zi9qb3loby0zNS00OWJiOGYyMTkwMWIvd29ya3RyZWUvYXBwcy93ZWIvc3JjL3BhZ2VzL0ludmVudG9yeVJlc2VydmF0aW9uRGV0YWlsUGFnZS52dWUifQ==