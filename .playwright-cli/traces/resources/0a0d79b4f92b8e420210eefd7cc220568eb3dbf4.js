import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/pages/PaymentDetailPage.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { computed, inject, ref } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { useQuery, useQueryClient } from "/node_modules/.vite/deps/@tanstack_vue-query.js?v=4e42ef50";
import { RouterLink, useRoute } from "/node_modules/.vite/deps/vue-router.js?v=4e42ef50";
import { INVENTORY_API_KEY, requireInventoryApi, resolveV2Mutation } from "/src/core/inventory-api.ts";
import { invalidateV2Queries, paymentMutationInvalidations, paymentQueryKey } from "/src/core/v2-cache.ts";
import { isConflictError, toDomainApiError } from "/src/core/domain-api.ts";
import { asDecimalString } from "/src/core/formatters.ts";
import ConflictDialog from "/src/ui/ConflictDialog.vue";
import MoneyText from "/src/ui/MoneyText.vue";
import PageState from "/src/ui/PageState.vue";
import ProblemSummary from "/src/ui/ProblemSummary.vue";
import { listState, pageStateMessage, problemCurrentEtag, problemCurrentVersion, problemRequestId } from "/src/pages/domain-page-helpers.ts";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "PaymentDetailPage",
  setup(__props, { expose: __expose }) {
    __expose();
    const api = requireInventoryApi(inject(INVENTORY_API_KEY));
    const route = useRoute();
    const queryClient = useQueryClient();
    const id = computed(() => String(route.params.paymentId));
    const query = useQuery({ queryKey: computed(() => paymentQueryKey(id.value)), queryFn: () => api.getPayment(id.value) });
    const action = ref("APPROVE");
    const proofFileId = ref("");
    const reviewNote = ref("");
    const rejectReason = ref("");
    const reverseReason = ref("");
    const pending = ref(false);
    const conflict = ref(false);
    const mutationProblem = ref();
    const success = ref("");
    const payment = computed(() => query.data.value?.data);
    const etag = computed(() => query.data.value?.etag ?? "");
    const state = computed(() => listState(query.isPending.value, payment.value ? 1 : void 0, query.error.value));
    const copy = computed(() => pageStateMessage(state.value));
    const canCreate = computed(() => api.capabilities === void 0 || api.capabilities.includes("payment.create"));
    const canReview = computed(() => api.capabilities === void 0 || api.capabilities.includes("payment.review"));
    const isSubmitter = computed(() => payment.value?.submittedBy !== null && payment.value?.submittedBy === api.userId);
    const canAttachProof = computed(() => payment.value?.status === "PENDING" && canCreate.value);
    const canSubmitReview = computed(() => payment.value?.status === "PENDING" && canCreate.value);
    const canReviewPayment = computed(() => payment.value?.status === "PENDING_REVIEW" && canReview.value && !isSubmitter.value);
    const canReversePayment = computed(() => payment.value?.status === "APPROVED" && canReview.value);
    function can(capability) {
      return api.capabilities === void 0 || api.capabilities.includes(capability);
    }
    async function run(command, message) {
      if (!etag.value || pending.value) return;
      pending.value = true;
      mutationProblem.value = void 0;
      success.value = "";
      try {
        const resolved = await resolveV2Mutation(await command());
        success.value = message;
        await invalidateV2Queries(queryClient, paymentMutationInvalidations({ paymentId: resolved.data.id, orderId: resolved.data.orderId }));
        await query.refetch();
      } catch (error) {
        mutationProblem.value = toDomainApiError(error).problem;
        if (isConflictError(error)) conflict.value = true;
      } finally {
        pending.value = false;
      }
    }
    function attachProof() {
      return run(() => api.attachPaymentProof(id.value, { action: "ATTACH_PROOF", fileId: proofFileId.value.trim() }, etag.value), "\u51ED\u8BC1\u5F15\u7528\u5DF2\u9644\u52A0\u3002");
    }
    function submitReview() {
      return run(() => api.submitPaymentReview(id.value, { action: "SUBMIT_REVIEW" }, etag.value), "\u6536\u6B3E\u5DF2\u9001\u5BA1\u3002");
    }
    function review() {
      const input = action.value === "APPROVE" ? { action: "APPROVE", ...reviewNote.value ? { note: reviewNote.value } : {} } : { action: "REJECT", reason: rejectReason.value };
      return run(() => api.reviewPayment(id.value, input, etag.value), action.value === "APPROVE" ? "\u6536\u6B3E\u5DF2\u5BA1\u6838\u901A\u8FC7\u3002" : "\u6536\u6B3E\u5DF2\u9A73\u56DE\u3002");
    }
    function reverse() {
      return run(() => api.reversePayment(id.value, { action: "REVERSE", reason: reverseReason.value }, etag.value), "\u6536\u6B3E\u5DF2\u51B2\u9500\u3002");
    }
    const __returned__ = { api, route, queryClient, id, query, action, proofFileId, reviewNote, rejectReason, reverseReason, pending, conflict, mutationProblem, success, payment, etag, state, copy, canCreate, canReview, isSubmitter, canAttachProof, canSubmitReview, canReviewPayment, canReversePayment, can, run, attachProof, submitReview, review, reverse, get RouterLink() {
      return RouterLink;
    }, get asDecimalString() {
      return asDecimalString;
    }, ConflictDialog, MoneyText, PageState, ProblemSummary, get problemCurrentEtag() {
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
import { createTextVNode as _createTextVNode, withCtx as _withCtx, createVNode as _createVNode, createElementVNode as _createElementVNode, openBlock as _openBlock, createBlock as _createBlock, createCommentVNode as _createCommentVNode, toDisplayString as _toDisplayString, createElementBlock as _createElementBlock, renderList as _renderList, Fragment as _Fragment, vModelText as _vModelText, withDirectives as _withDirectives, vModelSelect as _vModelSelect } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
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
const _hoisted_6 = { class: "detail-card" };
const _hoisted_7 = { class: "history-list" };
const _hoisted_8 = { key: 0 };
const _hoisted_9 = {
  key: 2,
  class: "command-panel"
};
const _hoisted_10 = { class: "list-toolbar" };
const _hoisted_11 = ["disabled"];
const _hoisted_12 = ["disabled"];
const _hoisted_13 = {
  key: 3,
  class: "command-panel"
};
const _hoisted_14 = { class: "list-toolbar" };
const _hoisted_15 = {
  key: 0,
  for: "review-note"
};
const _hoisted_16 = {
  key: 2,
  for: "reject-reason"
};
const _hoisted_17 = ["disabled"];
const _hoisted_18 = {
  key: 4,
  class: "scope-notice",
  role: "note"
};
const _hoisted_19 = {
  key: 5,
  class: "command-panel"
};
const _hoisted_20 = ["disabled"];
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return _openBlock(), _createElementBlock("div", _hoisted_1, [
    _createVNode($setup["RouterLink"], {
      class: "back-link",
      to: "/payments"
    }, {
      default: _withCtx(() => [..._cache[7] || (_cache[7] = [
        _createTextVNode(
          " \u2190 \u8FD4\u56DE\u6536\u6B3E ",
          -1
          /* CACHED */
        )
      ])]),
      _: 1
      /* STABLE */
    }),
    _cache[25] || (_cache[25] = _createElementVNode(
      "section",
      { class: "page-intro domain-page__intro" },
      [
        _createElementVNode("div", null, [
          _createElementVNode("p", { class: "eyebrow" }, " \u5E94\u6536\u4E0E\u6536\u6B3E "),
          _createElementVNode("h1", null, "\u6536\u6B3E\u8BE6\u60C5"),
          _createElementVNode("p", null, "\u51ED\u8BC1\u53EA\u5C55\u793A\u5DF2\u6388\u6743\u7684 fileId \u5F15\u7528\uFF1B\u672C\u9875\u9762\u4E0D\u4E0A\u4F20\u3001\u4E0D\u6D4F\u89C8\u6587\u4EF6\uFF0C\u4E5F\u4E0D\u76F4\u63A5\u6253\u5F00 fileHref\u3002")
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
    }, null, 8, ["state", "heading", "message", "request-id", "onAction"])) : $setup.payment ? (_openBlock(), _createElementBlock(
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
        $setup.mutationProblem ? (_openBlock(), _createBlock($setup["ProblemSummary"], {
          key: 1,
          problem: $setup.mutationProblem
        }, null, 8, ["problem"])) : _createCommentVNode("v-if", true),
        _createElementVNode("section", _hoisted_3, [
          _createElementVNode("article", _hoisted_4, [
            _cache[15] || (_cache[15] = _createElementVNode(
              "h2",
              null,
              "\u6536\u6B3E\u4FE1\u606F",
              -1
              /* CACHED */
            )),
            _createElementVNode("dl", null, [
              _createElementVNode("div", null, [
                _cache[8] || (_cache[8] = _createElementVNode(
                  "dt",
                  null,
                  "ID",
                  -1
                  /* CACHED */
                )),
                _createElementVNode(
                  "dd",
                  null,
                  _toDisplayString($setup.payment.id),
                  1
                  /* TEXT */
                )
              ]),
              _createElementVNode("div", null, [
                _cache[9] || (_cache[9] = _createElementVNode(
                  "dt",
                  null,
                  "\u8BA2\u5355",
                  -1
                  /* CACHED */
                )),
                _createElementVNode("dd", null, [
                  $setup.can("order.read") ? (_openBlock(), _createBlock($setup["RouterLink"], {
                    key: 0,
                    to: `/orders/${$setup.payment.orderId}`
                  }, {
                    default: _withCtx(() => [
                      _createTextVNode(
                        _toDisplayString($setup.payment.orderId),
                        1
                        /* TEXT */
                      )
                    ]),
                    _: 1
                    /* STABLE */
                  }, 8, ["to"])) : (_openBlock(), _createElementBlock(
                    "span",
                    _hoisted_5,
                    _toDisplayString($setup.payment.orderId),
                    1
                    /* TEXT */
                  ))
                ])
              ]),
              _createElementVNode("div", null, [
                _cache[10] || (_cache[10] = _createElementVNode(
                  "dt",
                  null,
                  "\u7C7B\u578B",
                  -1
                  /* CACHED */
                )),
                _createElementVNode(
                  "dd",
                  null,
                  _toDisplayString($setup.payment.paymentType),
                  1
                  /* TEXT */
                )
              ]),
              _createElementVNode("div", null, [
                _cache[11] || (_cache[11] = _createElementVNode(
                  "dt",
                  null,
                  "\u91D1\u989D",
                  -1
                  /* CACHED */
                )),
                _createElementVNode("dd", null, [
                  _createVNode($setup["MoneyText"], {
                    value: $setup.asDecimalString($setup.payment.amount),
                    currency: $setup.payment.currency
                  }, null, 8, ["value", "currency"])
                ])
              ]),
              _createElementVNode("div", null, [
                _cache[12] || (_cache[12] = _createElementVNode(
                  "dt",
                  null,
                  "\u72B6\u6001",
                  -1
                  /* CACHED */
                )),
                _createElementVNode(
                  "dd",
                  null,
                  _toDisplayString($setup.payment.status),
                  1
                  /* TEXT */
                )
              ]),
              _createElementVNode("div", null, [
                _cache[13] || (_cache[13] = _createElementVNode(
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
              ]),
              _createElementVNode("div", null, [
                _cache[14] || (_cache[14] = _createElementVNode(
                  "dt",
                  null,
                  "\u63D0\u4EA4\u4EBA",
                  -1
                  /* CACHED */
                )),
                _createElementVNode(
                  "dd",
                  null,
                  _toDisplayString($setup.payment.submittedBy ?? "\u5C1A\u672A\u9001\u5BA1"),
                  1
                  /* TEXT */
                )
              ])
            ])
          ]),
          _createElementVNode("article", _hoisted_6, [
            _cache[16] || (_cache[16] = _createElementVNode(
              "h2",
              null,
              "\u51ED\u8BC1\u5F15\u7528",
              -1
              /* CACHED */
            )),
            _createElementVNode("ul", _hoisted_7, [
              (_openBlock(true), _createElementBlock(
                _Fragment,
                null,
                _renderList($setup.payment.proofs, (proof) => {
                  return _openBlock(), _createElementBlock(
                    "li",
                    {
                      key: proof.id
                    },
                    _toDisplayString(proof.fileId) + " \xB7 \u9644\u52A0\u4EBA " + _toDisplayString(proof.attachedBy),
                    1
                    /* TEXT */
                  );
                }),
                128
                /* KEYED_FRAGMENT */
              )),
              $setup.payment.proofs.length === 0 ? (_openBlock(), _createElementBlock("li", _hoisted_8, " \u6682\u65E0\u51ED\u8BC1\u5F15\u7528 ")) : _createCommentVNode("v-if", true)
            ])
          ])
        ]),
        $setup.canAttachProof || $setup.canSubmitReview ? (_openBlock(), _createElementBlock("section", _hoisted_9, [
          _cache[18] || (_cache[18] = _createElementVNode(
            "h2",
            null,
            "\u63D0\u4EA4\u4E0E\u51ED\u8BC1",
            -1
            /* CACHED */
          )),
          _createElementVNode("div", _hoisted_10, [
            _cache[17] || (_cache[17] = _createElementVNode(
              "label",
              { for: "proof-file" },
              "\u5DF2\u6709 File UUID",
              -1
              /* CACHED */
            )),
            _withDirectives(_createElementVNode(
              "input",
              {
                id: "proof-file",
                "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => $setup.proofFileId = $event)
              },
              null,
              512
              /* NEED_PATCH */
            ), [
              [_vModelText, $setup.proofFileId]
            ]),
            _createElementVNode("button", {
              class: "button button--quiet button--compact",
              type: "button",
              disabled: $setup.pending || !$setup.etag || !$setup.canAttachProof || !$setup.proofFileId.trim(),
              onClick: $setup.attachProof
            }, " \u9644\u52A0\u51ED\u8BC1\u5F15\u7528 ", 8, _hoisted_11),
            _createElementVNode("button", {
              class: "button button--quiet button--compact",
              type: "button",
              disabled: $setup.pending || !$setup.etag || !$setup.canSubmitReview,
              onClick: $setup.submitReview
            }, " \u9001\u5BA1 ", 8, _hoisted_12)
          ])
        ])) : _createCommentVNode("v-if", true),
        $setup.canReviewPayment ? (_openBlock(), _createElementBlock("section", _hoisted_13, [
          _cache[21] || (_cache[21] = _createElementVNode(
            "h2",
            null,
            "\u5BA1\u6838",
            -1
            /* CACHED */
          )),
          _cache[22] || (_cache[22] = _createElementVNode(
            "p",
            { class: "muted-copy" },
            " \u63D0\u4EA4\u4EBA\u4E0D\u80FD\u5BA1\u6838\u81EA\u5DF1\u7684\u6536\u6B3E\uFF1B\u5F53\u524D\u7528\u6237\u4E0E\u63D0\u4EA4\u4EBA\u76F8\u540C\u65F6\uFF0C\u672C\u9762\u677F\u4F1A\u9690\u85CF\u3002 ",
            -1
            /* CACHED */
          )),
          _createElementVNode("div", _hoisted_14, [
            _cache[20] || (_cache[20] = _createElementVNode(
              "label",
              { for: "review-action" },
              "\u52A8\u4F5C",
              -1
              /* CACHED */
            )),
            _withDirectives(_createElementVNode(
              "select",
              {
                id: "review-action",
                "onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => $setup.action = $event)
              },
              [..._cache[19] || (_cache[19] = [
                _createElementVNode(
                  "option",
                  { value: "APPROVE" },
                  " \u901A\u8FC7 ",
                  -1
                  /* CACHED */
                ),
                _createElementVNode(
                  "option",
                  { value: "REJECT" },
                  " \u9A73\u56DE ",
                  -1
                  /* CACHED */
                )
              ])],
              512
              /* NEED_PATCH */
            ), [
              [_vModelSelect, $setup.action]
            ]),
            $setup.action === "APPROVE" ? (_openBlock(), _createElementBlock("label", _hoisted_15, "\u5907\u6CE8")) : _createCommentVNode("v-if", true),
            $setup.action === "APPROVE" ? _withDirectives((_openBlock(), _createElementBlock(
              "input",
              {
                key: 1,
                id: "review-note",
                "onUpdate:modelValue": _cache[2] || (_cache[2] = ($event) => $setup.reviewNote = $event)
              },
              null,
              512
              /* NEED_PATCH */
            )), [
              [_vModelText, $setup.reviewNote]
            ]) : _createCommentVNode("v-if", true),
            $setup.action === "REJECT" ? (_openBlock(), _createElementBlock("label", _hoisted_16, "\u9A73\u56DE\u539F\u56E0")) : _createCommentVNode("v-if", true),
            $setup.action === "REJECT" ? _withDirectives((_openBlock(), _createElementBlock(
              "input",
              {
                key: 3,
                id: "reject-reason",
                "onUpdate:modelValue": _cache[3] || (_cache[3] = ($event) => $setup.rejectReason = $event)
              },
              null,
              512
              /* NEED_PATCH */
            )), [
              [_vModelText, $setup.rejectReason]
            ]) : _createCommentVNode("v-if", true)
          ]),
          _createElementVNode("button", {
            class: "button",
            type: "button",
            disabled: $setup.pending || !$setup.etag || $setup.action === "REJECT" && !$setup.rejectReason.trim(),
            onClick: $setup.review
          }, _toDisplayString($setup.pending ? "\u63D0\u4EA4\u4E2D\u2026" : $setup.action === "APPROVE" ? "\u5BA1\u6838\u901A\u8FC7" : "\u9A73\u56DE\u6536\u6B3E"), 9, _hoisted_17)
        ])) : $setup.canReview && $setup.isSubmitter && $setup.payment.status === "PENDING_REVIEW" ? (_openBlock(), _createElementBlock("p", _hoisted_18, " \u5F53\u524D\u7528\u6237\u662F\u6536\u6B3E\u63D0\u4EA4\u4EBA\uFF0C\u5BA1\u6838\u52A8\u4F5C\u5DF2\u9690\u85CF\u3002 ")) : _createCommentVNode("v-if", true),
        $setup.canReversePayment ? (_openBlock(), _createElementBlock("section", _hoisted_19, [
          _cache[23] || (_cache[23] = _createElementVNode(
            "h2",
            null,
            "\u51B2\u9500",
            -1
            /* CACHED */
          )),
          _cache[24] || (_cache[24] = _createElementVNode(
            "label",
            { for: "reverse-payment-reason" },
            "\u51B2\u9500\u539F\u56E0",
            -1
            /* CACHED */
          )),
          _withDirectives(_createElementVNode(
            "input",
            {
              id: "reverse-payment-reason",
              "onUpdate:modelValue": _cache[4] || (_cache[4] = ($event) => $setup.reverseReason = $event)
            },
            null,
            512
            /* NEED_PATCH */
          ), [
            [_vModelText, $setup.reverseReason]
          ]),
          _createElementVNode("button", {
            class: "button",
            type: "button",
            disabled: $setup.pending || !$setup.etag || !$setup.reverseReason.trim(),
            onClick: $setup.reverse
          }, " \u51B2\u9500\u6536\u6B3E ", 8, _hoisted_20)
        ])) : _createCommentVNode("v-if", true),
        _createVNode($setup["ConflictDialog"], {
          open: $setup.conflict,
          "current-version": $setup.problemCurrentVersion($setup.mutationProblem),
          "current-etag": $setup.problemCurrentEtag($setup.mutationProblem),
          "request-id": $setup.problemRequestId($setup.mutationProblem),
          onRefresh: _cache[5] || (_cache[5] = ($event) => {
            $setup.conflict = false;
            $setup.query.refetch();
          }),
          onClose: _cache[6] || (_cache[6] = ($event) => $setup.conflict = false)
        }, null, 8, ["open", "current-version", "current-etag", "request-id"])
      ],
      64
      /* STABLE_FRAGMENT */
    )) : _createCommentVNode("v-if", true)
  ]);
}
_sfc_main.__hmrId = "c37fa07c";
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-d68c98f7a405/worktree/apps/web/src/pages/PaymentDetailPage.vue"]]);

//# sourceMappingURL=data:application/json;base64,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c3QiOltdLCJzb3VyY2VzIjpbIlBheW1lbnREZXRhaWxQYWdlLnZ1ZSJdLCJzb3VyY2VzQ29udGVudCI6WyI8c2NyaXB0IHNldHVwIGxhbmc9XCJ0c1wiPlxuaW1wb3J0IHsgY29tcHV0ZWQsIGluamVjdCwgcmVmIH0gZnJvbSAndnVlJztcbmltcG9ydCB7IHVzZVF1ZXJ5LCB1c2VRdWVyeUNsaWVudCB9IGZyb20gJ0B0YW5zdGFjay92dWUtcXVlcnknO1xuaW1wb3J0IHsgUm91dGVyTGluaywgdXNlUm91dGUgfSBmcm9tICd2dWUtcm91dGVyJztcblxuaW1wb3J0IHsgSU5WRU5UT1JZX0FQSV9LRVksIHJlcXVpcmVJbnZlbnRvcnlBcGksIHJlc29sdmVWMk11dGF0aW9uLCB0eXBlIEludmVudG9yeVJlY2VpdmFibGVzQXBpLCB0eXBlIFBheW1lbnRSZXZpZXdSZXF1ZXN0IH0gZnJvbSAnLi4vY29yZS9pbnZlbnRvcnktYXBpJztcbmltcG9ydCB7IGludmFsaWRhdGVWMlF1ZXJpZXMsIHBheW1lbnRNdXRhdGlvbkludmFsaWRhdGlvbnMsIHBheW1lbnRRdWVyeUtleSB9IGZyb20gJy4uL2NvcmUvdjItY2FjaGUnO1xuaW1wb3J0IHsgaXNDb25mbGljdEVycm9yLCB0b0RvbWFpbkFwaUVycm9yIH0gZnJvbSAnLi4vY29yZS9kb21haW4tYXBpJztcbmltcG9ydCB7IGFzRGVjaW1hbFN0cmluZyB9IGZyb20gJy4uL2NvcmUvZm9ybWF0dGVycyc7XG5pbXBvcnQgQ29uZmxpY3REaWFsb2cgZnJvbSAnLi4vdWkvQ29uZmxpY3REaWFsb2cudnVlJztcbmltcG9ydCBNb25leVRleHQgZnJvbSAnLi4vdWkvTW9uZXlUZXh0LnZ1ZSc7XG5pbXBvcnQgUGFnZVN0YXRlIGZyb20gJy4uL3VpL1BhZ2VTdGF0ZS52dWUnO1xuaW1wb3J0IFByb2JsZW1TdW1tYXJ5IGZyb20gJy4uL3VpL1Byb2JsZW1TdW1tYXJ5LnZ1ZSc7XG5pbXBvcnQgeyBsaXN0U3RhdGUsIHBhZ2VTdGF0ZU1lc3NhZ2UsIHByb2JsZW1DdXJyZW50RXRhZywgcHJvYmxlbUN1cnJlbnRWZXJzaW9uLCBwcm9ibGVtUmVxdWVzdElkIH0gZnJvbSAnLi9kb21haW4tcGFnZS1oZWxwZXJzJztcblxuY29uc3QgYXBpID0gcmVxdWlyZUludmVudG9yeUFwaShpbmplY3QoSU5WRU5UT1JZX0FQSV9LRVkpKTtcbmNvbnN0IHJvdXRlID0gdXNlUm91dGUoKTtcbmNvbnN0IHF1ZXJ5Q2xpZW50ID0gdXNlUXVlcnlDbGllbnQoKTtcbmNvbnN0IGlkID0gY29tcHV0ZWQoKCkgPT4gU3RyaW5nKHJvdXRlLnBhcmFtcy5wYXltZW50SWQpKTtcbmNvbnN0IHF1ZXJ5ID0gdXNlUXVlcnkoeyBxdWVyeUtleTogY29tcHV0ZWQoKCkgPT4gcGF5bWVudFF1ZXJ5S2V5KGlkLnZhbHVlKSksIHF1ZXJ5Rm46ICgpID0+IGFwaS5nZXRQYXltZW50KGlkLnZhbHVlKSB9KTtcbmNvbnN0IGFjdGlvbiA9IHJlZjwnQVBQUk9WRScgfCAnUkVKRUNUJz4oJ0FQUFJPVkUnKTtcbmNvbnN0IHByb29mRmlsZUlkID0gcmVmKCcnKTtcbmNvbnN0IHJldmlld05vdGUgPSByZWYoJycpO1xuY29uc3QgcmVqZWN0UmVhc29uID0gcmVmKCcnKTtcbmNvbnN0IHJldmVyc2VSZWFzb24gPSByZWYoJycpO1xuY29uc3QgcGVuZGluZyA9IHJlZihmYWxzZSk7XG5jb25zdCBjb25mbGljdCA9IHJlZihmYWxzZSk7XG5jb25zdCBtdXRhdGlvblByb2JsZW0gPSByZWY8UmV0dXJuVHlwZTx0eXBlb2YgdG9Eb21haW5BcGlFcnJvcj5bJ3Byb2JsZW0nXT4oKTtcbmNvbnN0IHN1Y2Nlc3MgPSByZWYoJycpO1xuY29uc3QgcGF5bWVudCA9IGNvbXB1dGVkKCgpID0+IHF1ZXJ5LmRhdGEudmFsdWU/LmRhdGEpO1xuY29uc3QgZXRhZyA9IGNvbXB1dGVkKCgpID0+IHF1ZXJ5LmRhdGEudmFsdWU/LmV0YWcgPz8gJycpO1xuY29uc3Qgc3RhdGUgPSBjb21wdXRlZCgoKSA9PiBsaXN0U3RhdGUocXVlcnkuaXNQZW5kaW5nLnZhbHVlLCBwYXltZW50LnZhbHVlID8gMSA6IHVuZGVmaW5lZCwgcXVlcnkuZXJyb3IudmFsdWUpKTtcbmNvbnN0IGNvcHkgPSBjb21wdXRlZCgoKSA9PiBwYWdlU3RhdGVNZXNzYWdlKHN0YXRlLnZhbHVlKSk7XG5jb25zdCBjYW5DcmVhdGUgPSBjb21wdXRlZCgoKSA9PiBhcGkuY2FwYWJpbGl0aWVzID09PSB1bmRlZmluZWQgfHwgYXBpLmNhcGFiaWxpdGllcy5pbmNsdWRlcygncGF5bWVudC5jcmVhdGUnKSk7XG5jb25zdCBjYW5SZXZpZXcgPSBjb21wdXRlZCgoKSA9PiBhcGkuY2FwYWJpbGl0aWVzID09PSB1bmRlZmluZWQgfHwgYXBpLmNhcGFiaWxpdGllcy5pbmNsdWRlcygncGF5bWVudC5yZXZpZXcnKSk7XG5jb25zdCBpc1N1Ym1pdHRlciA9IGNvbXB1dGVkKCgpID0+IHBheW1lbnQudmFsdWU/LnN1Ym1pdHRlZEJ5ICE9PSBudWxsICYmIHBheW1lbnQudmFsdWU/LnN1Ym1pdHRlZEJ5ID09PSBhcGkudXNlcklkKTtcbmNvbnN0IGNhbkF0dGFjaFByb29mID0gY29tcHV0ZWQoKCkgPT4gcGF5bWVudC52YWx1ZT8uc3RhdHVzID09PSAnUEVORElORycgJiYgY2FuQ3JlYXRlLnZhbHVlKTtcbmNvbnN0IGNhblN1Ym1pdFJldmlldyA9IGNvbXB1dGVkKCgpID0+IHBheW1lbnQudmFsdWU/LnN0YXR1cyA9PT0gJ1BFTkRJTkcnICYmIGNhbkNyZWF0ZS52YWx1ZSk7XG5jb25zdCBjYW5SZXZpZXdQYXltZW50ID0gY29tcHV0ZWQoKCkgPT4gcGF5bWVudC52YWx1ZT8uc3RhdHVzID09PSAnUEVORElOR19SRVZJRVcnICYmIGNhblJldmlldy52YWx1ZSAmJiAhaXNTdWJtaXR0ZXIudmFsdWUpO1xuY29uc3QgY2FuUmV2ZXJzZVBheW1lbnQgPSBjb21wdXRlZCgoKSA9PiBwYXltZW50LnZhbHVlPy5zdGF0dXMgPT09ICdBUFBST1ZFRCcgJiYgY2FuUmV2aWV3LnZhbHVlKTtcbmZ1bmN0aW9uIGNhbihjYXBhYmlsaXR5OiBzdHJpbmcpOiBib29sZWFuIHsgcmV0dXJuIGFwaS5jYXBhYmlsaXRpZXMgPT09IHVuZGVmaW5lZCB8fCBhcGkuY2FwYWJpbGl0aWVzLmluY2x1ZGVzKGNhcGFiaWxpdHkpOyB9XG5hc3luYyBmdW5jdGlvbiBydW4oY29tbWFuZDogKCkgPT4gUmV0dXJuVHlwZTxJbnZlbnRvcnlSZWNlaXZhYmxlc0FwaVsnY3JlYXRlUGF5bWVudCddPiwgbWVzc2FnZTogc3RyaW5nKTogUHJvbWlzZTx2b2lkPiB7XG4gIGlmICghZXRhZy52YWx1ZSB8fCBwZW5kaW5nLnZhbHVlKSByZXR1cm47XG4gIHBlbmRpbmcudmFsdWUgPSB0cnVlOyBtdXRhdGlvblByb2JsZW0udmFsdWUgPSB1bmRlZmluZWQ7IHN1Y2Nlc3MudmFsdWUgPSAnJztcbiAgdHJ5IHtcbiAgICBjb25zdCByZXNvbHZlZCA9IGF3YWl0IHJlc29sdmVWMk11dGF0aW9uKGF3YWl0IGNvbW1hbmQoKSk7XG4gICAgc3VjY2Vzcy52YWx1ZSA9IG1lc3NhZ2U7XG4gICAgYXdhaXQgaW52YWxpZGF0ZVYyUXVlcmllcyhxdWVyeUNsaWVudCwgcGF5bWVudE11dGF0aW9uSW52YWxpZGF0aW9ucyh7IHBheW1lbnRJZDogcmVzb2x2ZWQuZGF0YS5pZCwgb3JkZXJJZDogcmVzb2x2ZWQuZGF0YS5vcmRlcklkIH0pKTtcbiAgICBhd2FpdCBxdWVyeS5yZWZldGNoKCk7XG4gIH0gY2F0Y2ggKGVycm9yKSB7IG11dGF0aW9uUHJvYmxlbS52YWx1ZSA9IHRvRG9tYWluQXBpRXJyb3IoZXJyb3IpLnByb2JsZW07IGlmIChpc0NvbmZsaWN0RXJyb3IoZXJyb3IpKSBjb25mbGljdC52YWx1ZSA9IHRydWU7IH0gZmluYWxseSB7IHBlbmRpbmcudmFsdWUgPSBmYWxzZTsgfVxufVxuZnVuY3Rpb24gYXR0YWNoUHJvb2YoKTogUHJvbWlzZTx2b2lkPiB7IHJldHVybiBydW4oKCkgPT4gYXBpLmF0dGFjaFBheW1lbnRQcm9vZihpZC52YWx1ZSwgeyBhY3Rpb246ICdBVFRBQ0hfUFJPT0YnLCBmaWxlSWQ6IHByb29mRmlsZUlkLnZhbHVlLnRyaW0oKSB9LCBldGFnLnZhbHVlKSwgJ+WHreivgeW8leeUqOW3sumZhOWKoOOAgicpOyB9XG5mdW5jdGlvbiBzdWJtaXRSZXZpZXcoKTogUHJvbWlzZTx2b2lkPiB7IHJldHVybiBydW4oKCkgPT4gYXBpLnN1Ym1pdFBheW1lbnRSZXZpZXcoaWQudmFsdWUsIHsgYWN0aW9uOiAnU1VCTUlUX1JFVklFVycgfSwgZXRhZy52YWx1ZSksICfmlLbmrL7lt7LpgIHlrqHjgIInKTsgfVxuZnVuY3Rpb24gcmV2aWV3KCk6IFByb21pc2U8dm9pZD4ge1xuICBjb25zdCBpbnB1dDogUGF5bWVudFJldmlld1JlcXVlc3QgPSBhY3Rpb24udmFsdWUgPT09ICdBUFBST1ZFJ1xuICAgID8geyBhY3Rpb246ICdBUFBST1ZFJywgLi4uKHJldmlld05vdGUudmFsdWUgPyB7IG5vdGU6IHJldmlld05vdGUudmFsdWUgfSA6IHt9KSB9XG4gICAgOiB7IGFjdGlvbjogJ1JFSkVDVCcsIHJlYXNvbjogcmVqZWN0UmVhc29uLnZhbHVlIH07XG4gIHJldHVybiBydW4oKCkgPT4gYXBpLnJldmlld1BheW1lbnQoaWQudmFsdWUsIGlucHV0LCBldGFnLnZhbHVlKSwgYWN0aW9uLnZhbHVlID09PSAnQVBQUk9WRScgPyAn5pS25qy+5bey5a6h5qC46YCa6L+H44CCJyA6ICfmlLbmrL7lt7LpqbPlm57jgIInKTtcbn1cbmZ1bmN0aW9uIHJldmVyc2UoKTogUHJvbWlzZTx2b2lkPiB7IHJldHVybiBydW4oKCkgPT4gYXBpLnJldmVyc2VQYXltZW50KGlkLnZhbHVlLCB7IGFjdGlvbjogJ1JFVkVSU0UnLCByZWFzb246IHJldmVyc2VSZWFzb24udmFsdWUgfSwgZXRhZy52YWx1ZSksICfmlLbmrL7lt7LlhrLplIDjgIInKTsgfVxuPC9zY3JpcHQ+XG5cbjx0ZW1wbGF0ZT5cbiAgPGRpdiBjbGFzcz1cInBhZ2UgZG9tYWluLXBhZ2UgZGV0YWlsLXBhZ2VcIj5cbiAgICA8Um91dGVyTGlua1xuICAgICAgY2xhc3M9XCJiYWNrLWxpbmtcIlxuICAgICAgdG89XCIvcGF5bWVudHNcIlxuICAgID5cbiAgICAgIOKGkCDov5Tlm57mlLbmrL5cbiAgICA8L1JvdXRlckxpbms+PHNlY3Rpb24gY2xhc3M9XCJwYWdlLWludHJvIGRvbWFpbi1wYWdlX19pbnRyb1wiPlxuICAgICAgPGRpdj5cbiAgICAgICAgPHAgY2xhc3M9XCJleWVicm93XCI+XG4gICAgICAgICAg5bqU5pS25LiO5pS25qy+XG4gICAgICAgIDwvcD48aDE+5pS25qy+6K+m5oOFPC9oMT48cD7lh63or4Hlj6rlsZXnpLrlt7LmjojmnYPnmoQgZmlsZUlkIOW8leeUqO+8m+acrOmhtemdouS4jeS4iuS8oOOAgeS4jea1j+iniOaWh+S7tu+8jOS5n+S4jeebtOaOpeaJk+W8gCBmaWxlSHJlZuOAgjwvcD5cbiAgICAgIDwvZGl2PlxuICAgIDwvc2VjdGlvbj48UGFnZVN0YXRlXG4gICAgICB2LWlmPVwic3RhdGUgIT09ICdyZWFkeSdcIlxuICAgICAgOnN0YXRlPVwic3RhdGVcIlxuICAgICAgOmhlYWRpbmc9XCJjb3B5LmhlYWRpbmdcIlxuICAgICAgOm1lc3NhZ2U9XCJjb3B5Lm1lc3NhZ2VcIlxuICAgICAgOnJlcXVlc3QtaWQ9XCJwcm9ibGVtUmVxdWVzdElkKHF1ZXJ5LmVycm9yLnZhbHVlKVwiXG4gICAgICBhY3Rpb24tbGFiZWw9XCLph43mlrDliqDovb1cIlxuICAgICAgQGFjdGlvbj1cInF1ZXJ5LnJlZmV0Y2hcIlxuICAgIC8+PHRlbXBsYXRlIHYtZWxzZS1pZj1cInBheW1lbnRcIj5cbiAgICAgIDxwXG4gICAgICAgIHYtaWY9XCJzdWNjZXNzXCJcbiAgICAgICAgY2xhc3M9XCJzdWNjZXNzLW5vdGljZVwiXG4gICAgICAgIHJvbGU9XCJzdGF0dXNcIlxuICAgICAgICBhcmlhLWxpdmU9XCJwb2xpdGVcIlxuICAgICAgPlxuICAgICAgICB7eyBzdWNjZXNzIH19XG4gICAgICA8L3A+PFByb2JsZW1TdW1tYXJ5XG4gICAgICAgIHYtaWY9XCJtdXRhdGlvblByb2JsZW1cIlxuICAgICAgICA6cHJvYmxlbT1cIm11dGF0aW9uUHJvYmxlbVwiXG4gICAgICAvPjxzZWN0aW9uIGNsYXNzPVwiZGV0YWlsLWdyaWRcIj5cbiAgICAgICAgPGFydGljbGUgY2xhc3M9XCJkZXRhaWwtY2FyZFwiPlxuICAgICAgICAgIDxoMj7mlLbmrL7kv6Hmga88L2gyPjxkbD5cbiAgICAgICAgICAgIDxkaXY+PGR0PklEPC9kdD48ZGQ+e3sgcGF5bWVudC5pZCB9fTwvZGQ+PC9kaXY+PGRpdj5cbiAgICAgICAgICAgICAgPGR0PuiuouWNlTwvZHQ+PGRkPlxuICAgICAgICAgICAgICAgIDxSb3V0ZXJMaW5rXG4gICAgICAgICAgICAgICAgICB2LWlmPVwiY2FuKCdvcmRlci5yZWFkJylcIlxuICAgICAgICAgICAgICAgICAgOnRvPVwiYC9vcmRlcnMvJHtwYXltZW50Lm9yZGVySWR9YFwiXG4gICAgICAgICAgICAgICAgPlxuICAgICAgICAgICAgICAgICAge3sgcGF5bWVudC5vcmRlcklkIH19XG4gICAgICAgICAgICAgICAgPC9Sb3V0ZXJMaW5rPjxzcGFuIHYtZWxzZT57eyBwYXltZW50Lm9yZGVySWQgfX08L3NwYW4+XG4gICAgICAgICAgICAgIDwvZGQ+XG4gICAgICAgICAgICA8L2Rpdj48ZGl2PjxkdD7nsbvlnos8L2R0PjxkZD57eyBwYXltZW50LnBheW1lbnRUeXBlIH19PC9kZD48L2Rpdj48ZGl2PlxuICAgICAgICAgICAgICA8ZHQ+6YeR6aKdPC9kdD48ZGQ+XG4gICAgICAgICAgICAgICAgPE1vbmV5VGV4dFxuICAgICAgICAgICAgICAgICAgOnZhbHVlPVwiYXNEZWNpbWFsU3RyaW5nKHBheW1lbnQuYW1vdW50KVwiXG4gICAgICAgICAgICAgICAgICA6Y3VycmVuY3k9XCJwYXltZW50LmN1cnJlbmN5XCJcbiAgICAgICAgICAgICAgICAvPlxuICAgICAgICAgICAgICA8L2RkPlxuICAgICAgICAgICAgPC9kaXY+PGRpdj48ZHQ+54q25oCBPC9kdD48ZGQ+e3sgcGF5bWVudC5zdGF0dXMgfX08L2RkPjwvZGl2PjxkaXY+PGR0PkVUYWc8L2R0PjxkZD57eyBldGFnIHx8ICfnvLrlsJHniYjmnKzmoIfor4YnIH19PC9kZD48L2Rpdj48ZGl2PjxkdD7mj5DkuqTkuro8L2R0PjxkZD57eyBwYXltZW50LnN1Ym1pdHRlZEJ5ID8/ICflsJrmnKrpgIHlrqEnIH19PC9kZD48L2Rpdj5cbiAgICAgICAgICA8L2RsPlxuICAgICAgICA8L2FydGljbGU+PGFydGljbGUgY2xhc3M9XCJkZXRhaWwtY2FyZFwiPlxuICAgICAgICAgIDxoMj7lh63or4HlvJXnlKg8L2gyPjx1bCBjbGFzcz1cImhpc3RvcnktbGlzdFwiPlxuICAgICAgICAgICAgPGxpXG4gICAgICAgICAgICAgIHYtZm9yPVwicHJvb2YgaW4gcGF5bWVudC5wcm9vZnNcIlxuICAgICAgICAgICAgICA6a2V5PVwicHJvb2YuaWRcIlxuICAgICAgICAgICAgPlxuICAgICAgICAgICAgICB7eyBwcm9vZi5maWxlSWQgfX0gwrcg6ZmE5Yqg5Lq6IHt7IHByb29mLmF0dGFjaGVkQnkgfX1cbiAgICAgICAgICAgIDwvbGk+PGxpIHYtaWY9XCJwYXltZW50LnByb29mcy5sZW5ndGggPT09IDBcIj5cbiAgICAgICAgICAgICAg5pqC5peg5Yet6K+B5byV55SoXG4gICAgICAgICAgICA8L2xpPlxuICAgICAgICAgIDwvdWw+XG4gICAgICAgIDwvYXJ0aWNsZT5cbiAgICAgIDwvc2VjdGlvbj48c2VjdGlvblxuICAgICAgICB2LWlmPVwiY2FuQXR0YWNoUHJvb2YgfHwgY2FuU3VibWl0UmV2aWV3XCJcbiAgICAgICAgY2xhc3M9XCJjb21tYW5kLXBhbmVsXCJcbiAgICAgID5cbiAgICAgICAgPGgyPuaPkOS6pOS4juWHreivgTwvaDI+PGRpdiBjbGFzcz1cImxpc3QtdG9vbGJhclwiPlxuICAgICAgICAgIDxsYWJlbCBmb3I9XCJwcm9vZi1maWxlXCI+5bey5pyJIEZpbGUgVVVJRDwvbGFiZWw+PGlucHV0XG4gICAgICAgICAgICBpZD1cInByb29mLWZpbGVcIlxuICAgICAgICAgICAgdi1tb2RlbD1cInByb29mRmlsZUlkXCJcbiAgICAgICAgICA+PGJ1dHRvblxuICAgICAgICAgICAgY2xhc3M9XCJidXR0b24gYnV0dG9uLS1xdWlldCBidXR0b24tLWNvbXBhY3RcIlxuICAgICAgICAgICAgdHlwZT1cImJ1dHRvblwiXG4gICAgICAgICAgICA6ZGlzYWJsZWQ9XCJwZW5kaW5nIHx8ICFldGFnIHx8ICFjYW5BdHRhY2hQcm9vZiB8fCAhcHJvb2ZGaWxlSWQudHJpbSgpXCJcbiAgICAgICAgICAgIEBjbGljaz1cImF0dGFjaFByb29mXCJcbiAgICAgICAgICA+XG4gICAgICAgICAgICDpmYTliqDlh63or4HlvJXnlKhcbiAgICAgICAgICA8L2J1dHRvbj48YnV0dG9uXG4gICAgICAgICAgICBjbGFzcz1cImJ1dHRvbiBidXR0b24tLXF1aWV0IGJ1dHRvbi0tY29tcGFjdFwiXG4gICAgICAgICAgICB0eXBlPVwiYnV0dG9uXCJcbiAgICAgICAgICAgIDpkaXNhYmxlZD1cInBlbmRpbmcgfHwgIWV0YWcgfHwgIWNhblN1Ym1pdFJldmlld1wiXG4gICAgICAgICAgICBAY2xpY2s9XCJzdWJtaXRSZXZpZXdcIlxuICAgICAgICAgID5cbiAgICAgICAgICAgIOmAgeWuoVxuICAgICAgICAgIDwvYnV0dG9uPlxuICAgICAgICA8L2Rpdj5cbiAgICAgIDwvc2VjdGlvbj48c2VjdGlvblxuICAgICAgICB2LWlmPVwiY2FuUmV2aWV3UGF5bWVudFwiXG4gICAgICAgIGNsYXNzPVwiY29tbWFuZC1wYW5lbFwiXG4gICAgICA+XG4gICAgICAgIDxoMj7lrqHmoLg8L2gyPjxwIGNsYXNzPVwibXV0ZWQtY29weVwiPlxuICAgICAgICAgIOaPkOS6pOS6uuS4jeiDveWuoeaguOiHquW3seeahOaUtuasvu+8m+W9k+WJjeeUqOaIt+S4juaPkOS6pOS6uuebuOWQjOaXtu+8jOacrOmdouadv+S8mumakOiXj+OAglxuICAgICAgICA8L3A+PGRpdiBjbGFzcz1cImxpc3QtdG9vbGJhclwiPlxuICAgICAgICAgIDxsYWJlbCBmb3I9XCJyZXZpZXctYWN0aW9uXCI+5Yqo5L2cPC9sYWJlbD48c2VsZWN0XG4gICAgICAgICAgICBpZD1cInJldmlldy1hY3Rpb25cIlxuICAgICAgICAgICAgdi1tb2RlbD1cImFjdGlvblwiXG4gICAgICAgICAgPlxuICAgICAgICAgICAgPG9wdGlvbiB2YWx1ZT1cIkFQUFJPVkVcIj5cbiAgICAgICAgICAgICAg6YCa6L+HXG4gICAgICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwiUkVKRUNUXCI+XG4gICAgICAgICAgICAgIOmps+WbnlxuICAgICAgICAgICAgPC9vcHRpb24+XG4gICAgICAgICAgPC9zZWxlY3Q+PGxhYmVsXG4gICAgICAgICAgICB2LWlmPVwiYWN0aW9uID09PSAnQVBQUk9WRSdcIlxuICAgICAgICAgICAgZm9yPVwicmV2aWV3LW5vdGVcIlxuICAgICAgICAgID7lpIfms6g8L2xhYmVsPjxpbnB1dFxuICAgICAgICAgICAgdi1pZj1cImFjdGlvbiA9PT0gJ0FQUFJPVkUnXCJcbiAgICAgICAgICAgIGlkPVwicmV2aWV3LW5vdGVcIlxuICAgICAgICAgICAgdi1tb2RlbD1cInJldmlld05vdGVcIlxuICAgICAgICAgID48bGFiZWxcbiAgICAgICAgICAgIHYtaWY9XCJhY3Rpb24gPT09ICdSRUpFQ1QnXCJcbiAgICAgICAgICAgIGZvcj1cInJlamVjdC1yZWFzb25cIlxuICAgICAgICAgID7pqbPlm57ljp/lm6A8L2xhYmVsPjxpbnB1dFxuICAgICAgICAgICAgdi1pZj1cImFjdGlvbiA9PT0gJ1JFSkVDVCdcIlxuICAgICAgICAgICAgaWQ9XCJyZWplY3QtcmVhc29uXCJcbiAgICAgICAgICAgIHYtbW9kZWw9XCJyZWplY3RSZWFzb25cIlxuICAgICAgICAgID5cbiAgICAgICAgPC9kaXY+PGJ1dHRvblxuICAgICAgICAgIGNsYXNzPVwiYnV0dG9uXCJcbiAgICAgICAgICB0eXBlPVwiYnV0dG9uXCJcbiAgICAgICAgICA6ZGlzYWJsZWQ9XCJwZW5kaW5nIHx8ICFldGFnIHx8IChhY3Rpb24gPT09ICdSRUpFQ1QnICYmICFyZWplY3RSZWFzb24udHJpbSgpKVwiXG4gICAgICAgICAgQGNsaWNrPVwicmV2aWV3XCJcbiAgICAgICAgPlxuICAgICAgICAgIHt7IHBlbmRpbmcgPyAn5o+Q5Lqk5Lit4oCmJyA6IGFjdGlvbiA9PT0gJ0FQUFJPVkUnID8gJ+WuoeaguOmAmui/hycgOiAn6amz5Zue5pS25qy+JyB9fVxuICAgICAgICA8L2J1dHRvbj5cbiAgICAgIDwvc2VjdGlvbj48cFxuICAgICAgICB2LWVsc2UtaWY9XCJjYW5SZXZpZXcgJiYgaXNTdWJtaXR0ZXIgJiYgcGF5bWVudC5zdGF0dXMgPT09ICdQRU5ESU5HX1JFVklFVydcIlxuICAgICAgICBjbGFzcz1cInNjb3BlLW5vdGljZVwiXG4gICAgICAgIHJvbGU9XCJub3RlXCJcbiAgICAgID5cbiAgICAgICAg5b2T5YmN55So5oi35piv5pS25qy+5o+Q5Lqk5Lq677yM5a6h5qC45Yqo5L2c5bey6ZqQ6JeP44CCXG4gICAgICA8L3A+PHNlY3Rpb25cbiAgICAgICAgdi1pZj1cImNhblJldmVyc2VQYXltZW50XCJcbiAgICAgICAgY2xhc3M9XCJjb21tYW5kLXBhbmVsXCJcbiAgICAgID5cbiAgICAgICAgPGgyPuWGsumUgDwvaDI+PGxhYmVsIGZvcj1cInJldmVyc2UtcGF5bWVudC1yZWFzb25cIj7lhrLplIDljp/lm6A8L2xhYmVsPjxpbnB1dFxuICAgICAgICAgIGlkPVwicmV2ZXJzZS1wYXltZW50LXJlYXNvblwiXG4gICAgICAgICAgdi1tb2RlbD1cInJldmVyc2VSZWFzb25cIlxuICAgICAgICA+PGJ1dHRvblxuICAgICAgICAgIGNsYXNzPVwiYnV0dG9uXCJcbiAgICAgICAgICB0eXBlPVwiYnV0dG9uXCJcbiAgICAgICAgICA6ZGlzYWJsZWQ9XCJwZW5kaW5nIHx8ICFldGFnIHx8ICFyZXZlcnNlUmVhc29uLnRyaW0oKVwiXG4gICAgICAgICAgQGNsaWNrPVwicmV2ZXJzZVwiXG4gICAgICAgID5cbiAgICAgICAgICDlhrLplIDmlLbmrL5cbiAgICAgICAgPC9idXR0b24+XG4gICAgICA8L3NlY3Rpb24+PENvbmZsaWN0RGlhbG9nXG4gICAgICAgIDpvcGVuPVwiY29uZmxpY3RcIlxuICAgICAgICA6Y3VycmVudC12ZXJzaW9uPVwicHJvYmxlbUN1cnJlbnRWZXJzaW9uKG11dGF0aW9uUHJvYmxlbSlcIlxuICAgICAgICA6Y3VycmVudC1ldGFnPVwicHJvYmxlbUN1cnJlbnRFdGFnKG11dGF0aW9uUHJvYmxlbSlcIlxuICAgICAgICA6cmVxdWVzdC1pZD1cInByb2JsZW1SZXF1ZXN0SWQobXV0YXRpb25Qcm9ibGVtKVwiXG4gICAgICAgIEByZWZyZXNoPVwiY29uZmxpY3QgPSBmYWxzZTsgcXVlcnkucmVmZXRjaCgpXCJcbiAgICAgICAgQGNsb3NlPVwiY29uZmxpY3QgPSBmYWxzZVwiXG4gICAgICAvPlxuICAgIDwvdGVtcGxhdGU+XG4gIDwvZGl2PlxuPC90ZW1wbGF0ZT5cbiJdLCJmaWxlIjoiL2hvbWUvZG9uZ2xpOTExL211bHRpY2Ffd29ya3NwYWNlcy9qb3loby0xYTM5MDE3YmYwNmYvam95aG8tMzUtZDY4Yzk4ZjdhNDA1L3dvcmt0cmVlL2FwcHMvd2ViL3NyYy9wYWdlcy9QYXltZW50RGV0YWlsUGFnZS52dWUifQ==