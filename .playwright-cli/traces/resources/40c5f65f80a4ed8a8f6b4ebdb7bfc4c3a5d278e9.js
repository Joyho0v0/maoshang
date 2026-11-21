import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/pages/InventoryPage.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { computed, inject, ref } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { useQuery } from "/node_modules/.vite/deps/@tanstack_vue-query.js?v=4e42ef50";
import { RouterLink, useRoute, useRouter } from "/node_modules/.vite/deps/vue-router.js?v=4e42ef50";
import { INVENTORY_API_KEY, requireInventoryApi } from "/src/core/inventory-api.ts";
import { inventoryListQueryKey } from "/src/core/v2-cache.ts";
import { toDomainApiError } from "/src/core/domain-api.ts";
import { asDecimalString } from "/src/core/formatters.ts";
import { formatDateTime } from "/src/core/formatters.ts";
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
    const belowThreshold = computed(() => routeString(route.query["filter[belowThreshold]"]));
    const movementOperationId = computed(() => routeString(route.query["filter[operationId]"]));
    const movementReservationId = computed(() => routeString(route.query["filter[reservationId]"]));
    const movementType = computed(() => routeString(route.query["filter[movementType]"]));
    const reservationOrderId = computed(() => routeString(route.query["filter[orderId]"]));
    const reservationPaymentId = computed(() => routeString(route.query["filter[paymentId]"]));
    const cursor = computed(() => routeString(route.query.cursor));
    const sort = computed(() => routeString(route.query.sort));
    const pageSize = computed(() => routeString(route.query["page[size]"]) ?? "20");
    const cursorHistory = ref([]);
    const options = computed(() => ({
      ...skuId.value ? { skuId: skuId.value } : {},
      ...tab.value !== "observations" && locationId.value ? { locationId: locationId.value } : {},
      ...tab.value === "balances" && belowThreshold.value ? { belowThreshold: belowThreshold.value } : {},
      ...tab.value === "reservations" && status.value ? { status: status.value } : {},
      ...tab.value === "reservations" && reservationOrderId.value ? { orderId: reservationOrderId.value } : {},
      ...tab.value === "reservations" && reservationPaymentId.value ? { paymentId: reservationPaymentId.value } : {},
      ...tab.value === "movements" && movementOperationId.value ? { operationId: movementOperationId.value } : {},
      ...tab.value === "movements" && movementReservationId.value ? { reservationId: movementReservationId.value } : {},
      ...tab.value === "movements" && movementType.value ? { movementType: movementType.value } : {},
      ...tab.value === "observations" && availabilityStatus.value ? { availabilityStatus: availabilityStatus.value } : {},
      ...sort.value ? { sort: sort.value } : {},
      ...cursor.value ? { cursor: cursor.value } : {},
      pageSize: Number(pageSize.value)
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
      if (next) {
        if (cursor.value) cursorHistory.value.push(cursor.value);
        changeQuery({ cursor: next });
      }
    }
    function previousPage() {
      const previous = cursorHistory.value.pop();
      changeQuery({ cursor: previous });
    }
    function resetCursor() {
      cursorHistory.value = [];
      if (cursor.value) changeQuery({ cursor: void 0 });
    }
    function onTabKeydown(event) {
      const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
      if (!keys.includes(event.key)) return;
      event.preventDefault();
      const index = tabs.findIndex((item) => item.key === tab.value);
      const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
      const next = tabs[nextIndex];
      if (next === void 0) return;
      void router.replace({ path: "/inventory", query: { tab: next.key } }).then(() => globalThis.document.getElementById(`inventory-tab-${next.key}`)?.focus());
    }
    function quantity(value, unit = "\u4EF6") {
      return typeof value === "string" ? `${asDecimalString(value)} ${String(unit)}` : "\u2014";
    }
    function problemMessage(error) {
      return toDomainApiError(error).problem.title;
    }
    const __returned__ = { api, route, router, tabs, tab, skuId, locationId, status, availabilityStatus, belowThreshold, movementOperationId, movementReservationId, movementType, reservationOrderId, reservationPaymentId, cursor, sort, pageSize, cursorHistory, options, inventoryQuery, state, copy, rows, columns, can, changeQuery, selectTab, retry, nextPage, previousPage, resetCursor, onTabKeydown, quantity, problemMessage, get RouterLink() {
      return RouterLink;
    }, get asDecimalString() {
      return asDecimalString;
    }, get formatDateTime() {
      return formatDateTime;
    }, DataTable, PageState, QuantityText, get problemRequestId() {
      return problemRequestId;
    } };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
import { createElementVNode as _createElementVNode, createTextVNode as _createTextVNode, withCtx as _withCtx, openBlock as _openBlock, createBlock as _createBlock, createCommentVNode as _createCommentVNode, renderList as _renderList, Fragment as _Fragment, createElementBlock as _createElementBlock, toDisplayString as _toDisplayString, normalizeClass as _normalizeClass, createStaticVNode as _createStaticVNode } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
const _hoisted_1 = { class: "page domain-page inventory-page" };
const _hoisted_2 = { class: "page-intro domain-page__intro" };
const _hoisted_3 = { class: "page-actions" };
const _hoisted_4 = ["id", "aria-selected", "aria-controls", "tabindex", "onClick"];
const _hoisted_5 = {
  class: "list-toolbar",
  "aria-label": "\u5E93\u5B58\u5217\u8868\u7B5B\u9009"
};
const _hoisted_6 = ["value"];
const _hoisted_7 = {
  key: 0,
  for: "inventory-below-threshold"
};
const _hoisted_8 = ["value"];
const _hoisted_9 = {
  key: 2,
  for: "inventory-location"
};
const _hoisted_10 = ["value"];
const _hoisted_11 = ["value"];
const _hoisted_12 = ["value"];
const _hoisted_13 = ["value"];
const _hoisted_14 = {
  key: 5,
  for: "inventory-status"
};
const _hoisted_15 = ["value"];
const _hoisted_16 = ["value"];
const _hoisted_17 = ["value"];
const _hoisted_18 = {
  key: 8,
  for: "inventory-availability"
};
const _hoisted_19 = ["value"];
const _hoisted_20 = ["value"];
const _hoisted_21 = ["value"];
const _hoisted_22 = ["id", "aria-labelledby"];
const _hoisted_23 = {
  key: 0,
  class: "scope-notice",
  role: "status"
};
const _hoisted_24 = { key: 1 };
const _hoisted_25 = { key: 3 };
const _hoisted_26 = {
  key: 0,
  class: "cursor-pager",
  "aria-label": "\u5E93\u5B58\u5217\u8868\u5206\u9875"
};
const _hoisted_27 = ["disabled"];
const _hoisted_28 = ["disabled"];
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return _openBlock(), _createElementBlock("div", _hoisted_1, [
    _createElementVNode("section", _hoisted_2, [
      _cache[14] || (_cache[14] = _createElementVNode(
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
          default: _withCtx(() => [..._cache[12] || (_cache[12] = [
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
          default: _withCtx(() => [..._cache[13] || (_cache[13] = [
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
    _createElementVNode(
      "div",
      {
        class: "segment-tabs",
        role: "tablist",
        "aria-label": "\u5E93\u5B58\u8D44\u6E90\u7C7B\u578B",
        onKeydown: $setup.onTabKeydown
      },
      [
        (_openBlock(), _createElementBlock(
          _Fragment,
          null,
          _renderList($setup.tabs, (item) => {
            return _createElementVNode("button", {
              id: `inventory-tab-${item.key}`,
              key: item.key,
              type: "button",
              role: "tab",
              "aria-selected": $setup.tab === item.key,
              "aria-controls": `inventory-panel-${item.key}`,
              tabindex: $setup.tab === item.key ? 0 : -1,
              class: _normalizeClass({ "is-active": $setup.tab === item.key }),
              onClick: ($event) => $setup.selectTab(item.key)
            }, _toDisplayString(item.label), 11, _hoisted_4);
          }),
          64
          /* STABLE_FRAGMENT */
        ))
      ],
      32
      /* NEED_HYDRATION */
    ),
    _createElementVNode("section", _hoisted_5, [
      _cache[26] || (_cache[26] = _createElementVNode(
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
      }, null, 40, _hoisted_6),
      $setup.tab === "balances" ? (_openBlock(), _createElementBlock("label", _hoisted_7, "\u4F4E\u4E8E\u9608\u503C")) : _createCommentVNode("v-if", true),
      $setup.tab === "balances" ? (_openBlock(), _createElementBlock("select", {
        key: 1,
        id: "inventory-below-threshold",
        value: $setup.belowThreshold ?? "",
        onChange: _cache[1] || (_cache[1] = ($event) => $setup.changeQuery({ "filter[belowThreshold]": $event.target.value, cursor: void 0 }))
      }, [..._cache[15] || (_cache[15] = [
        _createElementVNode(
          "option",
          { value: "" },
          " \u5168\u90E8 ",
          -1
          /* CACHED */
        ),
        _createElementVNode(
          "option",
          { value: "true" },
          " \u662F ",
          -1
          /* CACHED */
        ),
        _createElementVNode(
          "option",
          { value: "false" },
          " \u5426 ",
          -1
          /* CACHED */
        )
      ])], 40, _hoisted_8)) : _createCommentVNode("v-if", true),
      $setup.tab !== "observations" ? (_openBlock(), _createElementBlock("label", _hoisted_9, "\u5730\u70B9")) : _createCommentVNode("v-if", true),
      $setup.tab !== "observations" ? (_openBlock(), _createElementBlock("input", {
        key: 3,
        id: "inventory-location",
        class: "filter-input",
        value: $setup.locationId ?? "",
        placeholder: "UUID",
        onChange: _cache[2] || (_cache[2] = ($event) => $setup.changeQuery({ "filter[locationId]": $event.target.value, cursor: void 0 }))
      }, null, 40, _hoisted_10)) : _createCommentVNode("v-if", true),
      $setup.tab === "movements" ? (_openBlock(), _createElementBlock(
        _Fragment,
        { key: 4 },
        [
          _cache[17] || (_cache[17] = _createElementVNode(
            "label",
            { for: "inventory-operation-filter" },
            "\u64CD\u4F5C UUID",
            -1
            /* CACHED */
          )),
          _createElementVNode("input", {
            id: "inventory-operation-filter",
            value: $setup.movementOperationId ?? "",
            onChange: _cache[3] || (_cache[3] = ($event) => $setup.changeQuery({ "filter[operationId]": $event.target.value, cursor: void 0 }))
          }, null, 40, _hoisted_11),
          _cache[18] || (_cache[18] = _createElementVNode(
            "label",
            { for: "inventory-reservation-filter" },
            "\u9884\u7559 UUID",
            -1
            /* CACHED */
          )),
          _createElementVNode("input", {
            id: "inventory-reservation-filter",
            value: $setup.movementReservationId ?? "",
            onChange: _cache[4] || (_cache[4] = ($event) => $setup.changeQuery({ "filter[reservationId]": $event.target.value, cursor: void 0 }))
          }, null, 40, _hoisted_12),
          _cache[19] || (_cache[19] = _createElementVNode(
            "label",
            { for: "inventory-movement-type" },
            "\u6D41\u6C34\u7C7B\u578B",
            -1
            /* CACHED */
          )),
          _createElementVNode("select", {
            id: "inventory-movement-type",
            value: $setup.movementType ?? "",
            onChange: _cache[5] || (_cache[5] = ($event) => $setup.changeQuery({ "filter[movementType]": $event.target.value, cursor: void 0 }))
          }, [..._cache[16] || (_cache[16] = [
            _createStaticVNode('<option value=""> \u5168\u90E8 </option><option value="RECEIPT"> \u5165\u5E93 </option><option value="ISSUE"> \u51FA\u5E93 </option><option value="ADJUSTMENT"> \u8C03\u6574 </option><option value="RESERVATION"> \u9884\u7559 </option><option value="RELEASE"> \u91CA\u653E </option><option value="REVERSAL"> \u51B2\u9500 </option>', 7)
          ])], 40, _hoisted_13)
        ],
        64
        /* STABLE_FRAGMENT */
      )) : _createCommentVNode("v-if", true),
      $setup.tab === "reservations" ? (_openBlock(), _createElementBlock("label", _hoisted_14, "\u72B6\u6001")) : _createCommentVNode("v-if", true),
      $setup.tab === "reservations" ? (_openBlock(), _createElementBlock("select", {
        key: 6,
        id: "inventory-status",
        value: $setup.status ?? "",
        onChange: _cache[6] || (_cache[6] = ($event) => $setup.changeQuery({ "filter[status]": $event.target.value, cursor: void 0 }))
      }, [..._cache[20] || (_cache[20] = [
        _createStaticVNode('<option value=""> \u5168\u90E8\u72B6\u6001 </option><option value="ACTIVE"> \u6709\u6548 </option><option value="PARTIALLY_CONSUMED"> \u90E8\u5206\u6D88\u8017 </option><option value="CONSUMED"> \u5DF2\u6D88\u8017 </option><option value="RELEASED"> \u5DF2\u91CA\u653E </option><option value="EXPIRED"> \u5DF2\u8FC7\u671F </option>', 6)
      ])], 40, _hoisted_15)) : _createCommentVNode("v-if", true),
      $setup.tab === "reservations" ? (_openBlock(), _createElementBlock(
        _Fragment,
        { key: 7 },
        [
          _cache[21] || (_cache[21] = _createElementVNode(
            "label",
            { for: "inventory-order-filter" },
            "\u8BA2\u5355 UUID",
            -1
            /* CACHED */
          )),
          _createElementVNode("input", {
            id: "inventory-order-filter",
            value: $setup.reservationOrderId ?? "",
            onChange: _cache[7] || (_cache[7] = ($event) => $setup.changeQuery({ "filter[orderId]": $event.target.value, cursor: void 0 }))
          }, null, 40, _hoisted_16),
          _cache[22] || (_cache[22] = _createElementVNode(
            "label",
            { for: "inventory-payment-filter" },
            "\u6536\u6B3E UUID",
            -1
            /* CACHED */
          )),
          _createElementVNode("input", {
            id: "inventory-payment-filter",
            value: $setup.reservationPaymentId ?? "",
            onChange: _cache[8] || (_cache[8] = ($event) => $setup.changeQuery({ "filter[paymentId]": $event.target.value, cursor: void 0 }))
          }, null, 40, _hoisted_17)
        ],
        64
        /* STABLE_FRAGMENT */
      )) : _createCommentVNode("v-if", true),
      $setup.tab === "observations" ? (_openBlock(), _createElementBlock("label", _hoisted_18, "\u53EF\u7528\u6027")) : _createCommentVNode("v-if", true),
      $setup.tab === "observations" ? (_openBlock(), _createElementBlock("select", {
        key: 9,
        id: "inventory-availability",
        value: $setup.availabilityStatus ?? "",
        onChange: _cache[9] || (_cache[9] = ($event) => $setup.changeQuery({ "filter[availabilityStatus]": $event.target.value, cursor: void 0 }))
      }, [..._cache[23] || (_cache[23] = [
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
      ])], 40, _hoisted_19)) : _createCommentVNode("v-if", true),
      _cache[27] || (_cache[27] = _createElementVNode(
        "label",
        { for: "inventory-sort" },
        "\u6392\u5E8F",
        -1
        /* CACHED */
      )),
      _createElementVNode("select", {
        id: "inventory-sort",
        value: $setup.sort ?? "",
        onChange: _cache[10] || (_cache[10] = ($event) => $setup.changeQuery({ sort: $event.target.value, cursor: void 0 }))
      }, [..._cache[24] || (_cache[24] = [
        _createStaticVNode('<option value=""> \u9ED8\u8BA4 </option><option value="-updatedAt,-id"> \u6700\u65B0\u66F4\u65B0 </option><option value="updatedAt,id"> \u6700\u65E9\u66F4\u65B0 </option><option value="-occurredAt,-id"> \u6700\u65B0\u53D1\u751F </option><option value="occurredAt,id"> \u6700\u65E9\u53D1\u751F </option>', 5)
      ])], 40, _hoisted_20),
      _cache[28] || (_cache[28] = _createElementVNode(
        "label",
        { for: "inventory-page-size" },
        "\u6BCF\u9875",
        -1
        /* CACHED */
      )),
      _createElementVNode("select", {
        id: "inventory-page-size",
        value: $setup.pageSize,
        onChange: _cache[11] || (_cache[11] = ($event) => $setup.changeQuery({ "page[size]": $event.target.value, cursor: void 0 }))
      }, [..._cache[25] || (_cache[25] = [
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
      ])], 40, _hoisted_21),
      $setup.cursor ? (_openBlock(), _createElementBlock("button", {
        key: 10,
        class: "button button--quiet button--compact",
        type: "button",
        onClick: $setup.resetCursor
      }, " \u56DE\u5230\u7B2C\u4E00\u9875 ")) : _createCommentVNode("v-if", true)
    ]),
    _createElementVNode("section", {
      id: `inventory-panel-${$setup.tab}`,
      role: "tabpanel",
      "aria-labelledby": `inventory-tab-${$setup.tab}`,
      tabindex: "0"
    }, [
      $setup.inventoryQuery.error.value ? (_openBlock(), _createElementBlock(
        "p",
        _hoisted_23,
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
            _hoisted_24,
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
        "cell-occurredAt": _withCtx(({ row }) => [
          _createTextVNode(
            _toDisplayString(typeof row.occurredAt === "string" ? $setup.formatDateTime(row.occurredAt) : "\u2014"),
            1
            /* TEXT */
          )
        ]),
        "cell-updatedAt": _withCtx(({ row }) => [
          _createTextVNode(
            _toDisplayString(typeof row.updatedAt === "string" ? $setup.formatDateTime(row.updatedAt) : "\u2014"),
            1
            /* TEXT */
          )
        ]),
        "cell-observedAt": _withCtx(({ row }) => [
          _createTextVNode(
            _toDisplayString(typeof row.observedAt === "string" ? $setup.formatDateTime(row.observedAt) : "\u2014"),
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
            _hoisted_25,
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
            default: _withCtx(() => [..._cache[29] || (_cache[29] = [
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
            default: _withCtx(() => [..._cache[30] || (_cache[30] = [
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
            default: _withCtx(() => [..._cache[31] || (_cache[31] = [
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
      }, 8, ["rows", "columns", "aria-label", "state"]))
    ], 8, _hoisted_22),
    $setup.state === "ready" ? (_openBlock(), _createElementBlock("nav", _hoisted_26, [
      _createElementVNode("button", {
        class: "button button--quiet",
        type: "button",
        disabled: $setup.cursorHistory.length === 0,
        onClick: $setup.previousPage
      }, " \u4E0A\u4E00\u9875 ", 8, _hoisted_27),
      _createElementVNode("button", {
        class: "button button--quiet",
        type: "button",
        disabled: !$setup.inventoryQuery.data.value?.page.nextCursor,
        onClick: $setup.nextPage
      }, " \u4E0B\u4E00\u9875 ", 8, _hoisted_28)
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-d68c98f7a405/worktree/apps/web/src/pages/InventoryPage.vue"]]);

//# sourceMappingURL=data:application/json;base64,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QUFBQSxRQUNOLE1BQUs7QUFBQSxRQUNKLFVBQVUscUJBQWMsV0FBTTtBQUFBLFFBQzlCLFNBQU87QUFBQSxTQUNULHdCQUVEO0FBQUEsTUFBUyxvQkFPQTtBQUFBLFFBTlAsT0FBTTtBQUFBLFFBQ04sTUFBSztBQUFBLFFBQ0osVUFBUSxDQUFHLHNCQUFlLEtBQUssT0FBTyxLQUFLO0FBQUEsUUFDM0MsU0FBTztBQUFBLFNBQ1Qsd0JBRUQ7QUFBQSIsIm5hbWVzIjpbXSwiaWdub3JlTGlzdCI6W10sInNvdXJjZXMiOlsiSW52ZW50b3J5UGFnZS52dWUiXSwic291cmNlc0NvbnRlbnQiOlsiPHNjcmlwdCBzZXR1cCBsYW5nPVwidHNcIj5cbmltcG9ydCB7IGNvbXB1dGVkLCBpbmplY3QsIHJlZiB9IGZyb20gJ3Z1ZSc7XG5pbXBvcnQgeyB1c2VRdWVyeSB9IGZyb20gJ0B0YW5zdGFjay92dWUtcXVlcnknO1xuaW1wb3J0IHsgUm91dGVyTGluaywgdXNlUm91dGUsIHVzZVJvdXRlciB9IGZyb20gJ3Z1ZS1yb3V0ZXInO1xuXG5pbXBvcnQgeyBJTlZFTlRPUllfQVBJX0tFWSwgcmVxdWlyZUludmVudG9yeUFwaSwgdHlwZSBJbnZlbnRvcnlCYWxhbmNlUGFnZSwgdHlwZSBJbnZlbnRvcnlNb3ZlbWVudFBhZ2UsIHR5cGUgSW52ZW50b3J5T2JzZXJ2YXRpb25QYWdlLCB0eXBlIEludmVudG9yeVJlc2VydmF0aW9uUGFnZSwgdHlwZSBWMkxpc3RPcHRpb25zIH0gZnJvbSAnLi4vY29yZS9pbnZlbnRvcnktYXBpJztcbmltcG9ydCB7IGludmVudG9yeUxpc3RRdWVyeUtleSwgdHlwZSBJbnZlbnRvcnlMaXN0VGFiIH0gZnJvbSAnLi4vY29yZS92Mi1jYWNoZSc7XG5pbXBvcnQgeyB0b0RvbWFpbkFwaUVycm9yIH0gZnJvbSAnLi4vY29yZS9kb21haW4tYXBpJztcbmltcG9ydCB7IGFzRGVjaW1hbFN0cmluZyB9IGZyb20gJy4uL2NvcmUvZm9ybWF0dGVycyc7XG5pbXBvcnQgeyBmb3JtYXREYXRlVGltZSB9IGZyb20gJy4uL2NvcmUvZm9ybWF0dGVycyc7XG5pbXBvcnQgRGF0YVRhYmxlIGZyb20gJy4uL3VpL0RhdGFUYWJsZS52dWUnO1xuaW1wb3J0IFBhZ2VTdGF0ZSBmcm9tICcuLi91aS9QYWdlU3RhdGUudnVlJztcbmltcG9ydCBRdWFudGl0eVRleHQgZnJvbSAnLi4vdWkvUXVhbnRpdHlUZXh0LnZ1ZSc7XG5pbXBvcnQgeyBsaXN0U3RhdGUsIHBhZ2VTdGF0ZU1lc3NhZ2UsIHByb2JsZW1SZXF1ZXN0SWQsIHJvdXRlU3RyaW5nIH0gZnJvbSAnLi9kb21haW4tcGFnZS1oZWxwZXJzJztcblxuY29uc3QgYXBpID0gcmVxdWlyZUludmVudG9yeUFwaShpbmplY3QoSU5WRU5UT1JZX0FQSV9LRVkpKTtcbmNvbnN0IHJvdXRlID0gdXNlUm91dGUoKTtcbmNvbnN0IHJvdXRlciA9IHVzZVJvdXRlcigpO1xuY29uc3QgdGFiczogcmVhZG9ubHkgeyBrZXk6IEludmVudG9yeUxpc3RUYWI7IGxhYmVsOiBzdHJpbmcgfVtdID0gW1xuICB7IGtleTogJ2JhbGFuY2VzJywgbGFiZWw6ICfkvZnpop0nIH0sIHsga2V5OiAnbW92ZW1lbnRzJywgbGFiZWw6ICfmtYHmsLQnIH0sIHsga2V5OiAncmVzZXJ2YXRpb25zJywgbGFiZWw6ICfpooTnlZknIH0sIHsga2V5OiAnb2JzZXJ2YXRpb25zJywgbGFiZWw6ICfop4Llr58nIH0sXG5dO1xuY29uc3QgdGFiID0gY29tcHV0ZWQ8SW52ZW50b3J5TGlzdFRhYj4oKCkgPT4ge1xuICBjb25zdCB2YWx1ZSA9IHJvdXRlLnF1ZXJ5LnRhYjtcbiAgcmV0dXJuIHZhbHVlID09PSAnbW92ZW1lbnRzJyB8fCB2YWx1ZSA9PT0gJ3Jlc2VydmF0aW9ucycgfHwgdmFsdWUgPT09ICdvYnNlcnZhdGlvbnMnID8gdmFsdWUgOiAnYmFsYW5jZXMnO1xufSk7XG5jb25zdCBza3VJZCA9IGNvbXB1dGVkKCgpID0+IHJvdXRlU3RyaW5nKHJvdXRlLnF1ZXJ5WydmaWx0ZXJbc2t1SWRdJ10pKTtcbmNvbnN0IGxvY2F0aW9uSWQgPSBjb21wdXRlZCgoKSA9PiByb3V0ZVN0cmluZyhyb3V0ZS5xdWVyeVsnZmlsdGVyW2xvY2F0aW9uSWRdJ10pKTtcbmNvbnN0IHN0YXR1cyA9IGNvbXB1dGVkKCgpID0+IHJvdXRlU3RyaW5nKHJvdXRlLnF1ZXJ5WydmaWx0ZXJbc3RhdHVzXSddKSk7XG5jb25zdCBhdmFpbGFiaWxpdHlTdGF0dXMgPSBjb21wdXRlZCgoKSA9PiByb3V0ZVN0cmluZyhyb3V0ZS5xdWVyeVsnZmlsdGVyW2F2YWlsYWJpbGl0eVN0YXR1c10nXSkpO1xuY29uc3QgYmVsb3dUaHJlc2hvbGQgPSBjb21wdXRlZCgoKSA9PiByb3V0ZVN0cmluZyhyb3V0ZS5xdWVyeVsnZmlsdGVyW2JlbG93VGhyZXNob2xkXSddKSk7XG5jb25zdCBtb3ZlbWVudE9wZXJhdGlvbklkID0gY29tcHV0ZWQoKCkgPT4gcm91dGVTdHJpbmcocm91dGUucXVlcnlbJ2ZpbHRlcltvcGVyYXRpb25JZF0nXSkpO1xuY29uc3QgbW92ZW1lbnRSZXNlcnZhdGlvbklkID0gY29tcHV0ZWQoKCkgPT4gcm91dGVTdHJpbmcocm91dGUucXVlcnlbJ2ZpbHRlcltyZXNlcnZhdGlvbklkXSddKSk7XG5jb25zdCBtb3ZlbWVudFR5cGUgPSBjb21wdXRlZCgoKSA9PiByb3V0ZVN0cmluZyhyb3V0ZS5xdWVyeVsnZmlsdGVyW21vdmVtZW50VHlwZV0nXSkpO1xuY29uc3QgcmVzZXJ2YXRpb25PcmRlcklkID0gY29tcHV0ZWQoKCkgPT4gcm91dGVTdHJpbmcocm91dGUucXVlcnlbJ2ZpbHRlcltvcmRlcklkXSddKSk7XG5jb25zdCByZXNlcnZhdGlvblBheW1lbnRJZCA9IGNvbXB1dGVkKCgpID0+IHJvdXRlU3RyaW5nKHJvdXRlLnF1ZXJ5WydmaWx0ZXJbcGF5bWVudElkXSddKSk7XG5jb25zdCBjdXJzb3IgPSBjb21wdXRlZCgoKSA9PiByb3V0ZVN0cmluZyhyb3V0ZS5xdWVyeS5jdXJzb3IpKTtcbmNvbnN0IHNvcnQgPSBjb21wdXRlZCgoKSA9PiByb3V0ZVN0cmluZyhyb3V0ZS5xdWVyeS5zb3J0KSk7XG5jb25zdCBwYWdlU2l6ZSA9IGNvbXB1dGVkKCgpID0+IHJvdXRlU3RyaW5nKHJvdXRlLnF1ZXJ5WydwYWdlW3NpemVdJ10pID8/ICcyMCcpO1xuY29uc3QgY3Vyc29ySGlzdG9yeSA9IHJlZjxzdHJpbmdbXT4oW10pO1xuY29uc3Qgb3B0aW9ucyA9IGNvbXB1dGVkPFYyTGlzdE9wdGlvbnM+KCgpID0+ICh7XG4gIC4uLihza3VJZC52YWx1ZSA/IHsgc2t1SWQ6IHNrdUlkLnZhbHVlIH0gOiB7fSksXG4gIC4uLih0YWIudmFsdWUgIT09ICdvYnNlcnZhdGlvbnMnICYmIGxvY2F0aW9uSWQudmFsdWUgPyB7IGxvY2F0aW9uSWQ6IGxvY2F0aW9uSWQudmFsdWUgfSA6IHt9KSxcbiAgLi4uKHRhYi52YWx1ZSA9PT0gJ2JhbGFuY2VzJyAmJiBiZWxvd1RocmVzaG9sZC52YWx1ZSA/IHsgYmVsb3dUaHJlc2hvbGQ6IGJlbG93VGhyZXNob2xkLnZhbHVlIH0gOiB7fSksXG4gIC4uLih0YWIudmFsdWUgPT09ICdyZXNlcnZhdGlvbnMnICYmIHN0YXR1cy52YWx1ZSA/IHsgc3RhdHVzOiBzdGF0dXMudmFsdWUgfSA6IHt9KSxcbiAgLi4uKHRhYi52YWx1ZSA9PT0gJ3Jlc2VydmF0aW9ucycgJiYgcmVzZXJ2YXRpb25PcmRlcklkLnZhbHVlID8geyBvcmRlcklkOiByZXNlcnZhdGlvbk9yZGVySWQudmFsdWUgfSA6IHt9KSxcbiAgLi4uKHRhYi52YWx1ZSA9PT0gJ3Jlc2VydmF0aW9ucycgJiYgcmVzZXJ2YXRpb25QYXltZW50SWQudmFsdWUgPyB7IHBheW1lbnRJZDogcmVzZXJ2YXRpb25QYXltZW50SWQudmFsdWUgfSA6IHt9KSxcbiAgLi4uKHRhYi52YWx1ZSA9PT0gJ21vdmVtZW50cycgJiYgbW92ZW1lbnRPcGVyYXRpb25JZC52YWx1ZSA/IHsgb3BlcmF0aW9uSWQ6IG1vdmVtZW50T3BlcmF0aW9uSWQudmFsdWUgfSA6IHt9KSxcbiAgLi4uKHRhYi52YWx1ZSA9PT0gJ21vdmVtZW50cycgJiYgbW92ZW1lbnRSZXNlcnZhdGlvbklkLnZhbHVlID8geyByZXNlcnZhdGlvbklkOiBtb3ZlbWVudFJlc2VydmF0aW9uSWQudmFsdWUgfSA6IHt9KSxcbiAgLi4uKHRhYi52YWx1ZSA9PT0gJ21vdmVtZW50cycgJiYgbW92ZW1lbnRUeXBlLnZhbHVlID8geyBtb3ZlbWVudFR5cGU6IG1vdmVtZW50VHlwZS52YWx1ZSB9IDoge30pLFxuICAuLi4odGFiLnZhbHVlID09PSAnb2JzZXJ2YXRpb25zJyAmJiBhdmFpbGFiaWxpdHlTdGF0dXMudmFsdWUgPyB7IGF2YWlsYWJpbGl0eVN0YXR1czogYXZhaWxhYmlsaXR5U3RhdHVzLnZhbHVlIH0gOiB7fSksXG4gIC4uLihzb3J0LnZhbHVlID8geyBzb3J0OiBzb3J0LnZhbHVlIH0gOiB7fSksXG4gIC4uLihjdXJzb3IudmFsdWUgPyB7IGN1cnNvcjogY3Vyc29yLnZhbHVlIH0gOiB7fSksXG4gIHBhZ2VTaXplOiBOdW1iZXIocGFnZVNpemUudmFsdWUpLFxufSkpO1xudHlwZSBJbnZlbnRvcnlQYWdlUmVzdWx0ID0gSW52ZW50b3J5QmFsYW5jZVBhZ2UgfCBJbnZlbnRvcnlNb3ZlbWVudFBhZ2UgfCBJbnZlbnRvcnlSZXNlcnZhdGlvblBhZ2UgfCBJbnZlbnRvcnlPYnNlcnZhdGlvblBhZ2U7XG5jb25zdCBpbnZlbnRvcnlRdWVyeSA9IHVzZVF1ZXJ5PEludmVudG9yeVBhZ2VSZXN1bHQ+KHtcbiAgcXVlcnlLZXk6IGNvbXB1dGVkKCgpID0+IGludmVudG9yeUxpc3RRdWVyeUtleSh0YWIudmFsdWUsIG9wdGlvbnMudmFsdWUpKSxcbiAgcXVlcnlGbjogKCkgPT4ge1xuICAgIGlmICh0YWIudmFsdWUgPT09ICdiYWxhbmNlcycpIHJldHVybiBhcGkubGlzdEJhbGFuY2VzKG9wdGlvbnMudmFsdWUpO1xuICAgIGlmICh0YWIudmFsdWUgPT09ICdtb3ZlbWVudHMnKSByZXR1cm4gYXBpLmxpc3RNb3ZlbWVudHMob3B0aW9ucy52YWx1ZSk7XG4gICAgaWYgKHRhYi52YWx1ZSA9PT0gJ3Jlc2VydmF0aW9ucycpIHJldHVybiBhcGkubGlzdFJlc2VydmF0aW9ucyhvcHRpb25zLnZhbHVlKTtcbiAgICByZXR1cm4gYXBpLmxpc3RPYnNlcnZhdGlvbnMob3B0aW9ucy52YWx1ZSk7XG4gIH0sXG59KTtcbmNvbnN0IHN0YXRlID0gY29tcHV0ZWQoKCkgPT4gbGlzdFN0YXRlKGludmVudG9yeVF1ZXJ5LmlzUGVuZGluZy52YWx1ZSwgaW52ZW50b3J5UXVlcnkuZGF0YS52YWx1ZT8uZGF0YS5sZW5ndGgsIGludmVudG9yeVF1ZXJ5LmVycm9yLnZhbHVlKSk7XG5jb25zdCBjb3B5ID0gY29tcHV0ZWQoKCkgPT4gcGFnZVN0YXRlTWVzc2FnZShzdGF0ZS52YWx1ZSkpO1xuY29uc3Qgcm93cyA9IGNvbXB1dGVkKCgpID0+IChpbnZlbnRvcnlRdWVyeS5kYXRhLnZhbHVlPy5kYXRhID8/IFtdKSBhcyByZWFkb25seSBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPltdKTtcbmNvbnN0IGNvbHVtbnMgPSBjb21wdXRlZCgoKSA9PiB0YWIudmFsdWUgPT09ICdiYWxhbmNlcydcbiAgPyBbeyBrZXk6ICdza3VJZCcsIGxhYmVsOiAnU0tVJyB9LCB7IGtleTogJ2xvY2F0aW9uSWQnLCBsYWJlbDogJ+WcsOeCuScgfSwgeyBrZXk6ICdvbkhhbmQnLCBsYWJlbDogJ+WcqOaJiycgfSwgeyBrZXk6ICdyZXNlcnZlZCcsIGxhYmVsOiAn5bey6aKE55WZJyB9LCB7IGtleTogJ2F2YWlsYWJsZScsIGxhYmVsOiAn5Y+v55SoJyB9XVxuICA6IHRhYi52YWx1ZSA9PT0gJ21vdmVtZW50cydcbiAgICA/IFt7IGtleTogJ21vdmVtZW50VHlwZScsIGxhYmVsOiAn57G75Z6LJyB9LCB7IGtleTogJ3NrdUlkJywgbGFiZWw6ICdTS1UnIH0sIHsga2V5OiAncXVhbnRpdHknLCBsYWJlbDogJ+aVsOmHjycgfSwgeyBrZXk6ICdvbkhhbmREZWx0YScsIGxhYmVsOiAn5Zyo5omL5Y+Y5YyWJyB9LCB7IGtleTogJ29jY3VycmVkQXQnLCBsYWJlbDogJ+WPkeeUn+aXtumXtCcgfV1cbiAgICA6IHRhYi52YWx1ZSA9PT0gJ3Jlc2VydmF0aW9ucydcbiAgICAgID8gW3sga2V5OiAnaWQnLCBsYWJlbDogJ+mihOeVmSBJRCcgfSwgeyBrZXk6ICdvcmRlcklkJywgbGFiZWw6ICforqLljZUnIH0sIHsga2V5OiAnc3RhdHVzJywgbGFiZWw6ICfnirbmgIEnIH0sIHsga2V5OiAndXBkYXRlZEF0JywgbGFiZWw6ICfmm7TmlrDml7bpl7QnIH1dXG4gICAgICA6IFt7IGtleTogJ2lkJywgbGFiZWw6ICfop4Llr58gSUQnIH0sIHsga2V5OiAnc2t1SWQnLCBsYWJlbDogJ1NLVScgfSwgeyBrZXk6ICdhdmFpbGFiaWxpdHlTdGF0dXMnLCBsYWJlbDogJ+WPr+eUqOeKtuaAgScgfSwgeyBrZXk6ICdvYnNlcnZlZEF0JywgbGFiZWw6ICfop4Llr5/ml7bpl7QnIH1dKTtcblxuZnVuY3Rpb24gY2FuKGNhcGFiaWxpdHk6IHN0cmluZyk6IGJvb2xlYW4geyByZXR1cm4gYXBpLmNhcGFiaWxpdGllcyA9PT0gdW5kZWZpbmVkIHx8IGFwaS5jYXBhYmlsaXRpZXMuaW5jbHVkZXMoY2FwYWJpbGl0eSk7IH1cbmZ1bmN0aW9uIGNoYW5nZVF1ZXJ5KHZhbHVlczogUmVjb3JkPHN0cmluZywgc3RyaW5nIHwgdW5kZWZpbmVkPik6IHZvaWQge1xuICBjb25zdCBuZXh0ID0gT2JqZWN0LmZyb21FbnRyaWVzKE9iamVjdC5lbnRyaWVzKHsgLi4ucm91dGUucXVlcnksIHRhYjogdGFiLnZhbHVlLCAuLi52YWx1ZXMgfSkuZmlsdGVyKChbLCB2YWx1ZV0pID0+IHR5cGVvZiB2YWx1ZSA9PT0gJ3N0cmluZycgJiYgdmFsdWUubGVuZ3RoID4gMCkpO1xuICB2b2lkIHJvdXRlci5yZXBsYWNlKHsgcGF0aDogJy9pbnZlbnRvcnknLCBxdWVyeTogbmV4dCB9KTtcbn1cbmZ1bmN0aW9uIHNlbGVjdFRhYihuZXh0OiBJbnZlbnRvcnlMaXN0VGFiKTogdm9pZCB7XG4gIHZvaWQgcm91dGVyLnJlcGxhY2UoeyBwYXRoOiAnL2ludmVudG9yeScsIHF1ZXJ5OiB7IHRhYjogbmV4dCB9IH0pO1xufVxuZnVuY3Rpb24gcmV0cnkoKTogdm9pZCB7IHZvaWQgaW52ZW50b3J5UXVlcnkucmVmZXRjaCgpOyB9XG5mdW5jdGlvbiBuZXh0UGFnZSgpOiB2b2lkIHsgY29uc3QgbmV4dCA9IGludmVudG9yeVF1ZXJ5LmRhdGEudmFsdWU/LnBhZ2UubmV4dEN1cnNvcjsgaWYgKG5leHQpIHsgaWYgKGN1cnNvci52YWx1ZSkgY3Vyc29ySGlzdG9yeS52YWx1ZS5wdXNoKGN1cnNvci52YWx1ZSk7IGNoYW5nZVF1ZXJ5KHsgY3Vyc29yOiBuZXh0IH0pOyB9IH1cbmZ1bmN0aW9uIHByZXZpb3VzUGFnZSgpOiB2b2lkIHsgY29uc3QgcHJldmlvdXMgPSBjdXJzb3JIaXN0b3J5LnZhbHVlLnBvcCgpOyBjaGFuZ2VRdWVyeSh7IGN1cnNvcjogcHJldmlvdXMgfSk7IH1cbmZ1bmN0aW9uIHJlc2V0Q3Vyc29yKCk6IHZvaWQgeyBjdXJzb3JIaXN0b3J5LnZhbHVlID0gW107IGlmIChjdXJzb3IudmFsdWUpIGNoYW5nZVF1ZXJ5KHsgY3Vyc29yOiB1bmRlZmluZWQgfSk7IH1cbmZ1bmN0aW9uIG9uVGFiS2V5ZG93bihldmVudDogZ2xvYmFsVGhpcy5LZXlib2FyZEV2ZW50KTogdm9pZCB7XG4gIGNvbnN0IGtleXMgPSBbJ0Fycm93TGVmdCcsICdBcnJvd1JpZ2h0JywgJ0hvbWUnLCAnRW5kJ107XG4gIGlmICgha2V5cy5pbmNsdWRlcyhldmVudC5rZXkpKSByZXR1cm47XG4gIGV2ZW50LnByZXZlbnREZWZhdWx0KCk7XG4gIGNvbnN0IGluZGV4ID0gdGFicy5maW5kSW5kZXgoKGl0ZW0pID0+IGl0ZW0ua2V5ID09PSB0YWIudmFsdWUpO1xuICBjb25zdCBuZXh0SW5kZXggPSBldmVudC5rZXkgPT09ICdIb21lJyA/IDAgOiBldmVudC5rZXkgPT09ICdFbmQnID8gdGFicy5sZW5ndGggLSAxIDogKGluZGV4ICsgKGV2ZW50LmtleSA9PT0gJ0Fycm93UmlnaHQnID8gMSA6IC0xKSArIHRhYnMubGVuZ3RoKSAlIHRhYnMubGVuZ3RoO1xuICBjb25zdCBuZXh0ID0gdGFic1tuZXh0SW5kZXhdO1xuICBpZiAobmV4dCA9PT0gdW5kZWZpbmVkKSByZXR1cm47XG4gIHZvaWQgcm91dGVyLnJlcGxhY2UoeyBwYXRoOiAnL2ludmVudG9yeScsIHF1ZXJ5OiB7IHRhYjogbmV4dC5rZXkgfSB9KS50aGVuKCgpID0+IGdsb2JhbFRoaXMuZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoYGludmVudG9yeS10YWItJHtuZXh0LmtleX1gKT8uZm9jdXMoKSk7XG59XG5mdW5jdGlvbiBxdWFudGl0eSh2YWx1ZTogdW5rbm93biwgdW5pdDogdW5rbm93biA9ICfku7YnKTogc3RyaW5nIHsgcmV0dXJuIHR5cGVvZiB2YWx1ZSA9PT0gJ3N0cmluZycgPyBgJHthc0RlY2ltYWxTdHJpbmcodmFsdWUpfSAke1N0cmluZyh1bml0KX1gIDogJ+KAlCc7IH1cbmZ1bmN0aW9uIHByb2JsZW1NZXNzYWdlKGVycm9yOiB1bmtub3duKTogc3RyaW5nIHsgcmV0dXJuIHRvRG9tYWluQXBpRXJyb3IoZXJyb3IpLnByb2JsZW0udGl0bGU7IH1cbjwvc2NyaXB0PlxuXG48dGVtcGxhdGU+XG4gIDxkaXYgY2xhc3M9XCJwYWdlIGRvbWFpbi1wYWdlIGludmVudG9yeS1wYWdlXCI+XG4gICAgPHNlY3Rpb24gY2xhc3M9XCJwYWdlLWludHJvIGRvbWFpbi1wYWdlX19pbnRyb1wiPlxuICAgICAgPGRpdj5cbiAgICAgICAgPHAgY2xhc3M9XCJleWVicm93XCI+XG4gICAgICAgICAg5bqT5a2Y5LiO546w5Zy65LqL5a6eXG4gICAgICAgIDwvcD5cbiAgICAgICAgPGgxPuW6k+WtmDwvaDE+XG4gICAgICAgIDxwPuS9memineOAgea1geawtOOAgemihOeVmeWSjOeOsOWcuuinguWvn+WQhOiHquWvueW6lOWGu+e7kyB2MiBlbmRwb2ludO+8m+aVsOmHj+S/neaMgeWFreS9jeWwj+aVsOWtl+espuS4su+8jOS4jeS7juWuouaIt+err+aOqOeul+S4muWKoeS9memineOAgjwvcD5cbiAgICAgIDwvZGl2PlxuICAgICAgPGRpdiBjbGFzcz1cInBhZ2UtYWN0aW9uc1wiPlxuICAgICAgICA8Um91dGVyTGlua1xuICAgICAgICAgIHYtaWY9XCJjYW4oJ2ludmVudG9yeS5hZGp1c3QnKVwiXG4gICAgICAgICAgY2xhc3M9XCJidXR0b25cIlxuICAgICAgICAgIHRvPVwiL2ludmVudG9yeS9vcGVyYXRpb25zL25ldy9yZWNlaXB0XCJcbiAgICAgICAgPlxuICAgICAgICAgIOeZu+iusOWFpeW6k1xuICAgICAgICA8L1JvdXRlckxpbms+XG4gICAgICAgIDxSb3V0ZXJMaW5rXG4gICAgICAgICAgdi1pZj1cImNhbignaW52ZW50b3J5LmFkanVzdCcpXCJcbiAgICAgICAgICBjbGFzcz1cImJ1dHRvbiBidXR0b24tLXF1aWV0XCJcbiAgICAgICAgICB0bz1cIi9pbnZlbnRvcnkvb2JzZXJ2YXRpb25zL25ld1wiXG4gICAgICAgID5cbiAgICAgICAgICDmlrDlop7op4Llr59cbiAgICAgICAgPC9Sb3V0ZXJMaW5rPlxuICAgICAgPC9kaXY+XG4gICAgPC9zZWN0aW9uPlxuICAgIDxkaXZcbiAgICAgIGNsYXNzPVwic2VnbWVudC10YWJzXCJcbiAgICAgIHJvbGU9XCJ0YWJsaXN0XCJcbiAgICAgIGFyaWEtbGFiZWw9XCLlupPlrZjotYTmupDnsbvlnotcIlxuICAgICAgQGtleWRvd249XCJvblRhYktleWRvd25cIlxuICAgID5cbiAgICAgIDxidXR0b25cbiAgICAgICAgdi1mb3I9XCJpdGVtIGluIHRhYnNcIlxuICAgICAgICA6aWQ9XCJgaW52ZW50b3J5LXRhYi0ke2l0ZW0ua2V5fWBcIlxuICAgICAgICA6a2V5PVwiaXRlbS5rZXlcIlxuICAgICAgICB0eXBlPVwiYnV0dG9uXCJcbiAgICAgICAgcm9sZT1cInRhYlwiXG4gICAgICAgIDphcmlhLXNlbGVjdGVkPVwidGFiID09PSBpdGVtLmtleVwiXG4gICAgICAgIDphcmlhLWNvbnRyb2xzPVwiYGludmVudG9yeS1wYW5lbC0ke2l0ZW0ua2V5fWBcIlxuICAgICAgICA6dGFiaW5kZXg9XCJ0YWIgPT09IGl0ZW0ua2V5ID8gMCA6IC0xXCJcbiAgICAgICAgOmNsYXNzPVwieyAnaXMtYWN0aXZlJzogdGFiID09PSBpdGVtLmtleSB9XCJcbiAgICAgICAgQGNsaWNrPVwic2VsZWN0VGFiKGl0ZW0ua2V5KVwiXG4gICAgICA+XG4gICAgICAgIHt7IGl0ZW0ubGFiZWwgfX1cbiAgICAgIDwvYnV0dG9uPlxuICAgIDwvZGl2PlxuICAgIDxzZWN0aW9uXG4gICAgICBjbGFzcz1cImxpc3QtdG9vbGJhclwiXG4gICAgICBhcmlhLWxhYmVsPVwi5bqT5a2Y5YiX6KGo562b6YCJXCJcbiAgICA+XG4gICAgICA8bGFiZWwgZm9yPVwiaW52ZW50b3J5LXNrdVwiPlNLVTwvbGFiZWw+XG4gICAgICA8aW5wdXRcbiAgICAgICAgaWQ9XCJpbnZlbnRvcnktc2t1XCJcbiAgICAgICAgY2xhc3M9XCJmaWx0ZXItaW5wdXRcIlxuICAgICAgICA6dmFsdWU9XCJza3VJZCA/PyAnJ1wiXG4gICAgICAgIHBsYWNlaG9sZGVyPVwiVVVJRFwiXG4gICAgICAgIEBjaGFuZ2U9XCJjaGFuZ2VRdWVyeSh7ICdmaWx0ZXJbc2t1SWRdJzogKCRldmVudC50YXJnZXQgYXMgSFRNTElucHV0RWxlbWVudCkudmFsdWUsIGN1cnNvcjogdW5kZWZpbmVkIH0pXCJcbiAgICAgID5cbiAgICAgIDxsYWJlbFxuICAgICAgICB2LWlmPVwidGFiID09PSAnYmFsYW5jZXMnXCJcbiAgICAgICAgZm9yPVwiaW52ZW50b3J5LWJlbG93LXRocmVzaG9sZFwiXG4gICAgICA+5L2O5LqO6ZiI5YC8PC9sYWJlbD5cbiAgICAgIDxzZWxlY3RcbiAgICAgICAgdi1pZj1cInRhYiA9PT0gJ2JhbGFuY2VzJ1wiXG4gICAgICAgIGlkPVwiaW52ZW50b3J5LWJlbG93LXRocmVzaG9sZFwiXG4gICAgICAgIDp2YWx1ZT1cImJlbG93VGhyZXNob2xkID8/ICcnXCJcbiAgICAgICAgQGNoYW5nZT1cImNoYW5nZVF1ZXJ5KHsgJ2ZpbHRlcltiZWxvd1RocmVzaG9sZF0nOiAoJGV2ZW50LnRhcmdldCBhcyBIVE1MU2VsZWN0RWxlbWVudCkudmFsdWUsIGN1cnNvcjogdW5kZWZpbmVkIH0pXCJcbiAgICAgID5cbiAgICAgICAgPG9wdGlvbiB2YWx1ZT1cIlwiPlxuICAgICAgICAgIOWFqOmDqFxuICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwidHJ1ZVwiPlxuICAgICAgICAgIOaYr1xuICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwiZmFsc2VcIj5cbiAgICAgICAgICDlkKZcbiAgICAgICAgPC9vcHRpb24+XG4gICAgICA8L3NlbGVjdD5cbiAgICAgIDxsYWJlbFxuICAgICAgICB2LWlmPVwidGFiICE9PSAnb2JzZXJ2YXRpb25zJ1wiXG4gICAgICAgIGZvcj1cImludmVudG9yeS1sb2NhdGlvblwiXG4gICAgICA+5Zyw54K5PC9sYWJlbD5cbiAgICAgIDxpbnB1dFxuICAgICAgICB2LWlmPVwidGFiICE9PSAnb2JzZXJ2YXRpb25zJ1wiXG4gICAgICAgIGlkPVwiaW52ZW50b3J5LWxvY2F0aW9uXCJcbiAgICAgICAgY2xhc3M9XCJmaWx0ZXItaW5wdXRcIlxuICAgICAgICA6dmFsdWU9XCJsb2NhdGlvbklkID8/ICcnXCJcbiAgICAgICAgcGxhY2Vob2xkZXI9XCJVVUlEXCJcbiAgICAgICAgQGNoYW5nZT1cImNoYW5nZVF1ZXJ5KHsgJ2ZpbHRlcltsb2NhdGlvbklkXSc6ICgkZXZlbnQudGFyZ2V0IGFzIEhUTUxJbnB1dEVsZW1lbnQpLnZhbHVlLCBjdXJzb3I6IHVuZGVmaW5lZCB9KVwiXG4gICAgICA+XG4gICAgICA8dGVtcGxhdGUgdi1pZj1cInRhYiA9PT0gJ21vdmVtZW50cydcIj5cbiAgICAgICAgPGxhYmVsIGZvcj1cImludmVudG9yeS1vcGVyYXRpb24tZmlsdGVyXCI+5pON5L2cIFVVSUQ8L2xhYmVsPjxpbnB1dFxuICAgICAgICAgIGlkPVwiaW52ZW50b3J5LW9wZXJhdGlvbi1maWx0ZXJcIlxuICAgICAgICAgIDp2YWx1ZT1cIm1vdmVtZW50T3BlcmF0aW9uSWQgPz8gJydcIlxuICAgICAgICAgIEBjaGFuZ2U9XCJjaGFuZ2VRdWVyeSh7ICdmaWx0ZXJbb3BlcmF0aW9uSWRdJzogKCRldmVudC50YXJnZXQgYXMgSFRNTElucHV0RWxlbWVudCkudmFsdWUsIGN1cnNvcjogdW5kZWZpbmVkIH0pXCJcbiAgICAgICAgPlxuICAgICAgICA8bGFiZWwgZm9yPVwiaW52ZW50b3J5LXJlc2VydmF0aW9uLWZpbHRlclwiPumihOeVmSBVVUlEPC9sYWJlbD48aW5wdXRcbiAgICAgICAgICBpZD1cImludmVudG9yeS1yZXNlcnZhdGlvbi1maWx0ZXJcIlxuICAgICAgICAgIDp2YWx1ZT1cIm1vdmVtZW50UmVzZXJ2YXRpb25JZCA/PyAnJ1wiXG4gICAgICAgICAgQGNoYW5nZT1cImNoYW5nZVF1ZXJ5KHsgJ2ZpbHRlcltyZXNlcnZhdGlvbklkXSc6ICgkZXZlbnQudGFyZ2V0IGFzIEhUTUxJbnB1dEVsZW1lbnQpLnZhbHVlLCBjdXJzb3I6IHVuZGVmaW5lZCB9KVwiXG4gICAgICAgID5cbiAgICAgICAgPGxhYmVsIGZvcj1cImludmVudG9yeS1tb3ZlbWVudC10eXBlXCI+5rWB5rC057G75Z6LPC9sYWJlbD48c2VsZWN0XG4gICAgICAgICAgaWQ9XCJpbnZlbnRvcnktbW92ZW1lbnQtdHlwZVwiXG4gICAgICAgICAgOnZhbHVlPVwibW92ZW1lbnRUeXBlID8/ICcnXCJcbiAgICAgICAgICBAY2hhbmdlPVwiY2hhbmdlUXVlcnkoeyAnZmlsdGVyW21vdmVtZW50VHlwZV0nOiAoJGV2ZW50LnRhcmdldCBhcyBIVE1MU2VsZWN0RWxlbWVudCkudmFsdWUsIGN1cnNvcjogdW5kZWZpbmVkIH0pXCJcbiAgICAgICAgPlxuICAgICAgICAgIDxvcHRpb24gdmFsdWU9XCJcIj5cbiAgICAgICAgICAgIOWFqOmDqFxuICAgICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCJSRUNFSVBUXCI+XG4gICAgICAgICAgICDlhaXlupNcbiAgICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwiSVNTVUVcIj5cbiAgICAgICAgICAgIOWHuuW6k1xuICAgICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCJBREpVU1RNRU5UXCI+XG4gICAgICAgICAgICDosIPmlbRcbiAgICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwiUkVTRVJWQVRJT05cIj5cbiAgICAgICAgICAgIOmihOeVmVxuICAgICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCJSRUxFQVNFXCI+XG4gICAgICAgICAgICDph4rmlL5cbiAgICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwiUkVWRVJTQUxcIj5cbiAgICAgICAgICAgIOWGsumUgFxuICAgICAgICAgIDwvb3B0aW9uPlxuICAgICAgICA8L3NlbGVjdD5cbiAgICAgIDwvdGVtcGxhdGU+XG4gICAgICA8bGFiZWxcbiAgICAgICAgdi1pZj1cInRhYiA9PT0gJ3Jlc2VydmF0aW9ucydcIlxuICAgICAgICBmb3I9XCJpbnZlbnRvcnktc3RhdHVzXCJcbiAgICAgID7nirbmgIE8L2xhYmVsPlxuICAgICAgPHNlbGVjdFxuICAgICAgICB2LWlmPVwidGFiID09PSAncmVzZXJ2YXRpb25zJ1wiXG4gICAgICAgIGlkPVwiaW52ZW50b3J5LXN0YXR1c1wiXG4gICAgICAgIDp2YWx1ZT1cInN0YXR1cyA/PyAnJ1wiXG4gICAgICAgIEBjaGFuZ2U9XCJjaGFuZ2VRdWVyeSh7ICdmaWx0ZXJbc3RhdHVzXSc6ICgkZXZlbnQudGFyZ2V0IGFzIEhUTUxTZWxlY3RFbGVtZW50KS52YWx1ZSwgY3Vyc29yOiB1bmRlZmluZWQgfSlcIlxuICAgICAgPlxuICAgICAgICA8b3B0aW9uIHZhbHVlPVwiXCI+XG4gICAgICAgICAg5YWo6YOo54q25oCBXG4gICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCJBQ1RJVkVcIj5cbiAgICAgICAgICDmnInmlYhcbiAgICAgICAgPC9vcHRpb24+PG9wdGlvbiB2YWx1ZT1cIlBBUlRJQUxMWV9DT05TVU1FRFwiPlxuICAgICAgICAgIOmDqOWIhua2iOiAl1xuICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwiQ09OU1VNRURcIj5cbiAgICAgICAgICDlt7LmtojogJdcbiAgICAgICAgPC9vcHRpb24+PG9wdGlvbiB2YWx1ZT1cIlJFTEVBU0VEXCI+XG4gICAgICAgICAg5bey6YeK5pS+XG4gICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCJFWFBJUkVEXCI+XG4gICAgICAgICAg5bey6L+H5pyfXG4gICAgICAgIDwvb3B0aW9uPlxuICAgICAgPC9zZWxlY3Q+XG4gICAgICA8dGVtcGxhdGUgdi1pZj1cInRhYiA9PT0gJ3Jlc2VydmF0aW9ucydcIj5cbiAgICAgICAgPGxhYmVsIGZvcj1cImludmVudG9yeS1vcmRlci1maWx0ZXJcIj7orqLljZUgVVVJRDwvbGFiZWw+PGlucHV0XG4gICAgICAgICAgaWQ9XCJpbnZlbnRvcnktb3JkZXItZmlsdGVyXCJcbiAgICAgICAgICA6dmFsdWU9XCJyZXNlcnZhdGlvbk9yZGVySWQgPz8gJydcIlxuICAgICAgICAgIEBjaGFuZ2U9XCJjaGFuZ2VRdWVyeSh7ICdmaWx0ZXJbb3JkZXJJZF0nOiAoJGV2ZW50LnRhcmdldCBhcyBIVE1MSW5wdXRFbGVtZW50KS52YWx1ZSwgY3Vyc29yOiB1bmRlZmluZWQgfSlcIlxuICAgICAgICA+XG4gICAgICAgIDxsYWJlbCBmb3I9XCJpbnZlbnRvcnktcGF5bWVudC1maWx0ZXJcIj7mlLbmrL4gVVVJRDwvbGFiZWw+PGlucHV0XG4gICAgICAgICAgaWQ9XCJpbnZlbnRvcnktcGF5bWVudC1maWx0ZXJcIlxuICAgICAgICAgIDp2YWx1ZT1cInJlc2VydmF0aW9uUGF5bWVudElkID8/ICcnXCJcbiAgICAgICAgICBAY2hhbmdlPVwiY2hhbmdlUXVlcnkoeyAnZmlsdGVyW3BheW1lbnRJZF0nOiAoJGV2ZW50LnRhcmdldCBhcyBIVE1MSW5wdXRFbGVtZW50KS52YWx1ZSwgY3Vyc29yOiB1bmRlZmluZWQgfSlcIlxuICAgICAgICA+XG4gICAgICA8L3RlbXBsYXRlPlxuICAgICAgPGxhYmVsXG4gICAgICAgIHYtaWY9XCJ0YWIgPT09ICdvYnNlcnZhdGlvbnMnXCJcbiAgICAgICAgZm9yPVwiaW52ZW50b3J5LWF2YWlsYWJpbGl0eVwiXG4gICAgICA+5Y+v55So5oCnPC9sYWJlbD5cbiAgICAgIDxzZWxlY3RcbiAgICAgICAgdi1pZj1cInRhYiA9PT0gJ29ic2VydmF0aW9ucydcIlxuICAgICAgICBpZD1cImludmVudG9yeS1hdmFpbGFiaWxpdHlcIlxuICAgICAgICA6dmFsdWU9XCJhdmFpbGFiaWxpdHlTdGF0dXMgPz8gJydcIlxuICAgICAgICBAY2hhbmdlPVwiY2hhbmdlUXVlcnkoeyAnZmlsdGVyW2F2YWlsYWJpbGl0eVN0YXR1c10nOiAoJGV2ZW50LnRhcmdldCBhcyBIVE1MU2VsZWN0RWxlbWVudCkudmFsdWUsIGN1cnNvcjogdW5kZWZpbmVkIH0pXCJcbiAgICAgID5cbiAgICAgICAgPG9wdGlvbiB2YWx1ZT1cIlwiPlxuICAgICAgICAgIOWFqOmDqFxuICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwiVU5LTk9XTlwiPlxuICAgICAgICAgIOacquefpVxuICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwiQVZBSUxBQkxFXCI+XG4gICAgICAgICAg5Y+v55SoXG4gICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCJPVVRfT0ZfU1RPQ0tcIj5cbiAgICAgICAgICDnvLrotKdcbiAgICAgICAgPC9vcHRpb24+XG4gICAgICA8L3NlbGVjdD5cbiAgICAgIDxsYWJlbCBmb3I9XCJpbnZlbnRvcnktc29ydFwiPuaOkuW6jzwvbGFiZWw+XG4gICAgICA8c2VsZWN0XG4gICAgICAgIGlkPVwiaW52ZW50b3J5LXNvcnRcIlxuICAgICAgICA6dmFsdWU9XCJzb3J0ID8/ICcnXCJcbiAgICAgICAgQGNoYW5nZT1cImNoYW5nZVF1ZXJ5KHsgc29ydDogKCRldmVudC50YXJnZXQgYXMgSFRNTFNlbGVjdEVsZW1lbnQpLnZhbHVlLCBjdXJzb3I6IHVuZGVmaW5lZCB9KVwiXG4gICAgICA+XG4gICAgICAgIDxvcHRpb24gdmFsdWU9XCJcIj5cbiAgICAgICAgICDpu5jorqRcbiAgICAgICAgPC9vcHRpb24+PG9wdGlvbiB2YWx1ZT1cIi11cGRhdGVkQXQsLWlkXCI+XG4gICAgICAgICAg5pyA5paw5pu05pawXG4gICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCJ1cGRhdGVkQXQsaWRcIj5cbiAgICAgICAgICDmnIDml6nmm7TmlrBcbiAgICAgICAgPC9vcHRpb24+PG9wdGlvbiB2YWx1ZT1cIi1vY2N1cnJlZEF0LC1pZFwiPlxuICAgICAgICAgIOacgOaWsOWPkeeUn1xuICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwib2NjdXJyZWRBdCxpZFwiPlxuICAgICAgICAgIOacgOaXqeWPkeeUn1xuICAgICAgICA8L29wdGlvbj5cbiAgICAgIDwvc2VsZWN0PlxuICAgICAgPGxhYmVsIGZvcj1cImludmVudG9yeS1wYWdlLXNpemVcIj7mr4/pobU8L2xhYmVsPlxuICAgICAgPHNlbGVjdFxuICAgICAgICBpZD1cImludmVudG9yeS1wYWdlLXNpemVcIlxuICAgICAgICA6dmFsdWU9XCJwYWdlU2l6ZVwiXG4gICAgICAgIEBjaGFuZ2U9XCJjaGFuZ2VRdWVyeSh7ICdwYWdlW3NpemVdJzogKCRldmVudC50YXJnZXQgYXMgSFRNTFNlbGVjdEVsZW1lbnQpLnZhbHVlLCBjdXJzb3I6IHVuZGVmaW5lZCB9KVwiXG4gICAgICA+XG4gICAgICAgIDxvcHRpb24gdmFsdWU9XCIyMFwiPlxuICAgICAgICAgIDIwXG4gICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCI1MFwiPlxuICAgICAgICAgIDUwXG4gICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCIxMDBcIj5cbiAgICAgICAgICAxMDBcbiAgICAgICAgPC9vcHRpb24+XG4gICAgICA8L3NlbGVjdD5cbiAgICAgIDxidXR0b25cbiAgICAgICAgdi1pZj1cImN1cnNvclwiXG4gICAgICAgIGNsYXNzPVwiYnV0dG9uIGJ1dHRvbi0tcXVpZXQgYnV0dG9uLS1jb21wYWN0XCJcbiAgICAgICAgdHlwZT1cImJ1dHRvblwiXG4gICAgICAgIEBjbGljaz1cInJlc2V0Q3Vyc29yXCJcbiAgICAgID5cbiAgICAgICAg5Zue5Yiw56ys5LiA6aG1XG4gICAgICA8L2J1dHRvbj5cbiAgICA8L3NlY3Rpb24+XG4gICAgPHNlY3Rpb25cbiAgICAgIDppZD1cImBpbnZlbnRvcnktcGFuZWwtJHt0YWJ9YFwiXG4gICAgICByb2xlPVwidGFicGFuZWxcIlxuICAgICAgOmFyaWEtbGFiZWxsZWRieT1cImBpbnZlbnRvcnktdGFiLSR7dGFifWBcIlxuICAgICAgdGFiaW5kZXg9XCIwXCJcbiAgICA+XG4gICAgICA8cFxuICAgICAgICB2LWlmPVwiaW52ZW50b3J5UXVlcnkuZXJyb3IudmFsdWVcIlxuICAgICAgICBjbGFzcz1cInNjb3BlLW5vdGljZVwiXG4gICAgICAgIHJvbGU9XCJzdGF0dXNcIlxuICAgICAgPlxuICAgICAgICB7eyBwcm9ibGVtTWVzc2FnZShpbnZlbnRvcnlRdWVyeS5lcnJvci52YWx1ZSkgfX1cbiAgICAgIDwvcD5cbiAgICAgIDxQYWdlU3RhdGVcbiAgICAgICAgdi1pZj1cInN0YXRlICE9PSAncmVhZHknICYmIHN0YXRlICE9PSAnZW1wdHknXCJcbiAgICAgICAgOnN0YXRlPVwic3RhdGVcIlxuICAgICAgICA6aGVhZGluZz1cImNvcHkuaGVhZGluZ1wiXG4gICAgICAgIDptZXNzYWdlPVwiY29weS5tZXNzYWdlXCJcbiAgICAgICAgOnJlcXVlc3QtaWQ9XCJwcm9ibGVtUmVxdWVzdElkKGludmVudG9yeVF1ZXJ5LmVycm9yLnZhbHVlKVwiXG4gICAgICAgIGFjdGlvbi1sYWJlbD1cIumHjeaWsOWKoOi9vVwiXG4gICAgICAgIEBhY3Rpb249XCJyZXRyeVwiXG4gICAgICAvPlxuICAgICAgPERhdGFUYWJsZVxuICAgICAgICB2LWVsc2VcbiAgICAgICAgOnJvd3M9XCJyb3dzXCJcbiAgICAgICAgOmNvbHVtbnM9XCJjb2x1bW5zXCJcbiAgICAgICAgcm93LWtleT1cImlkXCJcbiAgICAgICAgOmFyaWEtbGFiZWw9XCJgJHt0YWJ9IOWIl+ihqGBcIlxuICAgICAgICA6c3RhdGU9XCJzdGF0ZSA9PT0gJ2VtcHR5JyA/ICdlbXB0eScgOiAncmVhZHknXCJcbiAgICAgICAgQHJldHJ5PVwicmV0cnlcIlxuICAgICAgPlxuICAgICAgICA8dGVtcGxhdGUgI2NlbGwtc2t1SWQ9XCJ7IHJvdyB9XCI+XG4gICAgICAgICAgPFJvdXRlckxpbmtcbiAgICAgICAgICAgIHYtaWY9XCJjYW4oJ3NrdS5yZWFkJylcIlxuICAgICAgICAgICAgOnRvPVwiYC9jYXRhbG9nL3NrdXMvJHtyb3cuc2t1SWR9YFwiXG4gICAgICAgICAgPlxuICAgICAgICAgICAge3sgcm93LnNrdUlkIH19XG4gICAgICAgICAgPC9Sb3V0ZXJMaW5rPjxzcGFuIHYtZWxzZT57eyByb3cuc2t1SWQgfX08L3NwYW4+XG4gICAgICAgIDwvdGVtcGxhdGU+XG4gICAgICAgIDx0ZW1wbGF0ZSAjY2VsbC1vbkhhbmQ9XCJ7IHJvdyB9XCI+XG4gICAgICAgICAgPFF1YW50aXR5VGV4dFxuICAgICAgICAgICAgdi1pZj1cInR5cGVvZiByb3cub25IYW5kID09PSAnc3RyaW5nJ1wiXG4gICAgICAgICAgICA6dmFsdWU9XCJhc0RlY2ltYWxTdHJpbmcocm93Lm9uSGFuZClcIlxuICAgICAgICAgICAgdW5pdD1cIuS7tlwiXG4gICAgICAgICAgLz5cbiAgICAgICAgPC90ZW1wbGF0ZT5cbiAgICAgICAgPHRlbXBsYXRlICNjZWxsLXJlc2VydmVkPVwieyByb3cgfVwiPlxuICAgICAgICAgIDxRdWFudGl0eVRleHRcbiAgICAgICAgICAgIHYtaWY9XCJ0eXBlb2Ygcm93LnJlc2VydmVkID09PSAnc3RyaW5nJ1wiXG4gICAgICAgICAgICA6dmFsdWU9XCJhc0RlY2ltYWxTdHJpbmcocm93LnJlc2VydmVkKVwiXG4gICAgICAgICAgICB1bml0PVwi5Lu2XCJcbiAgICAgICAgICAvPlxuICAgICAgICA8L3RlbXBsYXRlPlxuICAgICAgICA8dGVtcGxhdGUgI2NlbGwtYXZhaWxhYmxlPVwieyByb3cgfVwiPlxuICAgICAgICAgIDxRdWFudGl0eVRleHRcbiAgICAgICAgICAgIHYtaWY9XCJ0eXBlb2Ygcm93LmF2YWlsYWJsZSA9PT0gJ3N0cmluZydcIlxuICAgICAgICAgICAgOnZhbHVlPVwiYXNEZWNpbWFsU3RyaW5nKHJvdy5hdmFpbGFibGUpXCJcbiAgICAgICAgICAgIHVuaXQ9XCLku7ZcIlxuICAgICAgICAgIC8+XG4gICAgICAgIDwvdGVtcGxhdGU+XG4gICAgICAgIDx0ZW1wbGF0ZSAjY2VsbC1xdWFudGl0eT1cInsgcm93IH1cIj5cbiAgICAgICAgICB7eyBxdWFudGl0eShyb3cucXVhbnRpdHksIHJvdy51bml0KSB9fVxuICAgICAgICA8L3RlbXBsYXRlPlxuICAgICAgICA8dGVtcGxhdGUgI2NlbGwtc3RhdHVzPVwieyByb3cgfVwiPlxuICAgICAgICAgIHt7IHJvdy5zdGF0dXMgfX1cbiAgICAgICAgPC90ZW1wbGF0ZT5cbiAgICAgICAgPHRlbXBsYXRlICNjZWxsLW9jY3VycmVkQXQ9XCJ7IHJvdyB9XCI+XG4gICAgICAgICAge3sgdHlwZW9mIHJvdy5vY2N1cnJlZEF0ID09PSAnc3RyaW5nJyA/IGZvcm1hdERhdGVUaW1lKHJvdy5vY2N1cnJlZEF0KSA6ICfigJQnIH19XG4gICAgICAgIDwvdGVtcGxhdGU+XG4gICAgICAgIDx0ZW1wbGF0ZSAjY2VsbC11cGRhdGVkQXQ9XCJ7IHJvdyB9XCI+XG4gICAgICAgICAge3sgdHlwZW9mIHJvdy51cGRhdGVkQXQgPT09ICdzdHJpbmcnID8gZm9ybWF0RGF0ZVRpbWUocm93LnVwZGF0ZWRBdCkgOiAn4oCUJyB9fVxuICAgICAgICA8L3RlbXBsYXRlPlxuICAgICAgICA8dGVtcGxhdGUgI2NlbGwtb2JzZXJ2ZWRBdD1cInsgcm93IH1cIj5cbiAgICAgICAgICB7eyB0eXBlb2Ygcm93Lm9ic2VydmVkQXQgPT09ICdzdHJpbmcnID8gZm9ybWF0RGF0ZVRpbWUocm93Lm9ic2VydmVkQXQpIDogJ+KAlCcgfX1cbiAgICAgICAgPC90ZW1wbGF0ZT5cbiAgICAgICAgPHRlbXBsYXRlICNjZWxsLWlkPVwieyByb3cgfVwiPlxuICAgICAgICAgIDxSb3V0ZXJMaW5rXG4gICAgICAgICAgICB2LWlmPVwidGFiID09PSAncmVzZXJ2YXRpb25zJ1wiXG4gICAgICAgICAgICA6dG89XCJgL2ludmVudG9yeS9yZXNlcnZhdGlvbnMvJHtyb3cuaWR9YFwiXG4gICAgICAgICAgPlxuICAgICAgICAgICAge3sgcm93LmlkIH19XG4gICAgICAgICAgPC9Sb3V0ZXJMaW5rPjxSb3V0ZXJMaW5rXG4gICAgICAgICAgICB2LWVsc2UtaWY9XCJ0YWIgPT09ICdvYnNlcnZhdGlvbnMnXCJcbiAgICAgICAgICAgIDp0bz1cImAvaW52ZW50b3J5L29ic2VydmF0aW9ucy8ke3Jvdy5pZH1gXCJcbiAgICAgICAgICA+XG4gICAgICAgICAgICB7eyByb3cuaWQgfX1cbiAgICAgICAgICA8L1JvdXRlckxpbms+PFJvdXRlckxpbmtcbiAgICAgICAgICAgIHYtZWxzZS1pZj1cInRhYiA9PT0gJ21vdmVtZW50cydcIlxuICAgICAgICAgICAgOnRvPVwiYC9pbnZlbnRvcnkvb3BlcmF0aW9ucy8ke3Jvdy5vcGVyYXRpb25JZH1gXCJcbiAgICAgICAgICA+XG4gICAgICAgICAgICB7eyByb3cuaWQgfX1cbiAgICAgICAgICA8L1JvdXRlckxpbms+PHNwYW4gdi1lbHNlPnt7IHJvdy5pZCB9fTwvc3Bhbj5cbiAgICAgICAgPC90ZW1wbGF0ZT5cbiAgICAgICAgPHRlbXBsYXRlICNhY3Rpb25zPVwieyByb3cgfVwiPlxuICAgICAgICAgIDxSb3V0ZXJMaW5rXG4gICAgICAgICAgICB2LWlmPVwidGFiID09PSAncmVzZXJ2YXRpb25zJ1wiXG4gICAgICAgICAgICBjbGFzcz1cImJ1dHRvbiBidXR0b24tLXF1aWV0IGJ1dHRvbi0tY29tcGFjdFwiXG4gICAgICAgICAgICA6dG89XCJgL2ludmVudG9yeS9yZXNlcnZhdGlvbnMvJHtyb3cuaWR9YFwiXG4gICAgICAgICAgPlxuICAgICAgICAgICAg5p+l55yL6aKE55WZXG4gICAgICAgICAgPC9Sb3V0ZXJMaW5rPjxSb3V0ZXJMaW5rXG4gICAgICAgICAgICB2LWVsc2UtaWY9XCJ0YWIgPT09ICdvYnNlcnZhdGlvbnMnXCJcbiAgICAgICAgICAgIGNsYXNzPVwiYnV0dG9uIGJ1dHRvbi0tcXVpZXQgYnV0dG9uLS1jb21wYWN0XCJcbiAgICAgICAgICAgIDp0bz1cImAvaW52ZW50b3J5L29ic2VydmF0aW9ucy8ke3Jvdy5pZH1gXCJcbiAgICAgICAgICA+XG4gICAgICAgICAgICDmn6XnnIvop4Llr59cbiAgICAgICAgICA8L1JvdXRlckxpbms+PFJvdXRlckxpbmtcbiAgICAgICAgICAgIHYtZWxzZS1pZj1cInRhYiA9PT0gJ21vdmVtZW50cydcIlxuICAgICAgICAgICAgY2xhc3M9XCJidXR0b24gYnV0dG9uLS1xdWlldCBidXR0b24tLWNvbXBhY3RcIlxuICAgICAgICAgICAgOnRvPVwiYC9pbnZlbnRvcnkvb3BlcmF0aW9ucy8ke3Jvdy5vcGVyYXRpb25JZH1gXCJcbiAgICAgICAgICA+XG4gICAgICAgICAgICDmn6XnnIvmk43kvZxcbiAgICAgICAgICA8L1JvdXRlckxpbms+XG4gICAgICAgIDwvdGVtcGxhdGU+XG4gICAgICA8L0RhdGFUYWJsZT5cbiAgICA8L3NlY3Rpb24+XG4gICAgPG5hdlxuICAgICAgdi1pZj1cInN0YXRlID09PSAncmVhZHknXCJcbiAgICAgIGNsYXNzPVwiY3Vyc29yLXBhZ2VyXCJcbiAgICAgIGFyaWEtbGFiZWw9XCLlupPlrZjliJfooajliIbpobVcIlxuICAgID5cbiAgICAgIDxidXR0b25cbiAgICAgICAgY2xhc3M9XCJidXR0b24gYnV0dG9uLS1xdWlldFwiXG4gICAgICAgIHR5cGU9XCJidXR0b25cIlxuICAgICAgICA6ZGlzYWJsZWQ9XCJjdXJzb3JIaXN0b3J5Lmxlbmd0aCA9PT0gMFwiXG4gICAgICAgIEBjbGljaz1cInByZXZpb3VzUGFnZVwiXG4gICAgICA+XG4gICAgICAgIOS4iuS4gOmhtVxuICAgICAgPC9idXR0b24+PGJ1dHRvblxuICAgICAgICBjbGFzcz1cImJ1dHRvbiBidXR0b24tLXF1aWV0XCJcbiAgICAgICAgdHlwZT1cImJ1dHRvblwiXG4gICAgICAgIDpkaXNhYmxlZD1cIiFpbnZlbnRvcnlRdWVyeS5kYXRhLnZhbHVlPy5wYWdlLm5leHRDdXJzb3JcIlxuICAgICAgICBAY2xpY2s9XCJuZXh0UGFnZVwiXG4gICAgICA+XG4gICAgICAgIOS4i+S4gOmhtVxuICAgICAgPC9idXR0b24+XG4gICAgPC9uYXY+XG4gIDwvZGl2PlxuPC90ZW1wbGF0ZT5cbiJdLCJmaWxlIjoiL2hvbWUvZG9uZ2xpOTExL211bHRpY2Ffd29ya3NwYWNlcy9qb3loby0xYTM5MDE3YmYwNmYvam95aG8tMzUtZDY4Yzk4ZjdhNDA1L3dvcmt0cmVlL2FwcHMvd2ViL3NyYy9wYWdlcy9JbnZlbnRvcnlQYWdlLnZ1ZSJ9