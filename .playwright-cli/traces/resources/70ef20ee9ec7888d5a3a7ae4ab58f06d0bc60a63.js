import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/pages/PaymentsPage.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { computed, inject, ref } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { useQuery } from "/node_modules/.vite/deps/@tanstack_vue-query.js?v=4e42ef50";
import { RouterLink, useRoute, useRouter } from "/node_modules/.vite/deps/vue-router.js?v=4e42ef50";
import { INVENTORY_API_KEY, requireInventoryApi } from "/src/core/inventory-api.ts";
import { paymentListQueryKey } from "/src/core/v2-cache.ts";
import { asDecimalString } from "/src/core/formatters.ts";
import { routeString, listState, pageStateMessage, problemRequestId } from "/src/pages/domain-page-helpers.ts";
import DataTable from "/src/ui/DataTable.vue";
import MoneyText from "/src/ui/MoneyText.vue";
import PageState from "/src/ui/PageState.vue";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "PaymentsPage",
  setup(__props, { expose: __expose }) {
    __expose();
    const api = requireInventoryApi(inject(INVENTORY_API_KEY));
    const route = useRoute();
    const router = useRouter();
    const status = computed(() => routeString(route.query["filter[status]"]));
    const paymentType = computed(() => routeString(route.query["filter[paymentType]"]));
    const orderId = computed(() => routeString(route.query["filter[orderId]"]));
    const cursor = computed(() => routeString(route.query.cursor));
    const sort = computed(() => routeString(route.query.sort));
    const pageSize = computed(() => routeString(route.query["page[size]"]) ?? "20");
    const cursorHistory = ref([]);
    const options = computed(() => ({ ...status.value ? { status: status.value } : {}, ...paymentType.value ? { paymentType: paymentType.value } : {}, ...orderId.value ? { orderId: orderId.value } : {}, ...sort.value ? { sort: sort.value } : {}, ...cursor.value ? { cursor: cursor.value } : {}, pageSize: Number(pageSize.value) }));
    const query = useQuery({ queryKey: computed(() => paymentListQueryKey(options.value)), queryFn: () => api.listPayments(options.value) });
    const state = computed(() => listState(query.isPending.value, query.data.value?.data.length, query.error.value));
    const copy = computed(() => pageStateMessage(state.value));
    const rows = computed(() => query.data.value?.data ?? []);
    const columns = [
      { key: "id", label: "\u6536\u6B3E ID" },
      { key: "orderId", label: "\u8BA2\u5355" },
      { key: "paymentType", label: "\u7C7B\u578B" },
      { key: "amount", label: "\u91D1\u989D" },
      { key: "status", label: "\u72B6\u6001" }
    ];
    function can(capability) {
      return api.capabilities === void 0 || api.capabilities.includes(capability);
    }
    function replaceQuery(values) {
      void router.replace({ path: "/payments", query: Object.fromEntries(Object.entries({ ...status.value ? { "filter[status]": status.value } : {}, ...paymentType.value ? { "filter[paymentType]": paymentType.value } : {}, ...orderId.value ? { "filter[orderId]": orderId.value } : {}, ...sort.value ? { sort: sort.value } : {}, ...pageSize.value !== "20" ? { "page[size]": pageSize.value } : {}, ...values }).filter(([, value]) => value !== void 0 && value !== "")) });
    }
    function nextPage() {
      const next = query.data.value?.page.nextCursor;
      if (next) {
        if (cursor.value) cursorHistory.value.push(cursor.value);
        replaceQuery({ cursor: next });
      }
    }
    function previousPage() {
      replaceQuery({ cursor: cursorHistory.value.pop() });
    }
    function retry() {
      void query.refetch();
    }
    function decimal(value) {
      return asDecimalString(value);
    }
    const __returned__ = { api, route, router, status, paymentType, orderId, cursor, sort, pageSize, cursorHistory, options, query, state, copy, rows, columns, can, replaceQuery, nextPage, previousPage, retry, decimal, get RouterLink() {
      return RouterLink;
    }, get problemRequestId() {
      return problemRequestId;
    }, DataTable, MoneyText, PageState };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
import { createElementVNode as _createElementVNode, createTextVNode as _createTextVNode, withCtx as _withCtx, openBlock as _openBlock, createBlock as _createBlock, createCommentVNode as _createCommentVNode, toDisplayString as _toDisplayString, createVNode as _createVNode, createElementBlock as _createElementBlock, createStaticVNode as _createStaticVNode } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
const _hoisted_1 = { class: "page domain-page payments-page" };
const _hoisted_2 = { class: "page-intro domain-page__intro" };
const _hoisted_3 = {
  class: "list-toolbar",
  "aria-label": "\u6536\u6B3E\u7B5B\u9009"
};
const _hoisted_4 = ["value"];
const _hoisted_5 = ["value"];
const _hoisted_6 = ["value"];
const _hoisted_7 = ["value"];
const _hoisted_8 = ["value"];
const _hoisted_9 = { key: 1 };
const _hoisted_10 = {
  key: 2,
  class: "cursor-pager",
  "aria-label": "\u6536\u6B3E\u5206\u9875"
};
const _hoisted_11 = ["disabled"];
const _hoisted_12 = ["disabled"];
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return _openBlock(), _createElementBlock("div", _hoisted_1, [
    _createElementVNode("section", _hoisted_2, [
      _cache[6] || (_cache[6] = _createElementVNode(
        "div",
        null,
        [
          _createElementVNode("p", { class: "eyebrow" }, " \u5E94\u6536\u4E0E\u6536\u6B3E "),
          _createElementVNode("h1", null, "\u6536\u6B3E"),
          _createElementVNode("p", null, "\u6536\u6B3E\u8BE6\u60C5\u4FDD\u7559\u652F\u4ED8\u7C7B\u578B\u3001\u91D1\u989D\u5B57\u7B26\u4E32\u3001\u51ED\u8BC1\u5F15\u7528\u548C\u5BA1\u6838\u5386\u53F2\uFF1B\u5BA1\u6838\u52A8\u4F5C\u9075\u5FAA\u63D0\u4EA4\u4EBA\u4E0E\u5BA1\u6838\u4EBA\u7684\u804C\u8D23\u5206\u79BB\u3002")
        ],
        -1
        /* CACHED */
      )),
      $setup.can("payment.create") ? (_openBlock(), _createBlock($setup["RouterLink"], {
        key: 0,
        class: "button",
        to: "/payments/new"
      }, {
        default: _withCtx(() => [..._cache[5] || (_cache[5] = [
          _createTextVNode(
            " \u65B0\u5EFA\u6536\u6B3E ",
            -1
            /* CACHED */
          )
        ])]),
        _: 1
        /* STABLE */
      })) : _createCommentVNode("v-if", true)
    ]),
    _createElementVNode("section", _hoisted_3, [
      _cache[11] || (_cache[11] = _createElementVNode(
        "label",
        { for: "payment-status" },
        "\u72B6\u6001",
        -1
        /* CACHED */
      )),
      _createElementVNode("select", {
        id: "payment-status",
        value: $setup.status ?? "",
        onChange: _cache[0] || (_cache[0] = ($event) => $setup.replaceQuery({ "filter[status]": $event.target.value, cursor: void 0 }))
      }, [..._cache[7] || (_cache[7] = [
        _createStaticVNode('<option value=""> \u5168\u90E8\u72B6\u6001 </option><option value="PENDING"> \u5F85\u5904\u7406 </option><option value="PENDING_REVIEW"> \u5F85\u5BA1\u6838 </option><option value="APPROVED"> \u5DF2\u901A\u8FC7 </option><option value="REJECTED"> \u5DF2\u9A73\u56DE </option><option value="REVERSED"> \u5DF2\u51B2\u9500 </option>', 6)
      ])], 40, _hoisted_4),
      _cache[12] || (_cache[12] = _createElementVNode(
        "label",
        { for: "payment-type" },
        "\u7C7B\u578B",
        -1
        /* CACHED */
      )),
      _createElementVNode("select", {
        id: "payment-type",
        value: $setup.paymentType ?? "",
        onChange: _cache[1] || (_cache[1] = ($event) => $setup.replaceQuery({ "filter[paymentType]": $event.target.value, cursor: void 0 }))
      }, [..._cache[8] || (_cache[8] = [
        _createElementVNode(
          "option",
          { value: "" },
          " \u5168\u90E8\u7C7B\u578B ",
          -1
          /* CACHED */
        ),
        _createElementVNode(
          "option",
          { value: "DEPOSIT" },
          " \u5B9A\u91D1 ",
          -1
          /* CACHED */
        ),
        _createElementVNode(
          "option",
          { value: "BALANCE" },
          " \u5C3E\u6B3E ",
          -1
          /* CACHED */
        ),
        _createElementVNode(
          "option",
          { value: "REFUND" },
          " \u9000\u6B3E ",
          -1
          /* CACHED */
        )
      ])], 40, _hoisted_5),
      _cache[13] || (_cache[13] = _createElementVNode(
        "label",
        { for: "payment-order" },
        "\u8BA2\u5355 UUID",
        -1
        /* CACHED */
      )),
      _createElementVNode("input", {
        id: "payment-order",
        class: "filter-input",
        value: $setup.orderId ?? "",
        onChange: _cache[2] || (_cache[2] = ($event) => $setup.replaceQuery({ "filter[orderId]": $event.target.value, cursor: void 0 }))
      }, null, 40, _hoisted_6),
      _cache[14] || (_cache[14] = _createElementVNode(
        "label",
        { for: "payment-sort" },
        "\u6392\u5E8F",
        -1
        /* CACHED */
      )),
      _createElementVNode("select", {
        id: "payment-sort",
        value: $setup.sort ?? "",
        onChange: _cache[3] || (_cache[3] = ($event) => $setup.replaceQuery({ sort: $event.target.value, cursor: void 0 }))
      }, [..._cache[9] || (_cache[9] = [
        _createElementVNode(
          "option",
          { value: "" },
          " \u9ED8\u8BA4 ",
          -1
          /* CACHED */
        ),
        _createElementVNode(
          "option",
          { value: "-updatedAt,-id" },
          " \u6700\u65B0\u66F4\u65B0 ",
          -1
          /* CACHED */
        ),
        _createElementVNode(
          "option",
          { value: "updatedAt,id" },
          " \u6700\u65E9\u66F4\u65B0 ",
          -1
          /* CACHED */
        )
      ])], 40, _hoisted_7),
      _cache[15] || (_cache[15] = _createElementVNode(
        "label",
        { for: "payment-page-size" },
        "\u6BCF\u9875",
        -1
        /* CACHED */
      )),
      _createElementVNode("select", {
        id: "payment-page-size",
        value: $setup.pageSize,
        onChange: _cache[4] || (_cache[4] = ($event) => $setup.replaceQuery({ "page[size]": $event.target.value, cursor: void 0 }))
      }, [..._cache[10] || (_cache[10] = [
        _createElementVNode(
          "option",
          { value: "20" },
          " 20 ",
          -1
          /* CACHED */
        ),
        _createElementVNode(
          "option",
          { value: "50" },
          " 50 ",
          -1
          /* CACHED */
        ),
        _createElementVNode(
          "option",
          { value: "100" },
          " 100 ",
          -1
          /* CACHED */
        )
      ])], 40, _hoisted_8)
    ]),
    $setup.state !== "ready" && $setup.state !== "empty" ? (_openBlock(), _createBlock($setup["PageState"], {
      key: 0,
      state: $setup.state,
      heading: $setup.copy.heading,
      message: $setup.copy.message,
      "request-id": $setup.problemRequestId($setup.query.error.value),
      "action-label": "\u91CD\u65B0\u52A0\u8F7D",
      onAction: $setup.retry
    }, null, 8, ["state", "heading", "message", "request-id"])) : (_openBlock(), _createBlock($setup["DataTable"], {
      key: 1,
      rows: $setup.rows,
      columns: $setup.columns,
      "row-key": "id",
      "aria-label": "\u6536\u6B3E\u5217\u8868",
      state: $setup.state === "empty" ? "empty" : "ready",
      onRetry: $setup.retry
    }, {
      "cell-id": _withCtx(({ row }) => [
        _createVNode($setup["RouterLink"], {
          to: `/payments/${row.id}`
        }, {
          default: _withCtx(() => [
            _createTextVNode(
              _toDisplayString(row.id),
              1
              /* TEXT */
            )
          ]),
          _: 2
          /* DYNAMIC */
        }, 1032, ["to"])
      ]),
      "cell-orderId": _withCtx(({ row }) => [
        $setup.can("order.read") ? (_openBlock(), _createBlock($setup["RouterLink"], {
          key: 0,
          to: `/orders/${row.orderId}`
        }, {
          default: _withCtx(() => [
            _createTextVNode(
              _toDisplayString(row.orderId),
              1
              /* TEXT */
            )
          ]),
          _: 2
          /* DYNAMIC */
        }, 1032, ["to"])) : (_openBlock(), _createElementBlock(
          "span",
          _hoisted_9,
          _toDisplayString(row.orderId),
          1
          /* TEXT */
        ))
      ]),
      "cell-amount": _withCtx(({ row }) => [
        typeof row.amount === "string" ? (_openBlock(), _createBlock($setup["MoneyText"], {
          key: 0,
          value: $setup.decimal(row.amount),
          currency: String(row.currency)
        }, null, 8, ["value", "currency"])) : _createCommentVNode("v-if", true)
      ]),
      actions: _withCtx(({ row }) => [
        _createVNode($setup["RouterLink"], {
          class: "button button--quiet button--compact",
          to: `/payments/${row.id}`
        }, {
          default: _withCtx(() => [..._cache[16] || (_cache[16] = [
            _createTextVNode(
              " \u67E5\u770B\u8BE6\u60C5 ",
              -1
              /* CACHED */
            )
          ])]),
          _: 1
          /* STABLE */
        }, 8, ["to"])
      ]),
      _: 1
      /* STABLE */
    }, 8, ["rows", "state"])),
    $setup.state === "ready" ? (_openBlock(), _createElementBlock("nav", _hoisted_10, [
      _createElementVNode("button", {
        class: "button button--quiet",
        type: "button",
        disabled: $setup.cursorHistory.length === 0,
        onClick: $setup.previousPage
      }, " \u4E0A\u4E00\u9875 ", 8, _hoisted_11),
      _createElementVNode("button", {
        class: "button button--quiet",
        type: "button",
        disabled: !$setup.query.data.value?.page.nextCursor,
        onClick: $setup.nextPage
      }, " \u4E0B\u4E00\u9875 ", 8, _hoisted_12)
    ])) : _createCommentVNode("v-if", true)
  ]);
}
_sfc_main.__hmrId = "d570c6ea";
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-d68c98f7a405/worktree/apps/web/src/pages/PaymentsPage.vue"]]);

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJtYXBwaW5ncyI6IjtBQUNBLFNBQVMsVUFBVSxRQUFRLFdBQVc7QUFDdEMsU0FBUyxnQkFBZ0I7QUFDekIsU0FBUyxZQUFZLFVBQVUsaUJBQWlCO0FBRWhELFNBQVMsbUJBQW1CLDJCQUErQztBQUMzRSxTQUFTLDJCQUEyQjtBQUNwQyxTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLGFBQWEsV0FBVyxrQkFBa0Isd0JBQXdCO0FBQzNFLE9BQU8sZUFBZTtBQUN0QixPQUFPLGVBQWU7QUFDdEIsT0FBTyxlQUFlOzs7OztBQUV0QixVQUFNLE1BQU0sb0JBQW9CLE9BQU8saUJBQWlCLENBQUM7QUFDekQsVUFBTSxRQUFRLFNBQVM7QUFDdkIsVUFBTSxTQUFTLFVBQVU7QUFDekIsVUFBTSxTQUFTLFNBQVMsTUFBTSxZQUFZLE1BQU0sTUFBTSxnQkFBZ0IsQ0FBQyxDQUFDO0FBQ3hFLFVBQU0sY0FBYyxTQUFTLE1BQU0sWUFBWSxNQUFNLE1BQU0scUJBQXFCLENBQUMsQ0FBQztBQUNsRixVQUFNLFVBQVUsU0FBUyxNQUFNLFlBQVksTUFBTSxNQUFNLGlCQUFpQixDQUFDLENBQUM7QUFDMUUsVUFBTSxTQUFTLFNBQVMsTUFBTSxZQUFZLE1BQU0sTUFBTSxNQUFNLENBQUM7QUFDN0QsVUFBTSxPQUFPLFNBQVMsTUFBTSxZQUFZLE1BQU0sTUFBTSxJQUFJLENBQUM7QUFDekQsVUFBTSxXQUFXLFNBQVMsTUFBTSxZQUFZLE1BQU0sTUFBTSxZQUFZLENBQUMsS0FBSyxJQUFJO0FBQzlFLFVBQU0sZ0JBQWdCLElBQWMsQ0FBQyxDQUFDO0FBQ3RDLFVBQU0sVUFBVSxTQUF3QixPQUFPLEVBQUUsR0FBSSxPQUFPLFFBQVEsRUFBRSxRQUFRLE9BQU8sTUFBTSxJQUFJLENBQUMsR0FBSSxHQUFJLFlBQVksUUFBUSxFQUFFLGFBQWEsWUFBWSxNQUFNLElBQUksQ0FBQyxHQUFJLEdBQUksUUFBUSxRQUFRLEVBQUUsU0FBUyxRQUFRLE1BQU0sSUFBSSxDQUFDLEdBQUksR0FBSSxLQUFLLFFBQVEsRUFBRSxNQUFNLEtBQUssTUFBTSxJQUFJLENBQUMsR0FBSSxHQUFJLE9BQU8sUUFBUSxFQUFFLFFBQVEsT0FBTyxNQUFNLElBQUksQ0FBQyxHQUFJLFVBQVUsT0FBTyxTQUFTLEtBQUssRUFBRSxFQUFFO0FBQy9WLFVBQU0sUUFBUSxTQUFTLEVBQUUsVUFBVSxTQUFTLE1BQU0sb0JBQW9CLFFBQVEsS0FBSyxDQUFDLEdBQUcsU0FBUyxNQUFNLElBQUksYUFBYSxRQUFRLEtBQUssRUFBRSxDQUFDO0FBQ3ZJLFVBQU0sUUFBUSxTQUFTLE1BQU0sVUFBVSxNQUFNLFVBQVUsT0FBTyxNQUFNLEtBQUssT0FBTyxLQUFLLFFBQVEsTUFBTSxNQUFNLEtBQUssQ0FBQztBQUMvRyxVQUFNLE9BQU8sU0FBUyxNQUFNLGlCQUFpQixNQUFNLEtBQUssQ0FBQztBQUN6RCxVQUFNLE9BQU8sU0FBUyxNQUFPLE1BQU0sS0FBSyxPQUFPLFFBQVEsQ0FBQyxDQUF3QztBQUNoRyxVQUFNLFVBQVU7QUFBQSxNQUNkLEVBQUUsS0FBSyxNQUFNLE9BQU8sa0JBQVE7QUFBQSxNQUFHLEVBQUUsS0FBSyxXQUFXLE9BQU8sZUFBSztBQUFBLE1BQUcsRUFBRSxLQUFLLGVBQWUsT0FBTyxlQUFLO0FBQUEsTUFBRyxFQUFFLEtBQUssVUFBVSxPQUFPLGVBQUs7QUFBQSxNQUFHLEVBQUUsS0FBSyxVQUFVLE9BQU8sZUFBSztBQUFBLElBQ3BLO0FBQ0EsYUFBUyxJQUFJLFlBQTZCO0FBQUUsYUFBTyxJQUFJLGlCQUFpQixVQUFhLElBQUksYUFBYSxTQUFTLFVBQVU7QUFBQSxJQUFHO0FBQzVILGFBQVMsYUFBYSxRQUFrRDtBQUFFLFdBQUssT0FBTyxRQUFRLEVBQUUsTUFBTSxhQUFhLE9BQU8sT0FBTyxZQUFZLE9BQU8sUUFBUSxFQUFFLEdBQUksT0FBTyxRQUFRLEVBQUUsa0JBQWtCLE9BQU8sTUFBTSxJQUFJLENBQUMsR0FBSSxHQUFJLFlBQVksUUFBUSxFQUFFLHVCQUF1QixZQUFZLE1BQU0sSUFBSSxDQUFDLEdBQUksR0FBSSxRQUFRLFFBQVEsRUFBRSxtQkFBbUIsUUFBUSxNQUFNLElBQUksQ0FBQyxHQUFJLEdBQUksS0FBSyxRQUFRLEVBQUUsTUFBTSxLQUFLLE1BQU0sSUFBSSxDQUFDLEdBQUksR0FBSSxTQUFTLFVBQVUsT0FBTyxFQUFFLGNBQWMsU0FBUyxNQUFNLElBQUksQ0FBQyxHQUFJLEdBQUcsT0FBTyxDQUFDLEVBQUUsT0FBTyxDQUFDLENBQUMsRUFBRSxLQUFLLE1BQU0sVUFBVSxVQUFhLFVBQVUsRUFBRSxDQUFDLEVBQUUsQ0FBQztBQUFBLElBQUc7QUFDdmlCLGFBQVMsV0FBaUI7QUFBRSxZQUFNLE9BQU8sTUFBTSxLQUFLLE9BQU8sS0FBSztBQUFZLFVBQUksTUFBTTtBQUFFLFlBQUksT0FBTyxNQUFPLGVBQWMsTUFBTSxLQUFLLE9BQU8sS0FBSztBQUFHLHFCQUFhLEVBQUUsUUFBUSxLQUFLLENBQUM7QUFBQSxNQUFHO0FBQUEsSUFBRTtBQUNwTCxhQUFTLGVBQXFCO0FBQUUsbUJBQWEsRUFBRSxRQUFRLGNBQWMsTUFBTSxJQUFJLEVBQUUsQ0FBQztBQUFBLElBQUc7QUFDckYsYUFBUyxRQUFjO0FBQUUsV0FBSyxNQUFNLFFBQVE7QUFBQSxJQUFHO0FBQy9DLGFBQVMsUUFBUSxPQUFtRDtBQUFFLGFBQU8sZ0JBQWdCLEtBQUs7QUFBQSxJQUFHOzs7Ozs7Ozs7OztxQkFJOUYsT0FBTSxpQ0FBZ0M7cUJBQ2hDLE9BQU0sZ0NBQStCOztFQWE1QyxPQUFNO0FBQUEsRUFDTixjQUFXOzs7Ozs7Ozs7O0VBNEdYLE9BQU07QUFBQSxFQUNOLGNBQVc7Ozs7O3VCQTVIZixvQkE4SU0sT0E5SU4sWUE4SU07QUFBQSxJQTdJSixvQkFZVSxXQVpWLFlBWVU7QUFBQSxnQ0FYUjtBQUFBLFFBSU07QUFBQTtBQUFBO0FBQUEsVUFISixvQkFFSSxPQUZELE9BQU0sVUFBUyxHQUFDLGtDQUVuQjtBQUFBLFVBQUksb0JBQVcsWUFBUCxjQUFFO0FBQUEsVUFBSyxvQkFBcUQsV0FBbEQsc1JBQThDO0FBQUE7Ozs7TUFFMUQsV0FBRyxtQ0FETCxhQU1PO0FBQUE7UUFKWCxPQUFNO0FBQUEsUUFDTixJQUFHO0FBQUE7MEJBQ0osTUFFRDtBQUFBO1lBRkM7QUFBQSxZQUVEO0FBQUE7QUFBQTtBQUFBOzs7OztJQUNRLG9CQWtFQSxXQWxFQSxZQWtFQTtBQUFBLGtDQTlEUjtBQUFBLFFBQXNDO0FBQUEsVUFBL0IsS0FBSSxpQkFBZ0I7QUFBQSxRQUFDO0FBQUEsUUFBRTtBQUFBO0FBQUE7QUFBQSxNQUFRLG9CQWtCN0I7QUFBQSxRQWpCUCxJQUFHO0FBQUEsUUFDRixPQUFPLGlCQUFNO0FBQUEsUUFDYixVQUFNLHNDQUFFLG9CQUFZLG9CQUFzQixPQUFPLE9BQTZCLE9BQUssUUFBVSxPQUFTO0FBQUE7OztrQ0FlaEc7QUFBQSxRQUFvQztBQUFBLFVBQTdCLEtBQUksZUFBYztBQUFBLFFBQUM7QUFBQSxRQUFFO0FBQUE7QUFBQTtBQUFBLE1BQVEsb0JBY3BDO0FBQUEsUUFiUCxJQUFHO0FBQUEsUUFDRixPQUFPLHNCQUFXO0FBQUEsUUFDbEIsVUFBTSxzQ0FBRSxvQkFBWSx5QkFBMkIsT0FBTyxPQUE2QixPQUFLLFFBQVUsT0FBUztBQUFBO1FBRTVHO0FBQUEsVUFFUztBQUFBLFlBRkQsT0FBTSxHQUFFO0FBQUEsVUFBQztBQUFBLFVBRWpCO0FBQUE7QUFBQTtBQUFBLFFBQVM7QUFBQSxVQUVBO0FBQUEsWUFGUSxPQUFNLFVBQVM7QUFBQSxVQUFDO0FBQUEsVUFFakM7QUFBQTtBQUFBO0FBQUEsUUFBUztBQUFBLFVBRUE7QUFBQSxZQUZRLE9BQU0sVUFBUztBQUFBLFVBQUM7QUFBQSxVQUVqQztBQUFBO0FBQUE7QUFBQSxRQUFTO0FBQUEsVUFFQTtBQUFBLFlBRlEsT0FBTSxTQUFRO0FBQUEsVUFBQztBQUFBLFVBRWhDO0FBQUE7QUFBQTtBQUFBO2tDQUNPO0FBQUEsUUFBMEM7QUFBQSxVQUFuQyxLQUFJLGdCQUFlO0FBQUEsUUFBQztBQUFBLFFBQU87QUFBQTtBQUFBO0FBQUEsTUFBUSxvQkFLbEQ7QUFBQSxRQUpDLElBQUc7QUFBQSxRQUNILE9BQU07QUFBQSxRQUNMLE9BQU8sa0JBQU87QUFBQSxRQUNkLFVBQU0sc0NBQUUsb0JBQVkscUJBQXVCLE9BQU8sT0FBNEIsT0FBSyxRQUFVLE9BQVM7QUFBQTtrQ0FDeEc7QUFBQSxRQUFvQztBQUFBLFVBQTdCLEtBQUksZUFBYztBQUFBLFFBQUM7QUFBQSxRQUFFO0FBQUE7QUFBQTtBQUFBLE1BQVEsb0JBWTVCO0FBQUEsUUFYUCxJQUFHO0FBQUEsUUFDRixPQUFPLGVBQUk7QUFBQSxRQUNYLFVBQU0sc0NBQUUsb0JBQVksUUFBVSxPQUFPLE9BQTZCLE9BQUssUUFBVSxPQUFTO0FBQUE7UUFFM0Y7QUFBQSxVQUVTO0FBQUEsWUFGRCxPQUFNLEdBQUU7QUFBQSxVQUFDO0FBQUEsVUFFakI7QUFBQTtBQUFBO0FBQUEsUUFBUztBQUFBLFVBRUE7QUFBQSxZQUZRLE9BQU0saUJBQWdCO0FBQUEsVUFBQztBQUFBLFVBRXhDO0FBQUE7QUFBQTtBQUFBLFFBQVM7QUFBQSxVQUVBO0FBQUEsWUFGUSxPQUFNLGVBQWM7QUFBQSxVQUFDO0FBQUEsVUFFdEM7QUFBQTtBQUFBO0FBQUE7a0NBQ087QUFBQSxRQUF5QztBQUFBLFVBQWxDLEtBQUksb0JBQW1CO0FBQUEsUUFBQztBQUFBLFFBQUU7QUFBQTtBQUFBO0FBQUEsTUFBUSxvQkFZekM7QUFBQSxRQVhQLElBQUc7QUFBQSxRQUNGLE9BQU87QUFBQSxRQUNQLFVBQU0sc0NBQUUsb0JBQVksZ0JBQWtCLE9BQU8sT0FBNkIsT0FBSyxRQUFVLE9BQVM7QUFBQTtRQUVuRztBQUFBLFVBRVM7QUFBQSxZQUZELE9BQU0sS0FBSTtBQUFBLFVBQUM7QUFBQSxVQUVuQjtBQUFBO0FBQUE7QUFBQSxRQUFTO0FBQUEsVUFFQTtBQUFBLFlBRlEsT0FBTSxLQUFJO0FBQUEsVUFBQztBQUFBLFVBRTVCO0FBQUE7QUFBQTtBQUFBLFFBQVM7QUFBQSxVQUVBO0FBQUEsWUFGUSxPQUFNLE1BQUs7QUFBQSxVQUFDO0FBQUEsVUFFN0I7QUFBQTtBQUFBO0FBQUE7O0lBR0ksaUJBQUssV0FBZ0IsaUJBQUsseUJBRHhCLGFBUVI7QUFBQTtNQU5DLE9BQU87QUFBQSxNQUNQLFNBQVMsWUFBSztBQUFBLE1BQ2QsU0FBUyxZQUFLO0FBQUEsTUFDZCxjQUFZLHdCQUFpQixhQUFNLE1BQU0sS0FBSztBQUFBLE1BQy9DLGdCQUFhO0FBQUEsTUFDWixVQUFRO0FBQUEsaUZBQ1QsYUFrQ1U7QUFBQTtNQWhDVCxNQUFNO0FBQUEsTUFDTixTQUFTO0FBQUEsTUFDVixXQUFRO0FBQUEsTUFDUixjQUFXO0FBQUEsTUFDVixPQUFPLGlCQUFLO0FBQUEsTUFDWixTQUFPO0FBQUE7TUFFRyxXQUFPLFNBQ2hCLENBRWEsRUFITyxJQUFHO0FBQUEsUUFDdkIsYUFFYTtBQUFBLFVBRkEsSUFBRSxhQUFlLElBQUksRUFBRTtBQUFBOzRCQUNsQyxNQUFZO0FBQUE7K0JBQVQsSUFBSSxFQUFFO0FBQUE7QUFBQTtBQUFBO0FBQUE7Ozs7O01BRVMsZ0JBQVksU0FDaEMsQ0FLYSxFQU51QixJQUFHO0FBQUEsUUFFL0IsV0FBRywrQkFEWCxhQUthO0FBQUE7VUFIVixJQUFFLFdBQWEsSUFBSSxPQUFPO0FBQUE7NEJBRTNCLE1BQWlCO0FBQUE7K0JBQWQsSUFBSSxPQUFPO0FBQUE7QUFBQTtBQUFBO0FBQUE7OzsyQ0FDSDtBQUFBLFVBQXFDO0FBQUE7QUFBQSwyQkFBckIsSUFBSSxPQUFPO0FBQUE7QUFBQTtBQUFBO0FBQUE7TUFDcEIsZUFBVyxTQUMvQixDQUlFLEVBTGlDLElBQUc7QUFBQSxlQUV2QixJQUFJLFdBQU0sMEJBRHpCLGFBSUU7QUFBQTtVQUZDLE9BQU8sZUFBUSxJQUFJLE1BQU07QUFBQSxVQUN6QixVQUFVLE9BQU8sSUFBSSxRQUFRO0FBQUE7O01BRVosU0FBTyxTQUMzQixDQUthLEVBTmtCLElBQUc7QUFBQSxRQUNsQyxhQUthO0FBQUEsVUFKWCxPQUFNO0FBQUEsVUFDTCxJQUFFLGFBQWUsSUFBSSxFQUFFO0FBQUE7NEJBQ3pCLE1BRUQ7QUFBQTtjQUZDO0FBQUEsY0FFRDtBQUFBO0FBQUE7QUFBQTs7Ozs7Ozs7SUFHSSxpQkFBSyx5QkFERCxvQkFvQk4sT0FwQk0sYUFvQk47QUFBQSxNQWZKLG9CQU9TO0FBQUEsUUFOUCxPQUFNO0FBQUEsUUFDTixNQUFLO0FBQUEsUUFDSixVQUFVLHFCQUFjLFdBQU07QUFBQSxRQUM5QixTQUFPO0FBQUEsU0FDVCx3QkFFRDtBQUFBLE1BQVMsb0JBT0E7QUFBQSxRQU5QLE9BQU07QUFBQSxRQUNOLE1BQUs7QUFBQSxRQUNKLFVBQVEsQ0FBRyxhQUFNLEtBQUssT0FBTyxLQUFLO0FBQUEsUUFDbEMsU0FBTztBQUFBLFNBQ1Qsd0JBRUQ7QUFBQSIsIm5hbWVzIjpbXSwiaWdub3JlTGlzdCI6W10sInNvdXJjZXMiOlsiUGF5bWVudHNQYWdlLnZ1ZSJdLCJzb3VyY2VzQ29udGVudCI6WyI8c2NyaXB0IHNldHVwIGxhbmc9XCJ0c1wiPlxuaW1wb3J0IHsgY29tcHV0ZWQsIGluamVjdCwgcmVmIH0gZnJvbSAndnVlJztcbmltcG9ydCB7IHVzZVF1ZXJ5IH0gZnJvbSAnQHRhbnN0YWNrL3Z1ZS1xdWVyeSc7XG5pbXBvcnQgeyBSb3V0ZXJMaW5rLCB1c2VSb3V0ZSwgdXNlUm91dGVyIH0gZnJvbSAndnVlLXJvdXRlcic7XG5cbmltcG9ydCB7IElOVkVOVE9SWV9BUElfS0VZLCByZXF1aXJlSW52ZW50b3J5QXBpLCB0eXBlIFYyTGlzdE9wdGlvbnMgfSBmcm9tICcuLi9jb3JlL2ludmVudG9yeS1hcGknO1xuaW1wb3J0IHsgcGF5bWVudExpc3RRdWVyeUtleSB9IGZyb20gJy4uL2NvcmUvdjItY2FjaGUnO1xuaW1wb3J0IHsgYXNEZWNpbWFsU3RyaW5nIH0gZnJvbSAnLi4vY29yZS9mb3JtYXR0ZXJzJztcbmltcG9ydCB7IHJvdXRlU3RyaW5nLCBsaXN0U3RhdGUsIHBhZ2VTdGF0ZU1lc3NhZ2UsIHByb2JsZW1SZXF1ZXN0SWQgfSBmcm9tICcuL2RvbWFpbi1wYWdlLWhlbHBlcnMnO1xuaW1wb3J0IERhdGFUYWJsZSBmcm9tICcuLi91aS9EYXRhVGFibGUudnVlJztcbmltcG9ydCBNb25leVRleHQgZnJvbSAnLi4vdWkvTW9uZXlUZXh0LnZ1ZSc7XG5pbXBvcnQgUGFnZVN0YXRlIGZyb20gJy4uL3VpL1BhZ2VTdGF0ZS52dWUnO1xuXG5jb25zdCBhcGkgPSByZXF1aXJlSW52ZW50b3J5QXBpKGluamVjdChJTlZFTlRPUllfQVBJX0tFWSkpO1xuY29uc3Qgcm91dGUgPSB1c2VSb3V0ZSgpO1xuY29uc3Qgcm91dGVyID0gdXNlUm91dGVyKCk7XG5jb25zdCBzdGF0dXMgPSBjb21wdXRlZCgoKSA9PiByb3V0ZVN0cmluZyhyb3V0ZS5xdWVyeVsnZmlsdGVyW3N0YXR1c10nXSkpO1xuY29uc3QgcGF5bWVudFR5cGUgPSBjb21wdXRlZCgoKSA9PiByb3V0ZVN0cmluZyhyb3V0ZS5xdWVyeVsnZmlsdGVyW3BheW1lbnRUeXBlXSddKSk7XG5jb25zdCBvcmRlcklkID0gY29tcHV0ZWQoKCkgPT4gcm91dGVTdHJpbmcocm91dGUucXVlcnlbJ2ZpbHRlcltvcmRlcklkXSddKSk7XG5jb25zdCBjdXJzb3IgPSBjb21wdXRlZCgoKSA9PiByb3V0ZVN0cmluZyhyb3V0ZS5xdWVyeS5jdXJzb3IpKTtcbmNvbnN0IHNvcnQgPSBjb21wdXRlZCgoKSA9PiByb3V0ZVN0cmluZyhyb3V0ZS5xdWVyeS5zb3J0KSk7XG5jb25zdCBwYWdlU2l6ZSA9IGNvbXB1dGVkKCgpID0+IHJvdXRlU3RyaW5nKHJvdXRlLnF1ZXJ5WydwYWdlW3NpemVdJ10pID8/ICcyMCcpO1xuY29uc3QgY3Vyc29ySGlzdG9yeSA9IHJlZjxzdHJpbmdbXT4oW10pO1xuY29uc3Qgb3B0aW9ucyA9IGNvbXB1dGVkPFYyTGlzdE9wdGlvbnM+KCgpID0+ICh7IC4uLihzdGF0dXMudmFsdWUgPyB7IHN0YXR1czogc3RhdHVzLnZhbHVlIH0gOiB7fSksIC4uLihwYXltZW50VHlwZS52YWx1ZSA/IHsgcGF5bWVudFR5cGU6IHBheW1lbnRUeXBlLnZhbHVlIH0gOiB7fSksIC4uLihvcmRlcklkLnZhbHVlID8geyBvcmRlcklkOiBvcmRlcklkLnZhbHVlIH0gOiB7fSksIC4uLihzb3J0LnZhbHVlID8geyBzb3J0OiBzb3J0LnZhbHVlIH0gOiB7fSksIC4uLihjdXJzb3IudmFsdWUgPyB7IGN1cnNvcjogY3Vyc29yLnZhbHVlIH0gOiB7fSksIHBhZ2VTaXplOiBOdW1iZXIocGFnZVNpemUudmFsdWUpIH0pKTtcbmNvbnN0IHF1ZXJ5ID0gdXNlUXVlcnkoeyBxdWVyeUtleTogY29tcHV0ZWQoKCkgPT4gcGF5bWVudExpc3RRdWVyeUtleShvcHRpb25zLnZhbHVlKSksIHF1ZXJ5Rm46ICgpID0+IGFwaS5saXN0UGF5bWVudHMob3B0aW9ucy52YWx1ZSkgfSk7XG5jb25zdCBzdGF0ZSA9IGNvbXB1dGVkKCgpID0+IGxpc3RTdGF0ZShxdWVyeS5pc1BlbmRpbmcudmFsdWUsIHF1ZXJ5LmRhdGEudmFsdWU/LmRhdGEubGVuZ3RoLCBxdWVyeS5lcnJvci52YWx1ZSkpO1xuY29uc3QgY29weSA9IGNvbXB1dGVkKCgpID0+IHBhZ2VTdGF0ZU1lc3NhZ2Uoc3RhdGUudmFsdWUpKTtcbmNvbnN0IHJvd3MgPSBjb21wdXRlZCgoKSA9PiAocXVlcnkuZGF0YS52YWx1ZT8uZGF0YSA/PyBbXSkgYXMgcmVhZG9ubHkgUmVjb3JkPHN0cmluZywgdW5rbm93bj5bXSk7XG5jb25zdCBjb2x1bW5zID0gW1xuICB7IGtleTogJ2lkJywgbGFiZWw6ICfmlLbmrL4gSUQnIH0sIHsga2V5OiAnb3JkZXJJZCcsIGxhYmVsOiAn6K6i5Y2VJyB9LCB7IGtleTogJ3BheW1lbnRUeXBlJywgbGFiZWw6ICfnsbvlnosnIH0sIHsga2V5OiAnYW1vdW50JywgbGFiZWw6ICfph5Hpop0nIH0sIHsga2V5OiAnc3RhdHVzJywgbGFiZWw6ICfnirbmgIEnIH0sXG5dIGFzIGNvbnN0O1xuZnVuY3Rpb24gY2FuKGNhcGFiaWxpdHk6IHN0cmluZyk6IGJvb2xlYW4geyByZXR1cm4gYXBpLmNhcGFiaWxpdGllcyA9PT0gdW5kZWZpbmVkIHx8IGFwaS5jYXBhYmlsaXRpZXMuaW5jbHVkZXMoY2FwYWJpbGl0eSk7IH1cbmZ1bmN0aW9uIHJlcGxhY2VRdWVyeSh2YWx1ZXM6IFJlY29yZDxzdHJpbmcsIHN0cmluZyB8IHVuZGVmaW5lZD4pOiB2b2lkIHsgdm9pZCByb3V0ZXIucmVwbGFjZSh7IHBhdGg6ICcvcGF5bWVudHMnLCBxdWVyeTogT2JqZWN0LmZyb21FbnRyaWVzKE9iamVjdC5lbnRyaWVzKHsgLi4uKHN0YXR1cy52YWx1ZSA/IHsgJ2ZpbHRlcltzdGF0dXNdJzogc3RhdHVzLnZhbHVlIH0gOiB7fSksIC4uLihwYXltZW50VHlwZS52YWx1ZSA/IHsgJ2ZpbHRlcltwYXltZW50VHlwZV0nOiBwYXltZW50VHlwZS52YWx1ZSB9IDoge30pLCAuLi4ob3JkZXJJZC52YWx1ZSA/IHsgJ2ZpbHRlcltvcmRlcklkXSc6IG9yZGVySWQudmFsdWUgfSA6IHt9KSwgLi4uKHNvcnQudmFsdWUgPyB7IHNvcnQ6IHNvcnQudmFsdWUgfSA6IHt9KSwgLi4uKHBhZ2VTaXplLnZhbHVlICE9PSAnMjAnID8geyAncGFnZVtzaXplXSc6IHBhZ2VTaXplLnZhbHVlIH0gOiB7fSksIC4uLnZhbHVlcyB9KS5maWx0ZXIoKFssIHZhbHVlXSkgPT4gdmFsdWUgIT09IHVuZGVmaW5lZCAmJiB2YWx1ZSAhPT0gJycpKSB9KTsgfVxuZnVuY3Rpb24gbmV4dFBhZ2UoKTogdm9pZCB7IGNvbnN0IG5leHQgPSBxdWVyeS5kYXRhLnZhbHVlPy5wYWdlLm5leHRDdXJzb3I7IGlmIChuZXh0KSB7IGlmIChjdXJzb3IudmFsdWUpIGN1cnNvckhpc3RvcnkudmFsdWUucHVzaChjdXJzb3IudmFsdWUpOyByZXBsYWNlUXVlcnkoeyBjdXJzb3I6IG5leHQgfSk7IH0gfVxuZnVuY3Rpb24gcHJldmlvdXNQYWdlKCk6IHZvaWQgeyByZXBsYWNlUXVlcnkoeyBjdXJzb3I6IGN1cnNvckhpc3RvcnkudmFsdWUucG9wKCkgfSk7IH1cbmZ1bmN0aW9uIHJldHJ5KCk6IHZvaWQgeyB2b2lkIHF1ZXJ5LnJlZmV0Y2goKTsgfVxuZnVuY3Rpb24gZGVjaW1hbCh2YWx1ZTogc3RyaW5nKTogUmV0dXJuVHlwZTx0eXBlb2YgYXNEZWNpbWFsU3RyaW5nPiB7IHJldHVybiBhc0RlY2ltYWxTdHJpbmcodmFsdWUpOyB9XG48L3NjcmlwdD5cblxuPHRlbXBsYXRlPlxuICA8ZGl2IGNsYXNzPVwicGFnZSBkb21haW4tcGFnZSBwYXltZW50cy1wYWdlXCI+XG4gICAgPHNlY3Rpb24gY2xhc3M9XCJwYWdlLWludHJvIGRvbWFpbi1wYWdlX19pbnRyb1wiPlxuICAgICAgPGRpdj5cbiAgICAgICAgPHAgY2xhc3M9XCJleWVicm93XCI+XG4gICAgICAgICAg5bqU5pS25LiO5pS25qy+XG4gICAgICAgIDwvcD48aDE+5pS25qy+PC9oMT48cD7mlLbmrL7or6bmg4Xkv53nlZnmlK/ku5jnsbvlnovjgIHph5Hpop3lrZfnrKbkuLLjgIHlh63or4HlvJXnlKjlkozlrqHmoLjljoblj7LvvJvlrqHmoLjliqjkvZzpgbXlvqrmj5DkuqTkurrkuI7lrqHmoLjkurrnmoTogYzotKPliIbnprvjgII8L3A+XG4gICAgICA8L2Rpdj48Um91dGVyTGlua1xuICAgICAgICB2LWlmPVwiY2FuKCdwYXltZW50LmNyZWF0ZScpXCJcbiAgICAgICAgY2xhc3M9XCJidXR0b25cIlxuICAgICAgICB0bz1cIi9wYXltZW50cy9uZXdcIlxuICAgICAgPlxuICAgICAgICDmlrDlu7rmlLbmrL5cbiAgICAgIDwvUm91dGVyTGluaz5cbiAgICA8L3NlY3Rpb24+PHNlY3Rpb25cbiAgICAgIGNsYXNzPVwibGlzdC10b29sYmFyXCJcbiAgICAgIGFyaWEtbGFiZWw9XCLmlLbmrL7nrZvpgIlcIlxuICAgID5cbiAgICAgIDxsYWJlbCBmb3I9XCJwYXltZW50LXN0YXR1c1wiPueKtuaAgTwvbGFiZWw+PHNlbGVjdFxuICAgICAgICBpZD1cInBheW1lbnQtc3RhdHVzXCJcbiAgICAgICAgOnZhbHVlPVwic3RhdHVzID8/ICcnXCJcbiAgICAgICAgQGNoYW5nZT1cInJlcGxhY2VRdWVyeSh7ICdmaWx0ZXJbc3RhdHVzXSc6ICgkZXZlbnQudGFyZ2V0IGFzIEhUTUxTZWxlY3RFbGVtZW50KS52YWx1ZSwgY3Vyc29yOiB1bmRlZmluZWQgfSlcIlxuICAgICAgPlxuICAgICAgICA8b3B0aW9uIHZhbHVlPVwiXCI+XG4gICAgICAgICAg5YWo6YOo54q25oCBXG4gICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCJQRU5ESU5HXCI+XG4gICAgICAgICAg5b6F5aSE55CGXG4gICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCJQRU5ESU5HX1JFVklFV1wiPlxuICAgICAgICAgIOW+heWuoeaguFxuICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwiQVBQUk9WRURcIj5cbiAgICAgICAgICDlt7LpgJrov4dcbiAgICAgICAgPC9vcHRpb24+PG9wdGlvbiB2YWx1ZT1cIlJFSkVDVEVEXCI+XG4gICAgICAgICAg5bey6amz5ZueXG4gICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCJSRVZFUlNFRFwiPlxuICAgICAgICAgIOW3suWGsumUgFxuICAgICAgICA8L29wdGlvbj5cbiAgICAgIDwvc2VsZWN0PjxsYWJlbCBmb3I9XCJwYXltZW50LXR5cGVcIj7nsbvlnos8L2xhYmVsPjxzZWxlY3RcbiAgICAgICAgaWQ9XCJwYXltZW50LXR5cGVcIlxuICAgICAgICA6dmFsdWU9XCJwYXltZW50VHlwZSA/PyAnJ1wiXG4gICAgICAgIEBjaGFuZ2U9XCJyZXBsYWNlUXVlcnkoeyAnZmlsdGVyW3BheW1lbnRUeXBlXSc6ICgkZXZlbnQudGFyZ2V0IGFzIEhUTUxTZWxlY3RFbGVtZW50KS52YWx1ZSwgY3Vyc29yOiB1bmRlZmluZWQgfSlcIlxuICAgICAgPlxuICAgICAgICA8b3B0aW9uIHZhbHVlPVwiXCI+XG4gICAgICAgICAg5YWo6YOo57G75Z6LXG4gICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCJERVBPU0lUXCI+XG4gICAgICAgICAg5a6a6YeRXG4gICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCJCQUxBTkNFXCI+XG4gICAgICAgICAg5bC+5qy+XG4gICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCJSRUZVTkRcIj5cbiAgICAgICAgICDpgIDmrL5cbiAgICAgICAgPC9vcHRpb24+XG4gICAgICA8L3NlbGVjdD48bGFiZWwgZm9yPVwicGF5bWVudC1vcmRlclwiPuiuouWNlSBVVUlEPC9sYWJlbD48aW5wdXRcbiAgICAgICAgaWQ9XCJwYXltZW50LW9yZGVyXCJcbiAgICAgICAgY2xhc3M9XCJmaWx0ZXItaW5wdXRcIlxuICAgICAgICA6dmFsdWU9XCJvcmRlcklkID8/ICcnXCJcbiAgICAgICAgQGNoYW5nZT1cInJlcGxhY2VRdWVyeSh7ICdmaWx0ZXJbb3JkZXJJZF0nOiAoJGV2ZW50LnRhcmdldCBhcyBIVE1MSW5wdXRFbGVtZW50KS52YWx1ZSwgY3Vyc29yOiB1bmRlZmluZWQgfSlcIlxuICAgICAgPjxsYWJlbCBmb3I9XCJwYXltZW50LXNvcnRcIj7mjpLluo88L2xhYmVsPjxzZWxlY3RcbiAgICAgICAgaWQ9XCJwYXltZW50LXNvcnRcIlxuICAgICAgICA6dmFsdWU9XCJzb3J0ID8/ICcnXCJcbiAgICAgICAgQGNoYW5nZT1cInJlcGxhY2VRdWVyeSh7IHNvcnQ6ICgkZXZlbnQudGFyZ2V0IGFzIEhUTUxTZWxlY3RFbGVtZW50KS52YWx1ZSwgY3Vyc29yOiB1bmRlZmluZWQgfSlcIlxuICAgICAgPlxuICAgICAgICA8b3B0aW9uIHZhbHVlPVwiXCI+XG4gICAgICAgICAg6buY6K6kXG4gICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCItdXBkYXRlZEF0LC1pZFwiPlxuICAgICAgICAgIOacgOaWsOabtOaWsFxuICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwidXBkYXRlZEF0LGlkXCI+XG4gICAgICAgICAg5pyA5pep5pu05pawXG4gICAgICAgIDwvb3B0aW9uPlxuICAgICAgPC9zZWxlY3Q+PGxhYmVsIGZvcj1cInBheW1lbnQtcGFnZS1zaXplXCI+5q+P6aG1PC9sYWJlbD48c2VsZWN0XG4gICAgICAgIGlkPVwicGF5bWVudC1wYWdlLXNpemVcIlxuICAgICAgICA6dmFsdWU9XCJwYWdlU2l6ZVwiXG4gICAgICAgIEBjaGFuZ2U9XCJyZXBsYWNlUXVlcnkoeyAncGFnZVtzaXplXSc6ICgkZXZlbnQudGFyZ2V0IGFzIEhUTUxTZWxlY3RFbGVtZW50KS52YWx1ZSwgY3Vyc29yOiB1bmRlZmluZWQgfSlcIlxuICAgICAgPlxuICAgICAgICA8b3B0aW9uIHZhbHVlPVwiMjBcIj5cbiAgICAgICAgICAyMFxuICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwiNTBcIj5cbiAgICAgICAgICA1MFxuICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwiMTAwXCI+XG4gICAgICAgICAgMTAwXG4gICAgICAgIDwvb3B0aW9uPlxuICAgICAgPC9zZWxlY3Q+XG4gICAgPC9zZWN0aW9uPjxQYWdlU3RhdGVcbiAgICAgIHYtaWY9XCJzdGF0ZSAhPT0gJ3JlYWR5JyAmJiBzdGF0ZSAhPT0gJ2VtcHR5J1wiXG4gICAgICA6c3RhdGU9XCJzdGF0ZVwiXG4gICAgICA6aGVhZGluZz1cImNvcHkuaGVhZGluZ1wiXG4gICAgICA6bWVzc2FnZT1cImNvcHkubWVzc2FnZVwiXG4gICAgICA6cmVxdWVzdC1pZD1cInByb2JsZW1SZXF1ZXN0SWQocXVlcnkuZXJyb3IudmFsdWUpXCJcbiAgICAgIGFjdGlvbi1sYWJlbD1cIumHjeaWsOWKoOi9vVwiXG4gICAgICBAYWN0aW9uPVwicmV0cnlcIlxuICAgIC8+PERhdGFUYWJsZVxuICAgICAgdi1lbHNlXG4gICAgICA6cm93cz1cInJvd3NcIlxuICAgICAgOmNvbHVtbnM9XCJjb2x1bW5zXCJcbiAgICAgIHJvdy1rZXk9XCJpZFwiXG4gICAgICBhcmlhLWxhYmVsPVwi5pS25qy+5YiX6KGoXCJcbiAgICAgIDpzdGF0ZT1cInN0YXRlID09PSAnZW1wdHknID8gJ2VtcHR5JyA6ICdyZWFkeSdcIlxuICAgICAgQHJldHJ5PVwicmV0cnlcIlxuICAgID5cbiAgICAgIDx0ZW1wbGF0ZSAjY2VsbC1pZD1cInsgcm93IH1cIj5cbiAgICAgICAgPFJvdXRlckxpbmsgOnRvPVwiYC9wYXltZW50cy8ke3Jvdy5pZH1gXCI+XG4gICAgICAgICAge3sgcm93LmlkIH19XG4gICAgICAgIDwvUm91dGVyTGluaz5cbiAgICAgIDwvdGVtcGxhdGU+PHRlbXBsYXRlICNjZWxsLW9yZGVySWQ9XCJ7IHJvdyB9XCI+XG4gICAgICAgIDxSb3V0ZXJMaW5rXG4gICAgICAgICAgdi1pZj1cImNhbignb3JkZXIucmVhZCcpXCJcbiAgICAgICAgICA6dG89XCJgL29yZGVycy8ke3Jvdy5vcmRlcklkfWBcIlxuICAgICAgICA+XG4gICAgICAgICAge3sgcm93Lm9yZGVySWQgfX1cbiAgICAgICAgPC9Sb3V0ZXJMaW5rPjxzcGFuIHYtZWxzZT57eyByb3cub3JkZXJJZCB9fTwvc3Bhbj5cbiAgICAgIDwvdGVtcGxhdGU+PHRlbXBsYXRlICNjZWxsLWFtb3VudD1cInsgcm93IH1cIj5cbiAgICAgICAgPE1vbmV5VGV4dFxuICAgICAgICAgIHYtaWY9XCJ0eXBlb2Ygcm93LmFtb3VudCA9PT0gJ3N0cmluZydcIlxuICAgICAgICAgIDp2YWx1ZT1cImRlY2ltYWwocm93LmFtb3VudClcIlxuICAgICAgICAgIDpjdXJyZW5jeT1cIlN0cmluZyhyb3cuY3VycmVuY3kpXCJcbiAgICAgICAgLz5cbiAgICAgIDwvdGVtcGxhdGU+PHRlbXBsYXRlICNhY3Rpb25zPVwieyByb3cgfVwiPlxuICAgICAgICA8Um91dGVyTGlua1xuICAgICAgICAgIGNsYXNzPVwiYnV0dG9uIGJ1dHRvbi0tcXVpZXQgYnV0dG9uLS1jb21wYWN0XCJcbiAgICAgICAgICA6dG89XCJgL3BheW1lbnRzLyR7cm93LmlkfWBcIlxuICAgICAgICA+XG4gICAgICAgICAg5p+l55yL6K+m5oOFXG4gICAgICAgIDwvUm91dGVyTGluaz5cbiAgICAgIDwvdGVtcGxhdGU+XG4gICAgPC9EYXRhVGFibGU+PG5hdlxuICAgICAgdi1pZj1cInN0YXRlID09PSAncmVhZHknXCJcbiAgICAgIGNsYXNzPVwiY3Vyc29yLXBhZ2VyXCJcbiAgICAgIGFyaWEtbGFiZWw9XCLmlLbmrL7liIbpobVcIlxuICAgID5cbiAgICAgIDxidXR0b25cbiAgICAgICAgY2xhc3M9XCJidXR0b24gYnV0dG9uLS1xdWlldFwiXG4gICAgICAgIHR5cGU9XCJidXR0b25cIlxuICAgICAgICA6ZGlzYWJsZWQ9XCJjdXJzb3JIaXN0b3J5Lmxlbmd0aCA9PT0gMFwiXG4gICAgICAgIEBjbGljaz1cInByZXZpb3VzUGFnZVwiXG4gICAgICA+XG4gICAgICAgIOS4iuS4gOmhtVxuICAgICAgPC9idXR0b24+PGJ1dHRvblxuICAgICAgICBjbGFzcz1cImJ1dHRvbiBidXR0b24tLXF1aWV0XCJcbiAgICAgICAgdHlwZT1cImJ1dHRvblwiXG4gICAgICAgIDpkaXNhYmxlZD1cIiFxdWVyeS5kYXRhLnZhbHVlPy5wYWdlLm5leHRDdXJzb3JcIlxuICAgICAgICBAY2xpY2s9XCJuZXh0UGFnZVwiXG4gICAgICA+XG4gICAgICAgIOS4i+S4gOmhtVxuICAgICAgPC9idXR0b24+XG4gICAgPC9uYXY+XG4gIDwvZGl2PlxuPC90ZW1wbGF0ZT5cbiJdLCJmaWxlIjoiL2hvbWUvZG9uZ2xpOTExL211bHRpY2Ffd29ya3NwYWNlcy9qb3loby0xYTM5MDE3YmYwNmYvam95aG8tMzUtZDY4Yzk4ZjdhNDA1L3dvcmt0cmVlL2FwcHMvd2ViL3NyYy9wYWdlcy9QYXltZW50c1BhZ2UudnVlIn0=