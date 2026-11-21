import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/ui/AppShell.vue");import.meta.env = {"BASE_URL": "/", "DEV": true, "MODE": "development", "PROD": false, "SSR": false};import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=0d21b3aa";
import { inject, provide } from "/node_modules/.vite/deps/vue.js?v=0d21b3aa";
import { RouterLink, RouterView } from "/node_modules/.vite/deps/vue-router.js?v=b4e703ee";
import { DOMAIN_API_KEY } from "/src/core/domain-api.ts";
import { createFixtureInventoryApi } from "/src/core/inventory-fixtures.ts";
import { createProductionInventoryApi, INVENTORY_API_KEY } from "/src/core/inventory-api.ts";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "AppShell",
  setup(__props, { expose: __expose }) {
    __expose();
    const api = inject(DOMAIN_API_KEY);
    const sessionRuntime = inject("session-runtime");
    const fixtureActor = inventoryFixtureActor();
    const inventoryApi = import.meta.env.MODE === "production" ? createProductionInventoryApi(requireSessionRuntime(sessionRuntime)) : createFixtureInventoryApi({ scenario: inventoryFixtureScenario(), ...fixtureActor === void 0 ? {} : { actor: fixtureActor } });
    provide(INVENTORY_API_KEY, inventoryApi);
    function canNavigate(capability) {
      return api?.capabilities === void 0 || api.capabilities.includes(capability);
    }
    function canNavigateV2(capability) {
      return inventoryApi?.capabilities === void 0 || inventoryApi.capabilities.includes(capability);
    }
    function requireSessionRuntime(runtime) {
      if (runtime === void 0) throw new Error("Session runtime provider is missing.");
      return runtime;
    }
    function inventoryFixtureScenario() {
      const value = new globalThis.URLSearchParams(globalThis.location.search).get("fixture");
      return ["ready", "empty", "empty-group", "forbidden", "offline", "error", "conflict", "precondition", "missing-etag"].includes(value ?? "") ? value : "ready";
    }
    function inventoryFixtureActor() {
      return new globalThis.URLSearchParams(globalThis.location.search).get("actor") === "submitter" ? "submitter" : void 0;
    }
    const __returned__ = { api, sessionRuntime, fixtureActor, inventoryApi, canNavigate, canNavigateV2, requireSessionRuntime, inventoryFixtureScenario, inventoryFixtureActor, get RouterLink() {
      return RouterLink;
    }, get RouterView() {
      return RouterView;
    } };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
import { createElementVNode as _createElementVNode, createTextVNode as _createTextVNode, withCtx as _withCtx, createVNode as _createVNode, openBlock as _openBlock, createBlock as _createBlock, createCommentVNode as _createCommentVNode, createStaticVNode as _createStaticVNode, Fragment as _Fragment, createElementBlock as _createElementBlock } from "/node_modules/.vite/deps/vue.js?v=0d21b3aa";
const _hoisted_1 = { class: "app-shell" };
const _hoisted_2 = { class: "sidebar" };
const _hoisted_3 = { "aria-label": "\u4E3B\u5BFC\u822A" };
const _hoisted_4 = { class: "nav-links" };
const _hoisted_5 = { class: "shell-content" };
const _hoisted_6 = {
  id: "main-content",
  tabindex: "-1"
};
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return _openBlock(), _createElementBlock(
    _Fragment,
    null,
    [
      _cache[12] || (_cache[12] = _createElementVNode(
        "a",
        {
          class: "skip-link",
          href: "#main-content"
        },
        "\u8DF3\u5230\u4E3B\u8981\u5185\u5BB9",
        -1
        /* CACHED */
      )),
      _createElementVNode("div", _hoisted_1, [
        _createElementVNode("aside", _hoisted_2, [
          _cache[9] || (_cache[9] = _createElementVNode(
            "div",
            { class: "brand-lockup" },
            [
              _createElementVNode("span", {
                class: "brand-mark",
                "aria-hidden": "true"
              }, "A"),
              _createElementVNode("div", null, [
                _createElementVNode("strong", null, "Autoflow"),
                _createElementVNode("span", null, "\u51FA\u53E3\u4E1A\u52A1\u5DE5\u4F5C\u53F0")
              ])
            ],
            -1
            /* CACHED */
          )),
          _createElementVNode("nav", _hoisted_3, [
            _cache[8] || (_cache[8] = _createElementVNode(
              "p",
              { class: "nav-label" },
              " \u5DE5\u4F5C\u533A ",
              -1
              /* CACHED */
            )),
            _createElementVNode("div", _hoisted_4, [
              _createVNode($setup["RouterLink"], { to: "/workspace" }, {
                default: _withCtx(() => [..._cache[0] || (_cache[0] = [
                  _createTextVNode(
                    " \u5DE5\u4F5C\u53F0 ",
                    -1
                    /* CACHED */
                  )
                ])]),
                _: 1
                /* STABLE */
              }),
              $setup.canNavigate("customer.read") ? (_openBlock(), _createBlock($setup["RouterLink"], {
                key: 0,
                to: "/customers"
              }, {
                default: _withCtx(() => [..._cache[1] || (_cache[1] = [
                  _createTextVNode(
                    " \u5BA2\u6237 ",
                    -1
                    /* CACHED */
                  )
                ])]),
                _: 1
                /* STABLE */
              })) : _createCommentVNode("v-if", true),
              $setup.canNavigate("product.read") ? (_openBlock(), _createBlock($setup["RouterLink"], {
                key: 1,
                to: "/catalog"
              }, {
                default: _withCtx(() => [..._cache[2] || (_cache[2] = [
                  _createTextVNode(
                    " \u5546\u54C1\u76EE\u5F55 ",
                    -1
                    /* CACHED */
                  )
                ])]),
                _: 1
                /* STABLE */
              })) : _createCommentVNode("v-if", true),
              $setup.canNavigate("order.read") ? (_openBlock(), _createBlock($setup["RouterLink"], {
                key: 2,
                to: "/orders"
              }, {
                default: _withCtx(() => [..._cache[3] || (_cache[3] = [
                  _createTextVNode(
                    " \u8BA2\u5355 ",
                    -1
                    /* CACHED */
                  )
                ])]),
                _: 1
                /* STABLE */
              })) : _createCommentVNode("v-if", true),
              $setup.canNavigateV2("inventory.read") ? (_openBlock(), _createBlock($setup["RouterLink"], {
                key: 3,
                to: "/inventory?tab=balances"
              }, {
                default: _withCtx(() => [..._cache[4] || (_cache[4] = [
                  _createTextVNode(
                    " \u5E93\u5B58 ",
                    -1
                    /* CACHED */
                  )
                ])]),
                _: 1
                /* STABLE */
              })) : _createCommentVNode("v-if", true),
              $setup.canNavigateV2("payment.read") ? (_openBlock(), _createBlock($setup["RouterLink"], {
                key: 4,
                to: "/payments"
              }, {
                default: _withCtx(() => [..._cache[5] || (_cache[5] = [
                  _createTextVNode(
                    " \u6536\u6B3E ",
                    -1
                    /* CACHED */
                  )
                ])]),
                _: 1
                /* STABLE */
              })) : _createCommentVNode("v-if", true),
              _createVNode($setup["RouterLink"], { to: "/empty" }, {
                default: _withCtx(() => [..._cache[6] || (_cache[6] = [
                  _createTextVNode(
                    " \u5F85\u529E\u4E2D\u5FC3 ",
                    -1
                    /* CACHED */
                  )
                ])]),
                _: 1
                /* STABLE */
              }),
              _createVNode($setup["RouterLink"], { to: "/loading" }, {
                default: _withCtx(() => [..._cache[7] || (_cache[7] = [
                  _createTextVNode(
                    " \u540C\u6B65\u72B6\u6001 ",
                    -1
                    /* CACHED */
                  )
                ])]),
                _: 1
                /* STABLE */
              })
            ])
          ]),
          _cache[10] || (_cache[10] = _createElementVNode(
            "div",
            { class: "sidebar-footnote" },
            [
              _createElementVNode("span", {
                class: "status-dot status-dot--pending",
                "aria-hidden": "true"
              }),
              _createElementVNode("span", null, "\u5951\u7EA6\u63A5\u5165\u51C6\u5907\u4E2D")
            ],
            -1
            /* CACHED */
          ))
        ]),
        _createElementVNode("div", _hoisted_5, [
          _cache[11] || (_cache[11] = _createStaticVNode('<header class="topbar"><div><p class="eyebrow"> Autoflow CRM \xB7 Stage 2 </p><p class="topbar-title"> \u628A\u6BCF\u4E00\u6B21\u8DDF\u8FDB\uFF0C\u7559\u5728\u540C\u4E00\u6761\u4E1A\u52A1\u7EBF\u4E0A </p></div><div class="identity-chip" aria-label="\u5F53\u524D\u8EAB\u4EFD"><span class="identity-chip__avatar">\u8BD5</span><span>\u6F14\u793A\u5DE5\u4F5C\u533A</span></div></header>', 1)),
          _createElementVNode("main", _hoisted_6, [
            _createVNode($setup["RouterView"])
          ])
        ])
      ])
    ],
    64
    /* STABLE_FRAGMENT */
  );
}
_sfc_main.__hmrId = "477eb657";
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-49bb8f21901b/worktree/apps/web/src/ui/AppShell.vue"]]);

//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJtYXBwaW5ncyI6IjtBQUNBLFNBQVMsUUFBUSxlQUFlO0FBQ2hDLFNBQVMsWUFBWSxrQkFBa0I7QUFFdkMsU0FBUyxzQkFBc0M7QUFDL0MsU0FBUyxpQ0FBZ0U7QUFDekUsU0FBUyw4QkFBOEIseUJBQXVEOzs7OztBQUc5RixVQUFNLE1BQU0sT0FBa0IsY0FBYztBQUM1QyxVQUFNLGlCQUFpQixPQUF1QixpQkFBaUI7QUFDL0QsVUFBTSxlQUFlLHNCQUFzQjtBQUMzQyxVQUFNLGVBQWUsWUFBWSxJQUFJLFNBQVMsZUFDMUMsNkJBQTZCLHNCQUFzQixjQUFjLENBQUMsSUFDbEUsMEJBQTBCLEVBQUUsVUFBVSx5QkFBeUIsR0FBRyxHQUFJLGlCQUFpQixTQUFZLENBQUMsSUFBSSxFQUFFLE9BQU8sYUFBYSxFQUFHLENBQUM7QUFDdEksWUFBaUMsbUJBQW1CLFlBQVk7QUFDaEUsYUFBUyxZQUFZLFlBQTZCO0FBQ2hELGFBQU8sS0FBSyxpQkFBaUIsVUFBYSxJQUFJLGFBQWEsU0FBUyxVQUFVO0FBQUEsSUFDaEY7QUFFQSxhQUFTLGNBQWMsWUFBNkI7QUFDbEQsYUFBTyxjQUFjLGlCQUFpQixVQUFhLGFBQWEsYUFBYSxTQUFTLFVBQVU7QUFBQSxJQUNsRztBQUVBLGFBQVMsc0JBQXNCLFNBQXFEO0FBQ2xGLFVBQUksWUFBWSxPQUFXLE9BQU0sSUFBSSxNQUFNLHNDQUFzQztBQUNqRixhQUFPO0FBQUEsSUFDVDtBQUVBLGFBQVMsMkJBQXFEO0FBQzVELFlBQU0sUUFBUSxJQUFJLFdBQVcsZ0JBQWdCLFdBQVcsU0FBUyxNQUFNLEVBQUUsSUFBSSxTQUFTO0FBQ3RGLGFBQU8sQ0FBQyxTQUFTLFNBQVMsZUFBZSxhQUFhLFdBQVcsU0FBUyxZQUFZLGdCQUFnQixjQUFjLEVBQUUsU0FBUyxTQUFTLEVBQUUsSUFDdEksUUFDQTtBQUFBLElBQ047QUFFQSxhQUFTLHdCQUFpRDtBQUN4RCxhQUFPLElBQUksV0FBVyxnQkFBZ0IsV0FBVyxTQUFTLE1BQU0sRUFBRSxJQUFJLE9BQU8sTUFBTSxjQUMvRSxjQUNBO0FBQUEsSUFDTjs7Ozs7Ozs7Ozs7cUJBUU8sT0FBTSxZQUFXO3FCQUNiLE9BQU0sVUFBUztxQkFXZixjQUFXLHFCQUFLO3FCQUlkLE9BQU0sWUFBVztxQkFtRHJCLE9BQU0sZ0JBQWU7O0VBbUJ0QixJQUFHO0FBQUEsRUFDSCxVQUFTOzs7Ozs7O2tDQTNGZjtBQUFBLFFBR1c7QUFBQTtBQUFBLFVBRlQsT0FBTTtBQUFBLFVBQ04sTUFBSztBQUFBO1FBQ047QUFBQSxRQUFNO0FBQUE7QUFBQTtBQUFBLE1BQ1Asb0JBNEZNLE9BNUZOLFlBNEZNO0FBQUEsUUEzRkosb0JBZ0VRLFNBaEVSLFlBZ0VRO0FBQUEsb0NBL0ROO0FBQUEsWUFTTTtBQUFBLGNBVEQsT0FBTSxlQUFjO0FBQUE7QUFBQSxjQUN2QixvQkFHUztBQUFBLGdCQUZQLE9BQU07QUFBQSxnQkFDTixlQUFZO0FBQUEsaUJBQ2IsR0FBQztBQUFBLGNBQ0Ysb0JBR007QUFBQSxnQkFGSixvQkFBeUIsZ0JBQWpCLFVBQVE7QUFBQSxnQkFDaEIsb0JBQW9CLGNBQWQsNENBQU87QUFBQTs7Ozs7VUFHakIsb0JBNkNNLE9BN0NOLFlBNkNNO0FBQUEsc0NBNUNKO0FBQUEsY0FFSTtBQUFBLGdCQUZELE9BQU0sWUFBVztBQUFBLGNBQUM7QUFBQSxjQUVyQjtBQUFBO0FBQUE7QUFBQSxZQUNBLG9CQXdDTSxPQXhDTixZQXdDTTtBQUFBLGNBdkNKLGFBRWEsd0JBRkQsSUFBRyxhQUFZO0FBQUEsa0NBQUMsTUFFNUI7QUFBQTtvQkFGNEI7QUFBQSxvQkFFNUI7QUFBQTtBQUFBO0FBQUE7Ozs7Y0FFUSxtQkFBVyxrQ0FEbkIsYUFLYTtBQUFBO2dCQUhYLElBQUc7QUFBQTtrQ0FDSixNQUVEO0FBQUE7b0JBRkM7QUFBQSxvQkFFRDtBQUFBO0FBQUE7QUFBQTs7OztjQUVRLG1CQUFXLGlDQURuQixhQUthO0FBQUE7Z0JBSFgsSUFBRztBQUFBO2tDQUNKLE1BRUQ7QUFBQTtvQkFGQztBQUFBLG9CQUVEO0FBQUE7QUFBQTtBQUFBOzs7O2NBRVEsbUJBQVcsK0JBRG5CLGFBS2E7QUFBQTtnQkFIWCxJQUFHO0FBQUE7a0NBQ0osTUFFRDtBQUFBO29CQUZDO0FBQUEsb0JBRUQ7QUFBQTtBQUFBO0FBQUE7Ozs7Y0FFUSxxQkFBYSxtQ0FEckIsYUFLYTtBQUFBO2dCQUhYLElBQUc7QUFBQTtrQ0FDSixNQUVEO0FBQUE7b0JBRkM7QUFBQSxvQkFFRDtBQUFBO0FBQUE7QUFBQTs7OztjQUVRLHFCQUFhLGlDQURyQixhQUthO0FBQUE7Z0JBSFgsSUFBRztBQUFBO2tDQUNKLE1BRUQ7QUFBQTtvQkFGQztBQUFBLG9CQUVEO0FBQUE7QUFBQTtBQUFBOzs7O2NBQ0EsYUFFYSx3QkFGRCxJQUFHLFNBQVE7QUFBQSxrQ0FBQyxNQUV4QjtBQUFBO29CQUZ3QjtBQUFBLG9CQUV4QjtBQUFBO0FBQUE7QUFBQTs7OztjQUNBLGFBRWEsd0JBRkQsSUFBRyxXQUFVO0FBQUEsa0NBQUMsTUFFMUI7QUFBQTtvQkFGMEI7QUFBQSxvQkFFMUI7QUFBQTtBQUFBO0FBQUE7Ozs7OztzQ0FHSjtBQUFBLFlBTU07QUFBQSxjQU5ELE9BQU0sbUJBQWtCO0FBQUE7QUFBQSxjQUMzQixvQkFHRTtBQUFBLGdCQUZBLE9BQU07QUFBQSxnQkFDTixlQUFZO0FBQUE7Y0FFZCxvQkFBb0IsY0FBZCw0Q0FBTztBQUFBOzs7OztRQUlqQixvQkF3Qk0sT0F4Qk4sWUF3Qk07QUFBQTtVQU5KLG9CQUtPLFFBTFAsWUFLTztBQUFBLFlBREwsYUFBYztBQUFBIiwibmFtZXMiOltdLCJpZ25vcmVMaXN0IjpbXSwic291cmNlcyI6WyJBcHBTaGVsbC52dWUiXSwic291cmNlc0NvbnRlbnQiOlsiPHNjcmlwdCBzZXR1cCBsYW5nPVwidHNcIj5cbmltcG9ydCB7IGluamVjdCwgcHJvdmlkZSB9IGZyb20gJ3Z1ZSc7XG5pbXBvcnQgeyBSb3V0ZXJMaW5rLCBSb3V0ZXJWaWV3IH0gZnJvbSAndnVlLXJvdXRlcic7XG5cbmltcG9ydCB7IERPTUFJTl9BUElfS0VZLCB0eXBlIERvbWFpbkFwaSB9IGZyb20gJy4uL2NvcmUvZG9tYWluLWFwaSc7XG5pbXBvcnQgeyBjcmVhdGVGaXh0dXJlSW52ZW50b3J5QXBpLCB0eXBlIEludmVudG9yeUZpeHR1cmVTY2VuYXJpbyB9IGZyb20gJy4uL2NvcmUvaW52ZW50b3J5LWZpeHR1cmVzJztcbmltcG9ydCB7IGNyZWF0ZVByb2R1Y3Rpb25JbnZlbnRvcnlBcGksIElOVkVOVE9SWV9BUElfS0VZLCB0eXBlIEludmVudG9yeVJlY2VpdmFibGVzQXBpIH0gZnJvbSAnLi4vY29yZS9pbnZlbnRvcnktYXBpJztcbmltcG9ydCB0eXBlIHsgU2Vzc2lvblJ1bnRpbWUgfSBmcm9tICcuLi9jb3JlL3Nlc3Npb24tcnVudGltZSc7XG5cbmNvbnN0IGFwaSA9IGluamVjdDxEb21haW5BcGk+KERPTUFJTl9BUElfS0VZKTtcbmNvbnN0IHNlc3Npb25SdW50aW1lID0gaW5qZWN0PFNlc3Npb25SdW50aW1lPignc2Vzc2lvbi1ydW50aW1lJyk7XG5jb25zdCBmaXh0dXJlQWN0b3IgPSBpbnZlbnRvcnlGaXh0dXJlQWN0b3IoKTtcbmNvbnN0IGludmVudG9yeUFwaSA9IGltcG9ydC5tZXRhLmVudi5NT0RFID09PSAncHJvZHVjdGlvbidcbiAgPyBjcmVhdGVQcm9kdWN0aW9uSW52ZW50b3J5QXBpKHJlcXVpcmVTZXNzaW9uUnVudGltZShzZXNzaW9uUnVudGltZSkpXG4gIDogY3JlYXRlRml4dHVyZUludmVudG9yeUFwaSh7IHNjZW5hcmlvOiBpbnZlbnRvcnlGaXh0dXJlU2NlbmFyaW8oKSwgLi4uKGZpeHR1cmVBY3RvciA9PT0gdW5kZWZpbmVkID8ge30gOiB7IGFjdG9yOiBmaXh0dXJlQWN0b3IgfSkgfSk7XG5wcm92aWRlPEludmVudG9yeVJlY2VpdmFibGVzQXBpPihJTlZFTlRPUllfQVBJX0tFWSwgaW52ZW50b3J5QXBpKTtcbmZ1bmN0aW9uIGNhbk5hdmlnYXRlKGNhcGFiaWxpdHk6IHN0cmluZyk6IGJvb2xlYW4ge1xuICByZXR1cm4gYXBpPy5jYXBhYmlsaXRpZXMgPT09IHVuZGVmaW5lZCB8fCBhcGkuY2FwYWJpbGl0aWVzLmluY2x1ZGVzKGNhcGFiaWxpdHkpO1xufVxuXG5mdW5jdGlvbiBjYW5OYXZpZ2F0ZVYyKGNhcGFiaWxpdHk6IHN0cmluZyk6IGJvb2xlYW4ge1xuICByZXR1cm4gaW52ZW50b3J5QXBpPy5jYXBhYmlsaXRpZXMgPT09IHVuZGVmaW5lZCB8fCBpbnZlbnRvcnlBcGkuY2FwYWJpbGl0aWVzLmluY2x1ZGVzKGNhcGFiaWxpdHkpO1xufVxuXG5mdW5jdGlvbiByZXF1aXJlU2Vzc2lvblJ1bnRpbWUocnVudGltZTogU2Vzc2lvblJ1bnRpbWUgfCB1bmRlZmluZWQpOiBTZXNzaW9uUnVudGltZSB7XG4gIGlmIChydW50aW1lID09PSB1bmRlZmluZWQpIHRocm93IG5ldyBFcnJvcignU2Vzc2lvbiBydW50aW1lIHByb3ZpZGVyIGlzIG1pc3NpbmcuJyk7XG4gIHJldHVybiBydW50aW1lO1xufVxuXG5mdW5jdGlvbiBpbnZlbnRvcnlGaXh0dXJlU2NlbmFyaW8oKTogSW52ZW50b3J5Rml4dHVyZVNjZW5hcmlvIHtcbiAgY29uc3QgdmFsdWUgPSBuZXcgZ2xvYmFsVGhpcy5VUkxTZWFyY2hQYXJhbXMoZ2xvYmFsVGhpcy5sb2NhdGlvbi5zZWFyY2gpLmdldCgnZml4dHVyZScpO1xuICByZXR1cm4gWydyZWFkeScsICdlbXB0eScsICdlbXB0eS1ncm91cCcsICdmb3JiaWRkZW4nLCAnb2ZmbGluZScsICdlcnJvcicsICdjb25mbGljdCcsICdwcmVjb25kaXRpb24nLCAnbWlzc2luZy1ldGFnJ10uaW5jbHVkZXModmFsdWUgPz8gJycpXG4gICAgPyB2YWx1ZSBhcyBJbnZlbnRvcnlGaXh0dXJlU2NlbmFyaW9cbiAgICA6ICdyZWFkeSc7XG59XG5cbmZ1bmN0aW9uIGludmVudG9yeUZpeHR1cmVBY3RvcigpOiAnc3VibWl0dGVyJyB8IHVuZGVmaW5lZCB7XG4gIHJldHVybiBuZXcgZ2xvYmFsVGhpcy5VUkxTZWFyY2hQYXJhbXMoZ2xvYmFsVGhpcy5sb2NhdGlvbi5zZWFyY2gpLmdldCgnYWN0b3InKSA9PT0gJ3N1Ym1pdHRlcidcbiAgICA/ICdzdWJtaXR0ZXInXG4gICAgOiB1bmRlZmluZWQ7XG59XG48L3NjcmlwdD5cblxuPHRlbXBsYXRlPlxuICA8YVxuICAgIGNsYXNzPVwic2tpcC1saW5rXCJcbiAgICBocmVmPVwiI21haW4tY29udGVudFwiXG4gID7ot7PliLDkuLvopoHlhoXlrrk8L2E+XG4gIDxkaXYgY2xhc3M9XCJhcHAtc2hlbGxcIj5cbiAgICA8YXNpZGUgY2xhc3M9XCJzaWRlYmFyXCI+XG4gICAgICA8ZGl2IGNsYXNzPVwiYnJhbmQtbG9ja3VwXCI+XG4gICAgICAgIDxzcGFuXG4gICAgICAgICAgY2xhc3M9XCJicmFuZC1tYXJrXCJcbiAgICAgICAgICBhcmlhLWhpZGRlbj1cInRydWVcIlxuICAgICAgICA+QTwvc3Bhbj5cbiAgICAgICAgPGRpdj5cbiAgICAgICAgICA8c3Ryb25nPkF1dG9mbG93PC9zdHJvbmc+XG4gICAgICAgICAgPHNwYW4+5Ye65Y+j5Lia5Yqh5bel5L2c5Y+wPC9zcGFuPlxuICAgICAgICA8L2Rpdj5cbiAgICAgIDwvZGl2PlxuICAgICAgPG5hdiBhcmlhLWxhYmVsPVwi5Li75a+86IiqXCI+XG4gICAgICAgIDxwIGNsYXNzPVwibmF2LWxhYmVsXCI+XG4gICAgICAgICAg5bel5L2c5Yy6XG4gICAgICAgIDwvcD5cbiAgICAgICAgPGRpdiBjbGFzcz1cIm5hdi1saW5rc1wiPlxuICAgICAgICAgIDxSb3V0ZXJMaW5rIHRvPVwiL3dvcmtzcGFjZVwiPlxuICAgICAgICAgICAg5bel5L2c5Y+wXG4gICAgICAgICAgPC9Sb3V0ZXJMaW5rPlxuICAgICAgICAgIDxSb3V0ZXJMaW5rXG4gICAgICAgICAgICB2LWlmPVwiY2FuTmF2aWdhdGUoJ2N1c3RvbWVyLnJlYWQnKVwiXG4gICAgICAgICAgICB0bz1cIi9jdXN0b21lcnNcIlxuICAgICAgICAgID5cbiAgICAgICAgICAgIOWuouaIt1xuICAgICAgICAgIDwvUm91dGVyTGluaz5cbiAgICAgICAgICA8Um91dGVyTGlua1xuICAgICAgICAgICAgdi1pZj1cImNhbk5hdmlnYXRlKCdwcm9kdWN0LnJlYWQnKVwiXG4gICAgICAgICAgICB0bz1cIi9jYXRhbG9nXCJcbiAgICAgICAgICA+XG4gICAgICAgICAgICDllYblk4Hnm67lvZVcbiAgICAgICAgICA8L1JvdXRlckxpbms+XG4gICAgICAgICAgPFJvdXRlckxpbmtcbiAgICAgICAgICAgIHYtaWY9XCJjYW5OYXZpZ2F0ZSgnb3JkZXIucmVhZCcpXCJcbiAgICAgICAgICAgIHRvPVwiL29yZGVyc1wiXG4gICAgICAgICAgPlxuICAgICAgICAgICAg6K6i5Y2VXG4gICAgICAgICAgPC9Sb3V0ZXJMaW5rPlxuICAgICAgICAgIDxSb3V0ZXJMaW5rXG4gICAgICAgICAgICB2LWlmPVwiY2FuTmF2aWdhdGVWMignaW52ZW50b3J5LnJlYWQnKVwiXG4gICAgICAgICAgICB0bz1cIi9pbnZlbnRvcnk/dGFiPWJhbGFuY2VzXCJcbiAgICAgICAgICA+XG4gICAgICAgICAgICDlupPlrZhcbiAgICAgICAgICA8L1JvdXRlckxpbms+XG4gICAgICAgICAgPFJvdXRlckxpbmtcbiAgICAgICAgICAgIHYtaWY9XCJjYW5OYXZpZ2F0ZVYyKCdwYXltZW50LnJlYWQnKVwiXG4gICAgICAgICAgICB0bz1cIi9wYXltZW50c1wiXG4gICAgICAgICAgPlxuICAgICAgICAgICAg5pS25qy+XG4gICAgICAgICAgPC9Sb3V0ZXJMaW5rPlxuICAgICAgICAgIDxSb3V0ZXJMaW5rIHRvPVwiL2VtcHR5XCI+XG4gICAgICAgICAgICDlvoXlip7kuK3lv4NcbiAgICAgICAgICA8L1JvdXRlckxpbms+XG4gICAgICAgICAgPFJvdXRlckxpbmsgdG89XCIvbG9hZGluZ1wiPlxuICAgICAgICAgICAg5ZCM5q2l54q25oCBXG4gICAgICAgICAgPC9Sb3V0ZXJMaW5rPlxuICAgICAgICA8L2Rpdj5cbiAgICAgIDwvbmF2PlxuICAgICAgPGRpdiBjbGFzcz1cInNpZGViYXItZm9vdG5vdGVcIj5cbiAgICAgICAgPHNwYW5cbiAgICAgICAgICBjbGFzcz1cInN0YXR1cy1kb3Qgc3RhdHVzLWRvdC0tcGVuZGluZ1wiXG4gICAgICAgICAgYXJpYS1oaWRkZW49XCJ0cnVlXCJcbiAgICAgICAgLz5cbiAgICAgICAgPHNwYW4+5aWR57qm5o6l5YWl5YeG5aSH5LitPC9zcGFuPlxuICAgICAgPC9kaXY+XG4gICAgPC9hc2lkZT5cblxuICAgIDxkaXYgY2xhc3M9XCJzaGVsbC1jb250ZW50XCI+XG4gICAgICA8aGVhZGVyIGNsYXNzPVwidG9wYmFyXCI+XG4gICAgICAgIDxkaXY+XG4gICAgICAgICAgPHAgY2xhc3M9XCJleWVicm93XCI+XG4gICAgICAgICAgICBBdXRvZmxvdyBDUk0gwrcgU3RhZ2UgMlxuICAgICAgICAgIDwvcD5cbiAgICAgICAgICA8cCBjbGFzcz1cInRvcGJhci10aXRsZVwiPlxuICAgICAgICAgICAg5oqK5q+P5LiA5qyh6Lef6L+b77yM55WZ5Zyo5ZCM5LiA5p2h5Lia5Yqh57q/5LiKXG4gICAgICAgICAgPC9wPlxuICAgICAgICA8L2Rpdj5cbiAgICAgICAgPGRpdlxuICAgICAgICAgIGNsYXNzPVwiaWRlbnRpdHktY2hpcFwiXG4gICAgICAgICAgYXJpYS1sYWJlbD1cIuW9k+WJjei6q+S7vVwiXG4gICAgICAgID5cbiAgICAgICAgICA8c3BhbiBjbGFzcz1cImlkZW50aXR5LWNoaXBfX2F2YXRhclwiPuivlTwvc3Bhbj5cbiAgICAgICAgICA8c3Bhbj7mvJTnpLrlt6XkvZzljLo8L3NwYW4+XG4gICAgICAgIDwvZGl2PlxuICAgICAgPC9oZWFkZXI+XG4gICAgICA8bWFpblxuICAgICAgICBpZD1cIm1haW4tY29udGVudFwiXG4gICAgICAgIHRhYmluZGV4PVwiLTFcIlxuICAgICAgPlxuICAgICAgICA8Um91dGVyVmlldyAvPlxuICAgICAgPC9tYWluPlxuICAgIDwvZGl2PlxuICA8L2Rpdj5cbjwvdGVtcGxhdGU+XG4iXSwiZmlsZSI6Ii9ob21lL2RvbmdsaTkxMS9tdWx0aWNhX3dvcmtzcGFjZXMvam95aG8tMWEzOTAxN2JmMDZmL2pveWhvLTM1LTQ5YmI4ZjIxOTAxYi93b3JrdHJlZS9hcHBzL3dlYi9zcmMvdWkvQXBwU2hlbGwudnVlIn0=