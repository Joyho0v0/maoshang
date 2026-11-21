import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/pages/InventoryPage.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=0d21b3aa";
import { computed } from "/node_modules/.vite/deps/vue.js?v=0d21b3aa";
import { useQuery } from "/node_modules/.vite/deps/@tanstack_vue-query.js?v=c7a165e3";
import { RouterLink, useRoute, useRouter } from "/node_modules/.vite/deps/vue-router.js?v=b4e703ee";
import { INVENTORY_API_KEY, requireInventoryApi } from "/src/core/inventory-api.ts";
import { inventoryListQueryKey } from "/src/core/v2-cache.ts";
import { toDomainApiError } from "/src/core/domain-api.ts";
import { asDecimalString } from "/src/core/formatters.ts";
import { inject } from "/node_modules/.vite/deps/vue.js?v=0d21b3aa";
import DataTable from "/src/ui/DataTable.vue";
import PageState from "/src/ui/PageState.vue";
import QuantityText from "/src/ui/QuantityText.vue";
import { listState, pageStateMessage, problemRequestId, routeString } from "/src/pages/domain-page-helpers.ts";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "InventoryPage",
  setup(__props, { expose: __expose }) {
    __expose();
    const api = requireInventoryApi(inject(INVENTORY_API_KEY));
    const route = useRoute();
    const router = useRouter();
    const tabs = [
      { key: "balances", label: "\u4F59\u989D" },
      { key: "movements", label: "\u6D41\u6C34" },
      { key: "reservations", label: "\u9884\u7559" },
      { key: "observations", label: "\u89C2\u5BDF" }
    ];
    const tab = computed(() => {
      const value = route.query.tab;
      return value === "movements" || value === "reservations" || value === "observations" ? value : "balances";
    });
    const skuId = computed(() => routeString(route.query["filter[skuId]"]));
    const locationId = computed(() => routeString(route.query["filter[locationId]"]));
    const status = computed(() => routeString(route.query["filter[status]"]));
    const availabilityStatus = computed(() => routeString(route.query["filter[availabilityStatus]"]));
    const cursor = computed(() => routeString(route.query.cursor));
    const sort = computed(() => routeString(route.query.sort));
    const options = computed(() => ({
      ...skuId.value ? { skuId: skuId.value } : {},
      ...tab.value !== "observations" && locationId.value ? { locationId: locationId.value } : {},
      ...tab.value === "reservations" && status.value ? { status: status.value } : {},
      ...tab.value === "observations" && availabilityStatus.value ? { availabilityStatus: availabilityStatus.value } : {},
      ...sort.value ? { sort: sort.value } : {},
      ...cursor.value ? { cursor: cursor.value } : {}
    }));
    const inventoryQuery = useQuery({
      queryKey: computed(() => inventoryListQueryKey(tab.value, options.value)),
      queryFn: () => {
        if (tab.value === "balances") return api.listBalances(options.value);
        if (tab.value === "movements") return api.listMovements(options.value);
        if (tab.value === "reservations") return api.listReservations(options.value);
        return api.listObservations(options.value);
      }
    });
    const state = computed(() => listState(inventoryQuery.isPending.value, inventoryQuery.data.value?.data.length, inventoryQuery.error.value));
    const copy = computed(() => pageStateMessage(state.value));
    const rows = computed(() => inventoryQuery.data.value?.data ?? []);
    const columns = computed(() => tab.value === "balances" ? [{ key: "skuId", label: "SKU" }, { key: "locationId", label: "\u5730\u70B9" }, { key: "onHand", label: "\u5728\u624B" }, { key: "reserved", label: "\u5DF2\u9884\u7559" }, { key: "available", label: "\u53EF\u7528" }] : tab.value === "movements" ? [{ key: "movementType", label: "\u7C7B\u578B" }, { key: "skuId", label: "SKU" }, { key: "quantity", label: "\u6570\u91CF" }, { key: "onHandDelta", label: "\u5728\u624B\u53D8\u5316" }, { key: "occurredAt", label: "\u53D1\u751F\u65F6\u95F4" }] : tab.value === "reservations" ? [{ key: "id", label: "\u9884\u7559 ID" }, { key: "orderId", label: "\u8BA2\u5355" }, { key: "status", label: "\u72B6\u6001" }, { key: "updatedAt", label: "\u66F4\u65B0\u65F6\u95F4" }] : [{ key: "id", label: "\u89C2\u5BDF ID" }, { key: "skuId", label: "SKU" }, { key: "availabilityStatus", label: "\u53EF\u7528\u72B6\u6001" }, { key: "observedAt", label: "\u89C2\u5BDF\u65F6\u95F4" }]);
    function can(capability) {
      return api.capabilities === void 0 || api.capabilities.includes(capability);
    }
    function changeQuery(values) {
      const next = Object.fromEntries(Object.entries({ ...route.query, tab: tab.value, ...values }).filter(([, value]) => typeof value === "string" && value.length > 0));
      void router.replace({ path: "/inventory", query: next });
    }
    function selectTab(next) {
      void router.replace({ path: "/inventory", query: { tab: next } });
    }
    function retry() {
      void inventoryQuery.refetch();
    }
    function nextPage() {
      const next = inventoryQuery.data.value?.page.nextCursor;
      if (next) changeQuery({ cursor: next });
    }
    function resetCursor() {
      if (cursor.value) changeQuery({ cursor: void 0 });
    }
    function quantity(value, unit = "\u4EF6") {
      return typeof value === "string" ? `${asDecimalString(value)} ${String(unit)}` : "\u2014";
    }
    function problemMessage(error) {
      return toDomainApiError(error).problem.title;
    }
    const __returned__ = { api, route, router, tabs, tab, skuId, locationId, status, availabilityStatus, cursor, sort, options, inventoryQuery, state, copy, rows, columns, can, changeQuery, selectTab, retry, nextPage, resetCursor, quantity, problemMessage, get RouterLink() {
      return RouterLink;
    }, get asDecimalString() {
      return asDecimalString;
    }, DataTable, PageState, QuantityText, get problemRequestId() {
      return problemRequestId;
    } };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
import { createElementVNode as _createElementVNode, createTextVNode as _createTextVNode, withCtx as _withCtx, openBlock as _openBlock, createBlock as _createBlock, createCommentVNode as _createCommentVNode, renderList as _renderList, Fragment as _Fragment, createElementBlock as _createElementBlock, toDisplayString as _toDisplayString, normalizeClass as _normalizeClass, createStaticVNode as _createStaticVNode } from "/node_modules/.vite/deps/vue.js?v=0d21b3aa";
const _hoisted_1 = { class: "page domain-page inventory-page" };
const _hoisted_2 = { class: "page-intro domain-page__intro" };
const _hoisted_3 = { class: "page-actions" };
const _hoisted_4 = {
  class: "segment-tabs",
  role: "tablist",
  "aria-label": "\u5E93\u5B58\u8D44\u6E90\u7C7B\u578B"
};
const _hoisted_5 = ["aria-selected", "onClick"];
const _hoisted_6 = {
  class: "list-toolbar",
  "aria-label": "\u5E93\u5B58\u5217\u8868\u7B5B\u9009"
};
const _hoisted_7 = ["value"];
const _hoisted_8 = {
  key: 0,
  for: "inventory-location"
};
const _hoisted_9 = ["value"];
const _hoisted_10 = {
  key: 2,
  for: "inventory-status"
};
const _hoisted_11 = ["value"];
const _hoisted_12 = {
  key: 4,
  for: "inventory-availability"
};
const _hoisted_13 = ["value"];
const _hoisted_14 = {
  key: 0,
  class: "scope-notice",
  role: "status"
};
const _hoisted_15 = { key: 1 };
const _hoisted_16 = { key: 3 };
const _hoisted_17 = {
  key: 3,
  class: "cursor-pager",
  "aria-label": "\u5E93\u5B58\u5217\u8868\u5206\u9875"
};
const _hoisted_18 = ["disabled"];
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return _openBlock(), _createElementBlock("div", _hoisted_1, [
    _createElementVNode("section", _hoisted_2, [
      _cache[6] || (_cache[6] = _createElementVNode(
        "div",
        null,
        [
          _createElementVNode("p", { class: "eyebrow" }, " \u5E93\u5B58\u4E0E\u73B0\u573A\u4E8B\u5B9E "),
          _createElementVNode("h1", null, "\u5E93\u5B58"),
          _createElementVNode("p", null, "\u4F59\u989D\u3001\u6D41\u6C34\u3001\u9884\u7559\u548C\u73B0\u573A\u89C2\u5BDF\u5404\u81EA\u5BF9\u5E94\u51BB\u7ED3 v2 endpoint\uFF1B\u6570\u91CF\u4FDD\u6301\u516D\u4F4D\u5C0F\u6570\u5B57\u7B26\u4E32\uFF0C\u4E0D\u4ECE\u5BA2\u6237\u7AEF\u63A8\u7B97\u4E1A\u52A1\u4F59\u989D\u3002")
        ],
        -1
        /* CACHED */
      )),
      _createElementVNode("div", _hoisted_3, [
        $setup.can("inventory.adjust") ? (_openBlock(), _createBlock($setup["RouterLink"], {
          key: 0,
          class: "button",
          to: "/inventory/operations/new/receipt"
        }, {
          default: _withCtx(() => [..._cache[4] || (_cache[4] = [
            _createTextVNode(
              " \u767B\u8BB0\u5165\u5E93 ",
              -1
              /* CACHED */
            )
          ])]),
          _: 1
          /* STABLE */
        })) : _createCommentVNode("v-if", true),
        $setup.can("inventory.adjust") ? (_openBlock(), _createBlock($setup["RouterLink"], {
          key: 1,
          class: "button button--quiet",
          to: "/inventory/observations/new"
        }, {
          default: _withCtx(() => [..._cache[5] || (_cache[5] = [
            _createTextVNode(
              " \u65B0\u589E\u89C2\u5BDF ",
              -1
              /* CACHED */
            )
          ])]),
          _: 1
          /* STABLE */
        })) : _createCommentVNode("v-if", true)
      ])
    ]),
    _createElementVNode("div", _hoisted_4, [
      (_openBlock(), _createElementBlock(
        _Fragment,
        null,
        _renderList($setup.tabs, (item) => {
          return _createElementVNode("button", {
            key: item.key,
            type: "button",
            role: "tab",
            "aria-selected": $setup.tab === item.key,
            class: _normalizeClass({ "is-active": $setup.tab === item.key }),
            onClick: ($event) => $setup.selectTab(item.key)
          }, _toDisplayString(item.label), 11, _hoisted_5);
        }),
        64
        /* STABLE_FRAGMENT */
      ))
    ]),
    _createElementVNode("section", _hoisted_6, [
      _cache[9] || (_cache[9] = _createElementVNode(
        "label",
        { for: "inventory-sku" },
        "SKU",
        -1
        /* CACHED */
      )),
      _createElementVNode("input", {
        id: "inventory-sku",
        class: "filter-input",
        value: $setup.skuId ?? "",
        placeholder: "UUID",
        onChange: _cache[0] || (_cache[0] = ($event) => $setup.changeQuery({ "filter[skuId]": $event.target.value, cursor: void 0 }))
      }, null, 40, _hoisted_7),
      $setup.tab !== "observations" ? (_openBlock(), _createElementBlock("label", _hoisted_8, "\u5730\u70B9")) : _createCommentVNode("v-if", true),
      $setup.tab !== "observations" ? (_openBlock(), _createElementBlock("input", {
        key: 1,
        id: "inventory-location",
        class: "filter-input",
        value: $setup.locationId ?? "",
        placeholder: "UUID",
        onChange: _cache[1] || (_cache[1] = ($event) => $setup.changeQuery({ "filter[locationId]": $event.target.value, cursor: void 0 }))
      }, null, 40, _hoisted_9)) : _createCommentVNode("v-if", true),
      $setup.tab === "reservations" ? (_openBlock(), _createElementBlock("label", _hoisted_10, "\u72B6\u6001")) : _createCommentVNode("v-if", true),
      $setup.tab === "reservations" ? (_openBlock(), _createElementBlock("select", {
        key: 3,
        id: "inventory-status",
        value: $setup.status ?? "",
        onChange: _cache[2] || (_cache[2] = ($event) => $setup.changeQuery({ "filter[status]": $event.target.value, cursor: void 0 }))
      }, [..._cache[7] || (_cache[7] = [
        _createStaticVNode('<option value=""> \u5168\u90E8\u72B6\u6001 </option><option value="ACTIVE"> \u6709\u6548 </option><option value="PARTIALLY_CONSUMED"> \u90E8\u5206\u6D88\u8017 </option><option value="CONSUMED"> \u5DF2\u6D88\u8017 </option><option value="RELEASED"> \u5DF2\u91CA\u653E </option><option value="EXPIRED"> \u5DF2\u8FC7\u671F </option>', 6)
      ])], 40, _hoisted_11)) : _createCommentVNode("v-if", true),
      $setup.tab === "observations" ? (_openBlock(), _createElementBlock("label", _hoisted_12, "\u53EF\u7528\u6027")) : _createCommentVNode("v-if", true),
      $setup.tab === "observations" ? (_openBlock(), _createElementBlock("select", {
        key: 5,
        id: "inventory-availability",
        value: $setup.availabilityStatus ?? "",
        onChange: _cache[3] || (_cache[3] = ($event) => $setup.changeQuery({ "filter[availabilityStatus]": $event.target.value, cursor: void 0 }))
      }, [..._cache[8] || (_cache[8] = [
        _createElementVNode(
          "option",
          { value: "" },
          " \u5168\u90E8 ",
          -1
          /* CACHED */
        ),
        _createElementVNode(
          "option",
          { value: "UNKNOWN" },
          " \u672A\u77E5 ",
          -1
          /* CACHED */
        ),
        _createElementVNode(
          "option",
          { value: "AVAILABLE" },
          " \u53EF\u7528 ",
          -1
          /* CACHED */
        ),
        _createElementVNode(
          "option",
          { value: "OUT_OF_STOCK" },
          " \u7F3A\u8D27 ",
          -1
          /* CACHED */
        )
      ])], 40, _hoisted_13)) : _createCommentVNode("v-if", true),
      $setup.cursor ? (_openBlock(), _createElementBlock("button", {
        key: 6,
        class: "button button--quiet button--compact",
        type: "button",
        onClick: $setup.resetCursor
      }, " \u56DE\u5230\u7B2C\u4E00\u9875 ")) : _createCommentVNode("v-if", true)
    ]),
    $setup.inventoryQuery.error.value ? (_openBlock(), _createElementBlock(
      "p",
      _hoisted_14,
      _toDisplayString($setup.problemMessage($setup.inventoryQuery.error.value)),
      1
      /* TEXT */
    )) : _createCommentVNode("v-if", true),
    $setup.state !== "ready" && $setup.state !== "empty" ? (_openBlock(), _createBlock($setup["PageState"], {
      key: 1,
      state: $setup.state,
      heading: $setup.copy.heading,
      message: $setup.copy.message,
      "request-id": $setup.problemRequestId($setup.inventoryQuery.error.value),
      "action-label": "\u91CD\u65B0\u52A0\u8F7D",
      onAction: $setup.retry
    }, null, 8, ["state", "heading", "message", "request-id"])) : (_openBlock(), _createBlock($setup["DataTable"], {
      key: 2,
      rows: $setup.rows,
      columns: $setup.columns,
      "row-key": "id",
      "aria-label": `${$setup.tab} \u5217\u8868`,
      state: $setup.state === "empty" ? "empty" : "ready",
      onRetry: $setup.retry
    }, {
      "cell-skuId": _withCtx(({ row }) => [
        $setup.can("sku.read") ? (_openBlock(), _createBlock($setup["RouterLink"], {
          key: 0,
          to: `/catalog/skus/${row.skuId}`
        }, {
          default: _withCtx(() => [
            _createTextVNode(
              _toDisplayString(row.skuId),
              1
              /* TEXT */
            )
          ]),
          _: 2
          /* DYNAMIC */
        }, 1032, ["to"])) : (_openBlock(), _createElementBlock(
          "span",
          _hoisted_15,
          _toDisplayString(row.skuId),
          1
          /* TEXT */
        ))
      ]),
      "cell-onHand": _withCtx(({ row }) => [
        typeof row.onHand === "string" ? (_openBlock(), _createBlock($setup["QuantityText"], {
          key: 0,
          value: $setup.asDecimalString(row.onHand),
          unit: "\u4EF6"
        }, null, 8, ["value"])) : _createCommentVNode("v-if", true)
      ]),
      "cell-reserved": _withCtx(({ row }) => [
        typeof row.reserved === "string" ? (_openBlock(), _createBlock($setup["QuantityText"], {
          key: 0,
          value: $setup.asDecimalString(row.reserved),
          unit: "\u4EF6"
        }, null, 8, ["value"])) : _createCommentVNode("v-if", true)
      ]),
      "cell-available": _withCtx(({ row }) => [
        typeof row.available === "string" ? (_openBlock(), _createBlock($setup["QuantityText"], {
          key: 0,
          value: $setup.asDecimalString(row.available),
          unit: "\u4EF6"
        }, null, 8, ["value"])) : _createCommentVNode("v-if", true)
      ]),
      "cell-quantity": _withCtx(({ row }) => [
        _createTextVNode(
          _toDisplayString($setup.quantity(row.quantity, row.unit)),
          1
          /* TEXT */
        )
      ]),
      "cell-status": _withCtx(({ row }) => [
        _createTextVNode(
          _toDisplayString(row.status),
          1
          /* TEXT */
        )
      ]),
      "cell-id": _withCtx(({ row }) => [
        $setup.tab === "reservations" ? (_openBlock(), _createBlock($setup["RouterLink"], {
          key: 0,
          to: `/inventory/reservations/${row.id}`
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
        }, 1032, ["to"])) : $setup.tab === "observations" ? (_openBlock(), _createBlock($setup["RouterLink"], {
          key: 1,
          to: `/inventory/observations/${row.id}`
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
        }, 1032, ["to"])) : $setup.tab === "movements" ? (_openBlock(), _createBlock($setup["RouterLink"], {
          key: 2,
          to: `/inventory/operations/${row.operationId}`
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
        }, 1032, ["to"])) : (_openBlock(), _createElementBlock(
          "span",
          _hoisted_16,
          _toDisplayString(row.id),
          1
          /* TEXT */
        ))
      ]),
      actions: _withCtx(({ row }) => [
        $setup.tab === "reservations" ? (_openBlock(), _createBlock($setup["RouterLink"], {
          key: 0,
          class: "button button--quiet button--compact",
          to: `/inventory/reservations/${row.id}`
        }, {
          default: _withCtx(() => [..._cache[10] || (_cache[10] = [
            _createTextVNode(
              " \u67E5\u770B\u9884\u7559 ",
              -1
              /* CACHED */
            )
          ])]),
          _: 1
          /* STABLE */
        }, 8, ["to"])) : $setup.tab === "observations" ? (_openBlock(), _createBlock($setup["RouterLink"], {
          key: 1,
          class: "button button--quiet button--compact",
          to: `/inventory/observations/${row.id}`
        }, {
          default: _withCtx(() => [..._cache[11] || (_cache[11] = [
            _createTextVNode(
              " \u67E5\u770B\u89C2\u5BDF ",
              -1
              /* CACHED */
            )
          ])]),
          _: 1
          /* STABLE */
        }, 8, ["to"])) : $setup.tab === "movements" ? (_openBlock(), _createBlock($setup["RouterLink"], {
          key: 2,
          class: "button button--quiet button--compact",
          to: `/inventory/operations/${row.operationId}`
        }, {
          default: _withCtx(() => [..._cache[12] || (_cache[12] = [
            _createTextVNode(
              " \u67E5\u770B\u64CD\u4F5C ",
              -1
              /* CACHED */
            )
          ])]),
          _: 1
          /* STABLE */
        }, 8, ["to"])) : _createCommentVNode("v-if", true)
      ]),
      _: 1
      /* STABLE */
    }, 8, ["rows", "columns", "aria-label", "state"])),
    $setup.state === "ready" ? (_openBlock(), _createElementBlock("nav", _hoisted_17, [
      _cache[13] || (_cache[13] = _createElementVNode(
        "button",
        {
          class: "button button--quiet",
          type: "button",
          disabled: ""
        },
        " \u4E0A\u4E00\u9875 ",
        -1
        /* CACHED */
      )),
      _createElementVNode("button", {
        class: "button button--quiet",
        type: "button",
        disabled: !$setup.inventoryQuery.data.value?.page.nextCursor,
        onClick: $setup.nextPage
      }, " \u4E0B\u4E00\u9875 ", 8, _hoisted_18)
    ])) : _createCommentVNode("v-if", true)
  ]);
}
_sfc_main.__hmrId = "4179c7c0";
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-49bb8f21901b/worktree/apps/web/src/pages/InventoryPage.vue"]]);

//# sourceMappingURL=data:application/json;base64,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O0FBQUE7QUFBQTtBQUFBOzs7eUJBQ2EsZUFBRyxnQ0FESCxhQU1BO0FBQUE7VUFKWCxPQUFNO0FBQUEsVUFDTCxJQUFFLDJCQUE2QixJQUFJLEVBQUU7QUFBQTs0QkFDdkMsTUFFRDtBQUFBO2NBRkM7QUFBQSxjQUVEO0FBQUE7QUFBQTtBQUFBOzs7eUJBQ2EsZUFBRyw2QkFESCxhQU1BO0FBQUE7VUFKWCxPQUFNO0FBQUEsVUFDTCxJQUFFLHlCQUEyQixJQUFJLFdBQVc7QUFBQTs0QkFDOUMsTUFFRDtBQUFBO2NBRkM7QUFBQSxjQUVEO0FBQUE7QUFBQTtBQUFBOzs7Ozs7OztJQUlJLGlCQUFLLHlCQURiLG9CQW1CTSxPQW5CTixhQW1CTTtBQUFBLGtDQWRKO0FBQUEsUUFNUztBQUFBO0FBQUEsVUFMUCxPQUFNO0FBQUEsVUFDTixNQUFLO0FBQUEsVUFDTDtBQUFBO1FBQ0Q7QUFBQSxRQUVEO0FBQUE7QUFBQTtBQUFBLE1BQVMsb0JBT0E7QUFBQSxRQU5QLE9BQU07QUFBQSxRQUNOLE1BQUs7QUFBQSxRQUNKLFVBQVEsQ0FBRyxzQkFBZSxLQUFLLE9BQU8sS0FBSztBQUFBLFFBQzNDLFNBQU87QUFBQSxTQUNULHdCQUVEO0FBQUEiLCJuYW1lcyI6W10sImlnbm9yZUxpc3QiOltdLCJzb3VyY2VzIjpbIkludmVudG9yeVBhZ2UudnVlIl0sInNvdXJjZXNDb250ZW50IjpbIjxzY3JpcHQgc2V0dXAgbGFuZz1cInRzXCI+XG5pbXBvcnQgeyBjb21wdXRlZCB9IGZyb20gJ3Z1ZSc7XG5pbXBvcnQgeyB1c2VRdWVyeSB9IGZyb20gJ0B0YW5zdGFjay92dWUtcXVlcnknO1xuaW1wb3J0IHsgUm91dGVyTGluaywgdXNlUm91dGUsIHVzZVJvdXRlciB9IGZyb20gJ3Z1ZS1yb3V0ZXInO1xuXG5pbXBvcnQgeyBJTlZFTlRPUllfQVBJX0tFWSwgcmVxdWlyZUludmVudG9yeUFwaSwgdHlwZSBJbnZlbnRvcnlCYWxhbmNlUGFnZSwgdHlwZSBJbnZlbnRvcnlNb3ZlbWVudFBhZ2UsIHR5cGUgSW52ZW50b3J5T2JzZXJ2YXRpb25QYWdlLCB0eXBlIEludmVudG9yeVJlc2VydmF0aW9uUGFnZSwgdHlwZSBWMkxpc3RPcHRpb25zIH0gZnJvbSAnLi4vY29yZS9pbnZlbnRvcnktYXBpJztcbmltcG9ydCB7IGludmVudG9yeUxpc3RRdWVyeUtleSwgdHlwZSBJbnZlbnRvcnlMaXN0VGFiIH0gZnJvbSAnLi4vY29yZS92Mi1jYWNoZSc7XG5pbXBvcnQgeyB0b0RvbWFpbkFwaUVycm9yIH0gZnJvbSAnLi4vY29yZS9kb21haW4tYXBpJztcbmltcG9ydCB7IGFzRGVjaW1hbFN0cmluZyB9IGZyb20gJy4uL2NvcmUvZm9ybWF0dGVycyc7XG5pbXBvcnQgeyBpbmplY3QgfSBmcm9tICd2dWUnO1xuaW1wb3J0IERhdGFUYWJsZSBmcm9tICcuLi91aS9EYXRhVGFibGUudnVlJztcbmltcG9ydCBQYWdlU3RhdGUgZnJvbSAnLi4vdWkvUGFnZVN0YXRlLnZ1ZSc7XG5pbXBvcnQgUXVhbnRpdHlUZXh0IGZyb20gJy4uL3VpL1F1YW50aXR5VGV4dC52dWUnO1xuaW1wb3J0IHsgbGlzdFN0YXRlLCBwYWdlU3RhdGVNZXNzYWdlLCBwcm9ibGVtUmVxdWVzdElkLCByb3V0ZVN0cmluZyB9IGZyb20gJy4vZG9tYWluLXBhZ2UtaGVscGVycyc7XG5cbmNvbnN0IGFwaSA9IHJlcXVpcmVJbnZlbnRvcnlBcGkoaW5qZWN0KElOVkVOVE9SWV9BUElfS0VZKSk7XG5jb25zdCByb3V0ZSA9IHVzZVJvdXRlKCk7XG5jb25zdCByb3V0ZXIgPSB1c2VSb3V0ZXIoKTtcbmNvbnN0IHRhYnM6IHJlYWRvbmx5IHsga2V5OiBJbnZlbnRvcnlMaXN0VGFiOyBsYWJlbDogc3RyaW5nIH1bXSA9IFtcbiAgeyBrZXk6ICdiYWxhbmNlcycsIGxhYmVsOiAn5L2Z6aKdJyB9LCB7IGtleTogJ21vdmVtZW50cycsIGxhYmVsOiAn5rWB5rC0JyB9LCB7IGtleTogJ3Jlc2VydmF0aW9ucycsIGxhYmVsOiAn6aKE55WZJyB9LCB7IGtleTogJ29ic2VydmF0aW9ucycsIGxhYmVsOiAn6KeC5a+fJyB9LFxuXTtcbmNvbnN0IHRhYiA9IGNvbXB1dGVkPEludmVudG9yeUxpc3RUYWI+KCgpID0+IHtcbiAgY29uc3QgdmFsdWUgPSByb3V0ZS5xdWVyeS50YWI7XG4gIHJldHVybiB2YWx1ZSA9PT0gJ21vdmVtZW50cycgfHwgdmFsdWUgPT09ICdyZXNlcnZhdGlvbnMnIHx8IHZhbHVlID09PSAnb2JzZXJ2YXRpb25zJyA/IHZhbHVlIDogJ2JhbGFuY2VzJztcbn0pO1xuY29uc3Qgc2t1SWQgPSBjb21wdXRlZCgoKSA9PiByb3V0ZVN0cmluZyhyb3V0ZS5xdWVyeVsnZmlsdGVyW3NrdUlkXSddKSk7XG5jb25zdCBsb2NhdGlvbklkID0gY29tcHV0ZWQoKCkgPT4gcm91dGVTdHJpbmcocm91dGUucXVlcnlbJ2ZpbHRlcltsb2NhdGlvbklkXSddKSk7XG5jb25zdCBzdGF0dXMgPSBjb21wdXRlZCgoKSA9PiByb3V0ZVN0cmluZyhyb3V0ZS5xdWVyeVsnZmlsdGVyW3N0YXR1c10nXSkpO1xuY29uc3QgYXZhaWxhYmlsaXR5U3RhdHVzID0gY29tcHV0ZWQoKCkgPT4gcm91dGVTdHJpbmcocm91dGUucXVlcnlbJ2ZpbHRlclthdmFpbGFiaWxpdHlTdGF0dXNdJ10pKTtcbmNvbnN0IGN1cnNvciA9IGNvbXB1dGVkKCgpID0+IHJvdXRlU3RyaW5nKHJvdXRlLnF1ZXJ5LmN1cnNvcikpO1xuY29uc3Qgc29ydCA9IGNvbXB1dGVkKCgpID0+IHJvdXRlU3RyaW5nKHJvdXRlLnF1ZXJ5LnNvcnQpKTtcbmNvbnN0IG9wdGlvbnMgPSBjb21wdXRlZDxWMkxpc3RPcHRpb25zPigoKSA9PiAoe1xuICAuLi4oc2t1SWQudmFsdWUgPyB7IHNrdUlkOiBza3VJZC52YWx1ZSB9IDoge30pLFxuICAuLi4odGFiLnZhbHVlICE9PSAnb2JzZXJ2YXRpb25zJyAmJiBsb2NhdGlvbklkLnZhbHVlID8geyBsb2NhdGlvbklkOiBsb2NhdGlvbklkLnZhbHVlIH0gOiB7fSksXG4gIC4uLih0YWIudmFsdWUgPT09ICdyZXNlcnZhdGlvbnMnICYmIHN0YXR1cy52YWx1ZSA/IHsgc3RhdHVzOiBzdGF0dXMudmFsdWUgfSA6IHt9KSxcbiAgLi4uKHRhYi52YWx1ZSA9PT0gJ29ic2VydmF0aW9ucycgJiYgYXZhaWxhYmlsaXR5U3RhdHVzLnZhbHVlID8geyBhdmFpbGFiaWxpdHlTdGF0dXM6IGF2YWlsYWJpbGl0eVN0YXR1cy52YWx1ZSB9IDoge30pLFxuICAuLi4oc29ydC52YWx1ZSA/IHsgc29ydDogc29ydC52YWx1ZSB9IDoge30pLFxuICAuLi4oY3Vyc29yLnZhbHVlID8geyBjdXJzb3I6IGN1cnNvci52YWx1ZSB9IDoge30pLFxufSkpO1xudHlwZSBJbnZlbnRvcnlQYWdlUmVzdWx0ID0gSW52ZW50b3J5QmFsYW5jZVBhZ2UgfCBJbnZlbnRvcnlNb3ZlbWVudFBhZ2UgfCBJbnZlbnRvcnlSZXNlcnZhdGlvblBhZ2UgfCBJbnZlbnRvcnlPYnNlcnZhdGlvblBhZ2U7XG5jb25zdCBpbnZlbnRvcnlRdWVyeSA9IHVzZVF1ZXJ5PEludmVudG9yeVBhZ2VSZXN1bHQ+KHtcbiAgcXVlcnlLZXk6IGNvbXB1dGVkKCgpID0+IGludmVudG9yeUxpc3RRdWVyeUtleSh0YWIudmFsdWUsIG9wdGlvbnMudmFsdWUpKSxcbiAgcXVlcnlGbjogKCkgPT4ge1xuICAgIGlmICh0YWIudmFsdWUgPT09ICdiYWxhbmNlcycpIHJldHVybiBhcGkubGlzdEJhbGFuY2VzKG9wdGlvbnMudmFsdWUpO1xuICAgIGlmICh0YWIudmFsdWUgPT09ICdtb3ZlbWVudHMnKSByZXR1cm4gYXBpLmxpc3RNb3ZlbWVudHMob3B0aW9ucy52YWx1ZSk7XG4gICAgaWYgKHRhYi52YWx1ZSA9PT0gJ3Jlc2VydmF0aW9ucycpIHJldHVybiBhcGkubGlzdFJlc2VydmF0aW9ucyhvcHRpb25zLnZhbHVlKTtcbiAgICByZXR1cm4gYXBpLmxpc3RPYnNlcnZhdGlvbnMob3B0aW9ucy52YWx1ZSk7XG4gIH0sXG59KTtcbmNvbnN0IHN0YXRlID0gY29tcHV0ZWQoKCkgPT4gbGlzdFN0YXRlKGludmVudG9yeVF1ZXJ5LmlzUGVuZGluZy52YWx1ZSwgaW52ZW50b3J5UXVlcnkuZGF0YS52YWx1ZT8uZGF0YS5sZW5ndGgsIGludmVudG9yeVF1ZXJ5LmVycm9yLnZhbHVlKSk7XG5jb25zdCBjb3B5ID0gY29tcHV0ZWQoKCkgPT4gcGFnZVN0YXRlTWVzc2FnZShzdGF0ZS52YWx1ZSkpO1xuY29uc3Qgcm93cyA9IGNvbXB1dGVkKCgpID0+IChpbnZlbnRvcnlRdWVyeS5kYXRhLnZhbHVlPy5kYXRhID8/IFtdKSBhcyByZWFkb25seSBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPltdKTtcbmNvbnN0IGNvbHVtbnMgPSBjb21wdXRlZCgoKSA9PiB0YWIudmFsdWUgPT09ICdiYWxhbmNlcydcbiAgPyBbeyBrZXk6ICdza3VJZCcsIGxhYmVsOiAnU0tVJyB9LCB7IGtleTogJ2xvY2F0aW9uSWQnLCBsYWJlbDogJ+WcsOeCuScgfSwgeyBrZXk6ICdvbkhhbmQnLCBsYWJlbDogJ+WcqOaJiycgfSwgeyBrZXk6ICdyZXNlcnZlZCcsIGxhYmVsOiAn5bey6aKE55WZJyB9LCB7IGtleTogJ2F2YWlsYWJsZScsIGxhYmVsOiAn5Y+v55SoJyB9XVxuICA6IHRhYi52YWx1ZSA9PT0gJ21vdmVtZW50cydcbiAgICA/IFt7IGtleTogJ21vdmVtZW50VHlwZScsIGxhYmVsOiAn57G75Z6LJyB9LCB7IGtleTogJ3NrdUlkJywgbGFiZWw6ICdTS1UnIH0sIHsga2V5OiAncXVhbnRpdHknLCBsYWJlbDogJ+aVsOmHjycgfSwgeyBrZXk6ICdvbkhhbmREZWx0YScsIGxhYmVsOiAn5Zyo5omL5Y+Y5YyWJyB9LCB7IGtleTogJ29jY3VycmVkQXQnLCBsYWJlbDogJ+WPkeeUn+aXtumXtCcgfV1cbiAgICA6IHRhYi52YWx1ZSA9PT0gJ3Jlc2VydmF0aW9ucydcbiAgICAgID8gW3sga2V5OiAnaWQnLCBsYWJlbDogJ+mihOeVmSBJRCcgfSwgeyBrZXk6ICdvcmRlcklkJywgbGFiZWw6ICforqLljZUnIH0sIHsga2V5OiAnc3RhdHVzJywgbGFiZWw6ICfnirbmgIEnIH0sIHsga2V5OiAndXBkYXRlZEF0JywgbGFiZWw6ICfmm7TmlrDml7bpl7QnIH1dXG4gICAgICA6IFt7IGtleTogJ2lkJywgbGFiZWw6ICfop4Llr58gSUQnIH0sIHsga2V5OiAnc2t1SWQnLCBsYWJlbDogJ1NLVScgfSwgeyBrZXk6ICdhdmFpbGFiaWxpdHlTdGF0dXMnLCBsYWJlbDogJ+WPr+eUqOeKtuaAgScgfSwgeyBrZXk6ICdvYnNlcnZlZEF0JywgbGFiZWw6ICfop4Llr5/ml7bpl7QnIH1dKTtcblxuZnVuY3Rpb24gY2FuKGNhcGFiaWxpdHk6IHN0cmluZyk6IGJvb2xlYW4geyByZXR1cm4gYXBpLmNhcGFiaWxpdGllcyA9PT0gdW5kZWZpbmVkIHx8IGFwaS5jYXBhYmlsaXRpZXMuaW5jbHVkZXMoY2FwYWJpbGl0eSk7IH1cbmZ1bmN0aW9uIGNoYW5nZVF1ZXJ5KHZhbHVlczogUmVjb3JkPHN0cmluZywgc3RyaW5nIHwgdW5kZWZpbmVkPik6IHZvaWQge1xuICBjb25zdCBuZXh0ID0gT2JqZWN0LmZyb21FbnRyaWVzKE9iamVjdC5lbnRyaWVzKHsgLi4ucm91dGUucXVlcnksIHRhYjogdGFiLnZhbHVlLCAuLi52YWx1ZXMgfSkuZmlsdGVyKChbLCB2YWx1ZV0pID0+IHR5cGVvZiB2YWx1ZSA9PT0gJ3N0cmluZycgJiYgdmFsdWUubGVuZ3RoID4gMCkpO1xuICB2b2lkIHJvdXRlci5yZXBsYWNlKHsgcGF0aDogJy9pbnZlbnRvcnknLCBxdWVyeTogbmV4dCB9KTtcbn1cbmZ1bmN0aW9uIHNlbGVjdFRhYihuZXh0OiBJbnZlbnRvcnlMaXN0VGFiKTogdm9pZCB7XG4gIHZvaWQgcm91dGVyLnJlcGxhY2UoeyBwYXRoOiAnL2ludmVudG9yeScsIHF1ZXJ5OiB7IHRhYjogbmV4dCB9IH0pO1xufVxuZnVuY3Rpb24gcmV0cnkoKTogdm9pZCB7IHZvaWQgaW52ZW50b3J5UXVlcnkucmVmZXRjaCgpOyB9XG5mdW5jdGlvbiBuZXh0UGFnZSgpOiB2b2lkIHsgY29uc3QgbmV4dCA9IGludmVudG9yeVF1ZXJ5LmRhdGEudmFsdWU/LnBhZ2UubmV4dEN1cnNvcjsgaWYgKG5leHQpIGNoYW5nZVF1ZXJ5KHsgY3Vyc29yOiBuZXh0IH0pOyB9XG5mdW5jdGlvbiByZXNldEN1cnNvcigpOiB2b2lkIHsgaWYgKGN1cnNvci52YWx1ZSkgY2hhbmdlUXVlcnkoeyBjdXJzb3I6IHVuZGVmaW5lZCB9KTsgfVxuZnVuY3Rpb24gcXVhbnRpdHkodmFsdWU6IHVua25vd24sIHVuaXQ6IHVua25vd24gPSAn5Lu2Jyk6IHN0cmluZyB7IHJldHVybiB0eXBlb2YgdmFsdWUgPT09ICdzdHJpbmcnID8gYCR7YXNEZWNpbWFsU3RyaW5nKHZhbHVlKX0gJHtTdHJpbmcodW5pdCl9YCA6ICfigJQnOyB9XG5mdW5jdGlvbiBwcm9ibGVtTWVzc2FnZShlcnJvcjogdW5rbm93bik6IHN0cmluZyB7IHJldHVybiB0b0RvbWFpbkFwaUVycm9yKGVycm9yKS5wcm9ibGVtLnRpdGxlOyB9XG48L3NjcmlwdD5cblxuPHRlbXBsYXRlPlxuICA8ZGl2IGNsYXNzPVwicGFnZSBkb21haW4tcGFnZSBpbnZlbnRvcnktcGFnZVwiPlxuICAgIDxzZWN0aW9uIGNsYXNzPVwicGFnZS1pbnRybyBkb21haW4tcGFnZV9faW50cm9cIj5cbiAgICAgIDxkaXY+XG4gICAgICAgIDxwIGNsYXNzPVwiZXllYnJvd1wiPlxuICAgICAgICAgIOW6k+WtmOS4jueOsOWcuuS6i+WunlxuICAgICAgICA8L3A+XG4gICAgICAgIDxoMT7lupPlrZg8L2gxPlxuICAgICAgICA8cD7kvZnpop3jgIHmtYHmsLTjgIHpooTnlZnlkoznjrDlnLrop4Llr5/lkIToh6rlr7nlupTlhrvnu5MgdjIgZW5kcG9pbnTvvJvmlbDph4/kv53mjIHlha3kvY3lsI/mlbDlrZfnrKbkuLLvvIzkuI3ku47lrqLmiLfnq6/mjqjnrpfkuJrliqHkvZnpop3jgII8L3A+XG4gICAgICA8L2Rpdj5cbiAgICAgIDxkaXYgY2xhc3M9XCJwYWdlLWFjdGlvbnNcIj5cbiAgICAgICAgPFJvdXRlckxpbmtcbiAgICAgICAgICB2LWlmPVwiY2FuKCdpbnZlbnRvcnkuYWRqdXN0JylcIlxuICAgICAgICAgIGNsYXNzPVwiYnV0dG9uXCJcbiAgICAgICAgICB0bz1cIi9pbnZlbnRvcnkvb3BlcmF0aW9ucy9uZXcvcmVjZWlwdFwiXG4gICAgICAgID5cbiAgICAgICAgICDnmbvorrDlhaXlupNcbiAgICAgICAgPC9Sb3V0ZXJMaW5rPlxuICAgICAgICA8Um91dGVyTGlua1xuICAgICAgICAgIHYtaWY9XCJjYW4oJ2ludmVudG9yeS5hZGp1c3QnKVwiXG4gICAgICAgICAgY2xhc3M9XCJidXR0b24gYnV0dG9uLS1xdWlldFwiXG4gICAgICAgICAgdG89XCIvaW52ZW50b3J5L29ic2VydmF0aW9ucy9uZXdcIlxuICAgICAgICA+XG4gICAgICAgICAg5paw5aKe6KeC5a+fXG4gICAgICAgIDwvUm91dGVyTGluaz5cbiAgICAgIDwvZGl2PlxuICAgIDwvc2VjdGlvbj5cbiAgICA8ZGl2XG4gICAgICBjbGFzcz1cInNlZ21lbnQtdGFic1wiXG4gICAgICByb2xlPVwidGFibGlzdFwiXG4gICAgICBhcmlhLWxhYmVsPVwi5bqT5a2Y6LWE5rqQ57G75Z6LXCJcbiAgICA+XG4gICAgICA8YnV0dG9uXG4gICAgICAgIHYtZm9yPVwiaXRlbSBpbiB0YWJzXCJcbiAgICAgICAgOmtleT1cIml0ZW0ua2V5XCJcbiAgICAgICAgdHlwZT1cImJ1dHRvblwiXG4gICAgICAgIHJvbGU9XCJ0YWJcIlxuICAgICAgICA6YXJpYS1zZWxlY3RlZD1cInRhYiA9PT0gaXRlbS5rZXlcIlxuICAgICAgICA6Y2xhc3M9XCJ7ICdpcy1hY3RpdmUnOiB0YWIgPT09IGl0ZW0ua2V5IH1cIlxuICAgICAgICBAY2xpY2s9XCJzZWxlY3RUYWIoaXRlbS5rZXkpXCJcbiAgICAgID5cbiAgICAgICAge3sgaXRlbS5sYWJlbCB9fVxuICAgICAgPC9idXR0b24+XG4gICAgPC9kaXY+XG4gICAgPHNlY3Rpb25cbiAgICAgIGNsYXNzPVwibGlzdC10b29sYmFyXCJcbiAgICAgIGFyaWEtbGFiZWw9XCLlupPlrZjliJfooajnrZvpgIlcIlxuICAgID5cbiAgICAgIDxsYWJlbCBmb3I9XCJpbnZlbnRvcnktc2t1XCI+U0tVPC9sYWJlbD5cbiAgICAgIDxpbnB1dFxuICAgICAgICBpZD1cImludmVudG9yeS1za3VcIlxuICAgICAgICBjbGFzcz1cImZpbHRlci1pbnB1dFwiXG4gICAgICAgIDp2YWx1ZT1cInNrdUlkID8/ICcnXCJcbiAgICAgICAgcGxhY2Vob2xkZXI9XCJVVUlEXCJcbiAgICAgICAgQGNoYW5nZT1cImNoYW5nZVF1ZXJ5KHsgJ2ZpbHRlcltza3VJZF0nOiAoJGV2ZW50LnRhcmdldCBhcyBIVE1MSW5wdXRFbGVtZW50KS52YWx1ZSwgY3Vyc29yOiB1bmRlZmluZWQgfSlcIlxuICAgICAgPlxuICAgICAgPGxhYmVsXG4gICAgICAgIHYtaWY9XCJ0YWIgIT09ICdvYnNlcnZhdGlvbnMnXCJcbiAgICAgICAgZm9yPVwiaW52ZW50b3J5LWxvY2F0aW9uXCJcbiAgICAgID7lnLDngrk8L2xhYmVsPlxuICAgICAgPGlucHV0XG4gICAgICAgIHYtaWY9XCJ0YWIgIT09ICdvYnNlcnZhdGlvbnMnXCJcbiAgICAgICAgaWQ9XCJpbnZlbnRvcnktbG9jYXRpb25cIlxuICAgICAgICBjbGFzcz1cImZpbHRlci1pbnB1dFwiXG4gICAgICAgIDp2YWx1ZT1cImxvY2F0aW9uSWQgPz8gJydcIlxuICAgICAgICBwbGFjZWhvbGRlcj1cIlVVSURcIlxuICAgICAgICBAY2hhbmdlPVwiY2hhbmdlUXVlcnkoeyAnZmlsdGVyW2xvY2F0aW9uSWRdJzogKCRldmVudC50YXJnZXQgYXMgSFRNTElucHV0RWxlbWVudCkudmFsdWUsIGN1cnNvcjogdW5kZWZpbmVkIH0pXCJcbiAgICAgID5cbiAgICAgIDxsYWJlbFxuICAgICAgICB2LWlmPVwidGFiID09PSAncmVzZXJ2YXRpb25zJ1wiXG4gICAgICAgIGZvcj1cImludmVudG9yeS1zdGF0dXNcIlxuICAgICAgPueKtuaAgTwvbGFiZWw+XG4gICAgICA8c2VsZWN0XG4gICAgICAgIHYtaWY9XCJ0YWIgPT09ICdyZXNlcnZhdGlvbnMnXCJcbiAgICAgICAgaWQ9XCJpbnZlbnRvcnktc3RhdHVzXCJcbiAgICAgICAgOnZhbHVlPVwic3RhdHVzID8/ICcnXCJcbiAgICAgICAgQGNoYW5nZT1cImNoYW5nZVF1ZXJ5KHsgJ2ZpbHRlcltzdGF0dXNdJzogKCRldmVudC50YXJnZXQgYXMgSFRNTFNlbGVjdEVsZW1lbnQpLnZhbHVlLCBjdXJzb3I6IHVuZGVmaW5lZCB9KVwiXG4gICAgICA+XG4gICAgICAgIDxvcHRpb24gdmFsdWU9XCJcIj5cbiAgICAgICAgICDlhajpg6jnirbmgIFcbiAgICAgICAgPC9vcHRpb24+PG9wdGlvbiB2YWx1ZT1cIkFDVElWRVwiPlxuICAgICAgICAgIOacieaViFxuICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwiUEFSVElBTExZX0NPTlNVTUVEXCI+XG4gICAgICAgICAg6YOo5YiG5raI6ICXXG4gICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCJDT05TVU1FRFwiPlxuICAgICAgICAgIOW3sua2iOiAl1xuICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwiUkVMRUFTRURcIj5cbiAgICAgICAgICDlt7Lph4rmlL5cbiAgICAgICAgPC9vcHRpb24+PG9wdGlvbiB2YWx1ZT1cIkVYUElSRURcIj5cbiAgICAgICAgICDlt7Lov4fmnJ9cbiAgICAgICAgPC9vcHRpb24+XG4gICAgICA8L3NlbGVjdD5cbiAgICAgIDxsYWJlbFxuICAgICAgICB2LWlmPVwidGFiID09PSAnb2JzZXJ2YXRpb25zJ1wiXG4gICAgICAgIGZvcj1cImludmVudG9yeS1hdmFpbGFiaWxpdHlcIlxuICAgICAgPuWPr+eUqOaApzwvbGFiZWw+XG4gICAgICA8c2VsZWN0XG4gICAgICAgIHYtaWY9XCJ0YWIgPT09ICdvYnNlcnZhdGlvbnMnXCJcbiAgICAgICAgaWQ9XCJpbnZlbnRvcnktYXZhaWxhYmlsaXR5XCJcbiAgICAgICAgOnZhbHVlPVwiYXZhaWxhYmlsaXR5U3RhdHVzID8/ICcnXCJcbiAgICAgICAgQGNoYW5nZT1cImNoYW5nZVF1ZXJ5KHsgJ2ZpbHRlclthdmFpbGFiaWxpdHlTdGF0dXNdJzogKCRldmVudC50YXJnZXQgYXMgSFRNTFNlbGVjdEVsZW1lbnQpLnZhbHVlLCBjdXJzb3I6IHVuZGVmaW5lZCB9KVwiXG4gICAgICA+XG4gICAgICAgIDxvcHRpb24gdmFsdWU9XCJcIj5cbiAgICAgICAgICDlhajpg6hcbiAgICAgICAgPC9vcHRpb24+PG9wdGlvbiB2YWx1ZT1cIlVOS05PV05cIj5cbiAgICAgICAgICDmnKrnn6VcbiAgICAgICAgPC9vcHRpb24+PG9wdGlvbiB2YWx1ZT1cIkFWQUlMQUJMRVwiPlxuICAgICAgICAgIOWPr+eUqFxuICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwiT1VUX09GX1NUT0NLXCI+XG4gICAgICAgICAg57y66LSnXG4gICAgICAgIDwvb3B0aW9uPlxuICAgICAgPC9zZWxlY3Q+XG4gICAgICA8YnV0dG9uXG4gICAgICAgIHYtaWY9XCJjdXJzb3JcIlxuICAgICAgICBjbGFzcz1cImJ1dHRvbiBidXR0b24tLXF1aWV0IGJ1dHRvbi0tY29tcGFjdFwiXG4gICAgICAgIHR5cGU9XCJidXR0b25cIlxuICAgICAgICBAY2xpY2s9XCJyZXNldEN1cnNvclwiXG4gICAgICA+XG4gICAgICAgIOWbnuWIsOesrOS4gOmhtVxuICAgICAgPC9idXR0b24+XG4gICAgPC9zZWN0aW9uPlxuICAgIDxwXG4gICAgICB2LWlmPVwiaW52ZW50b3J5UXVlcnkuZXJyb3IudmFsdWVcIlxuICAgICAgY2xhc3M9XCJzY29wZS1ub3RpY2VcIlxuICAgICAgcm9sZT1cInN0YXR1c1wiXG4gICAgPlxuICAgICAge3sgcHJvYmxlbU1lc3NhZ2UoaW52ZW50b3J5UXVlcnkuZXJyb3IudmFsdWUpIH19XG4gICAgPC9wPlxuICAgIDxQYWdlU3RhdGVcbiAgICAgIHYtaWY9XCJzdGF0ZSAhPT0gJ3JlYWR5JyAmJiBzdGF0ZSAhPT0gJ2VtcHR5J1wiXG4gICAgICA6c3RhdGU9XCJzdGF0ZVwiXG4gICAgICA6aGVhZGluZz1cImNvcHkuaGVhZGluZ1wiXG4gICAgICA6bWVzc2FnZT1cImNvcHkubWVzc2FnZVwiXG4gICAgICA6cmVxdWVzdC1pZD1cInByb2JsZW1SZXF1ZXN0SWQoaW52ZW50b3J5UXVlcnkuZXJyb3IudmFsdWUpXCJcbiAgICAgIGFjdGlvbi1sYWJlbD1cIumHjeaWsOWKoOi9vVwiXG4gICAgICBAYWN0aW9uPVwicmV0cnlcIlxuICAgIC8+XG4gICAgPERhdGFUYWJsZVxuICAgICAgdi1lbHNlXG4gICAgICA6cm93cz1cInJvd3NcIlxuICAgICAgOmNvbHVtbnM9XCJjb2x1bW5zXCJcbiAgICAgIHJvdy1rZXk9XCJpZFwiXG4gICAgICA6YXJpYS1sYWJlbD1cImAke3RhYn0g5YiX6KGoYFwiXG4gICAgICA6c3RhdGU9XCJzdGF0ZSA9PT0gJ2VtcHR5JyA/ICdlbXB0eScgOiAncmVhZHknXCJcbiAgICAgIEByZXRyeT1cInJldHJ5XCJcbiAgICA+XG4gICAgICA8dGVtcGxhdGUgI2NlbGwtc2t1SWQ9XCJ7IHJvdyB9XCI+XG4gICAgICAgIDxSb3V0ZXJMaW5rXG4gICAgICAgICAgdi1pZj1cImNhbignc2t1LnJlYWQnKVwiXG4gICAgICAgICAgOnRvPVwiYC9jYXRhbG9nL3NrdXMvJHtyb3cuc2t1SWR9YFwiXG4gICAgICAgID5cbiAgICAgICAgICB7eyByb3cuc2t1SWQgfX1cbiAgICAgICAgPC9Sb3V0ZXJMaW5rPjxzcGFuIHYtZWxzZT57eyByb3cuc2t1SWQgfX08L3NwYW4+XG4gICAgICA8L3RlbXBsYXRlPlxuICAgICAgPHRlbXBsYXRlICNjZWxsLW9uSGFuZD1cInsgcm93IH1cIj5cbiAgICAgICAgPFF1YW50aXR5VGV4dFxuICAgICAgICAgIHYtaWY9XCJ0eXBlb2Ygcm93Lm9uSGFuZCA9PT0gJ3N0cmluZydcIlxuICAgICAgICAgIDp2YWx1ZT1cImFzRGVjaW1hbFN0cmluZyhyb3cub25IYW5kKVwiXG4gICAgICAgICAgdW5pdD1cIuS7tlwiXG4gICAgICAgIC8+XG4gICAgICA8L3RlbXBsYXRlPlxuICAgICAgPHRlbXBsYXRlICNjZWxsLXJlc2VydmVkPVwieyByb3cgfVwiPlxuICAgICAgICA8UXVhbnRpdHlUZXh0XG4gICAgICAgICAgdi1pZj1cInR5cGVvZiByb3cucmVzZXJ2ZWQgPT09ICdzdHJpbmcnXCJcbiAgICAgICAgICA6dmFsdWU9XCJhc0RlY2ltYWxTdHJpbmcocm93LnJlc2VydmVkKVwiXG4gICAgICAgICAgdW5pdD1cIuS7tlwiXG4gICAgICAgIC8+XG4gICAgICA8L3RlbXBsYXRlPlxuICAgICAgPHRlbXBsYXRlICNjZWxsLWF2YWlsYWJsZT1cInsgcm93IH1cIj5cbiAgICAgICAgPFF1YW50aXR5VGV4dFxuICAgICAgICAgIHYtaWY9XCJ0eXBlb2Ygcm93LmF2YWlsYWJsZSA9PT0gJ3N0cmluZydcIlxuICAgICAgICAgIDp2YWx1ZT1cImFzRGVjaW1hbFN0cmluZyhyb3cuYXZhaWxhYmxlKVwiXG4gICAgICAgICAgdW5pdD1cIuS7tlwiXG4gICAgICAgIC8+XG4gICAgICA8L3RlbXBsYXRlPlxuICAgICAgPHRlbXBsYXRlICNjZWxsLXF1YW50aXR5PVwieyByb3cgfVwiPlxuICAgICAgICB7eyBxdWFudGl0eShyb3cucXVhbnRpdHksIHJvdy51bml0KSB9fVxuICAgICAgPC90ZW1wbGF0ZT5cbiAgICAgIDx0ZW1wbGF0ZSAjY2VsbC1zdGF0dXM9XCJ7IHJvdyB9XCI+XG4gICAgICAgIHt7IHJvdy5zdGF0dXMgfX1cbiAgICAgIDwvdGVtcGxhdGU+XG4gICAgICA8dGVtcGxhdGUgI2NlbGwtaWQ9XCJ7IHJvdyB9XCI+XG4gICAgICAgIDxSb3V0ZXJMaW5rXG4gICAgICAgICAgdi1pZj1cInRhYiA9PT0gJ3Jlc2VydmF0aW9ucydcIlxuICAgICAgICAgIDp0bz1cImAvaW52ZW50b3J5L3Jlc2VydmF0aW9ucy8ke3Jvdy5pZH1gXCJcbiAgICAgICAgPlxuICAgICAgICAgIHt7IHJvdy5pZCB9fVxuICAgICAgICA8L1JvdXRlckxpbms+PFJvdXRlckxpbmtcbiAgICAgICAgICB2LWVsc2UtaWY9XCJ0YWIgPT09ICdvYnNlcnZhdGlvbnMnXCJcbiAgICAgICAgICA6dG89XCJgL2ludmVudG9yeS9vYnNlcnZhdGlvbnMvJHtyb3cuaWR9YFwiXG4gICAgICAgID5cbiAgICAgICAgICB7eyByb3cuaWQgfX1cbiAgICAgICAgPC9Sb3V0ZXJMaW5rPjxSb3V0ZXJMaW5rXG4gICAgICAgICAgdi1lbHNlLWlmPVwidGFiID09PSAnbW92ZW1lbnRzJ1wiXG4gICAgICAgICAgOnRvPVwiYC9pbnZlbnRvcnkvb3BlcmF0aW9ucy8ke3Jvdy5vcGVyYXRpb25JZH1gXCJcbiAgICAgICAgPlxuICAgICAgICAgIHt7IHJvdy5pZCB9fVxuICAgICAgICA8L1JvdXRlckxpbms+PHNwYW4gdi1lbHNlPnt7IHJvdy5pZCB9fTwvc3Bhbj5cbiAgICAgIDwvdGVtcGxhdGU+XG4gICAgICA8dGVtcGxhdGUgI2FjdGlvbnM9XCJ7IHJvdyB9XCI+XG4gICAgICAgIDxSb3V0ZXJMaW5rXG4gICAgICAgICAgdi1pZj1cInRhYiA9PT0gJ3Jlc2VydmF0aW9ucydcIlxuICAgICAgICAgIGNsYXNzPVwiYnV0dG9uIGJ1dHRvbi0tcXVpZXQgYnV0dG9uLS1jb21wYWN0XCJcbiAgICAgICAgICA6dG89XCJgL2ludmVudG9yeS9yZXNlcnZhdGlvbnMvJHtyb3cuaWR9YFwiXG4gICAgICAgID5cbiAgICAgICAgICDmn6XnnIvpooTnlZlcbiAgICAgICAgPC9Sb3V0ZXJMaW5rPjxSb3V0ZXJMaW5rXG4gICAgICAgICAgdi1lbHNlLWlmPVwidGFiID09PSAnb2JzZXJ2YXRpb25zJ1wiXG4gICAgICAgICAgY2xhc3M9XCJidXR0b24gYnV0dG9uLS1xdWlldCBidXR0b24tLWNvbXBhY3RcIlxuICAgICAgICAgIDp0bz1cImAvaW52ZW50b3J5L29ic2VydmF0aW9ucy8ke3Jvdy5pZH1gXCJcbiAgICAgICAgPlxuICAgICAgICAgIOafpeeci+inguWvn1xuICAgICAgICA8L1JvdXRlckxpbms+PFJvdXRlckxpbmtcbiAgICAgICAgICB2LWVsc2UtaWY9XCJ0YWIgPT09ICdtb3ZlbWVudHMnXCJcbiAgICAgICAgICBjbGFzcz1cImJ1dHRvbiBidXR0b24tLXF1aWV0IGJ1dHRvbi0tY29tcGFjdFwiXG4gICAgICAgICAgOnRvPVwiYC9pbnZlbnRvcnkvb3BlcmF0aW9ucy8ke3Jvdy5vcGVyYXRpb25JZH1gXCJcbiAgICAgICAgPlxuICAgICAgICAgIOafpeeci+aTjeS9nFxuICAgICAgICA8L1JvdXRlckxpbms+XG4gICAgICA8L3RlbXBsYXRlPlxuICAgIDwvRGF0YVRhYmxlPlxuICAgIDxuYXZcbiAgICAgIHYtaWY9XCJzdGF0ZSA9PT0gJ3JlYWR5J1wiXG4gICAgICBjbGFzcz1cImN1cnNvci1wYWdlclwiXG4gICAgICBhcmlhLWxhYmVsPVwi5bqT5a2Y5YiX6KGo5YiG6aG1XCJcbiAgICA+XG4gICAgICA8YnV0dG9uXG4gICAgICAgIGNsYXNzPVwiYnV0dG9uIGJ1dHRvbi0tcXVpZXRcIlxuICAgICAgICB0eXBlPVwiYnV0dG9uXCJcbiAgICAgICAgZGlzYWJsZWRcbiAgICAgID5cbiAgICAgICAg5LiK5LiA6aG1XG4gICAgICA8L2J1dHRvbj48YnV0dG9uXG4gICAgICAgIGNsYXNzPVwiYnV0dG9uIGJ1dHRvbi0tcXVpZXRcIlxuICAgICAgICB0eXBlPVwiYnV0dG9uXCJcbiAgICAgICAgOmRpc2FibGVkPVwiIWludmVudG9yeVF1ZXJ5LmRhdGEudmFsdWU/LnBhZ2UubmV4dEN1cnNvclwiXG4gICAgICAgIEBjbGljaz1cIm5leHRQYWdlXCJcbiAgICAgID5cbiAgICAgICAg5LiL5LiA6aG1XG4gICAgICA8L2J1dHRvbj5cbiAgICA8L25hdj5cbiAgPC9kaXY+XG48L3RlbXBsYXRlPlxuIl0sImZpbGUiOiIvaG9tZS9kb25nbGk5MTEvbXVsdGljYV93b3Jrc3BhY2VzL2pveWhvLTFhMzkwMTdiZjA2Zi9qb3loby0zNS00OWJiOGYyMTkwMWIvd29ya3RyZWUvYXBwcy93ZWIvc3JjL3BhZ2VzL0ludmVudG9yeVBhZ2UudnVlIn0=