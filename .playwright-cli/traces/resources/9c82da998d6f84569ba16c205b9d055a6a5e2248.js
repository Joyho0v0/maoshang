import { createHotContext as __vite__createHotContext } from "/@vite/client";import.meta.hot = __vite__createHotContext("/src/pages/PaymentFormPage.vue");import { defineComponent as _defineComponent } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { computed, inject, ref } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
import { RouterLink, useRouter } from "/node_modules/.vite/deps/vue-router.js?v=4e42ef50";
import { INVENTORY_API_KEY, requireInventoryApi, resolveV2Mutation } from "/src/core/inventory-api.ts";
import { toDomainApiError } from "/src/core/domain-api.ts";
import FormErrorSummary from "/src/ui/FormErrorSummary.vue";
import ProblemSummary from "/src/ui/ProblemSummary.vue";
const _sfc_main = /* @__PURE__ */ _defineComponent({
  __name: "PaymentFormPage",
  setup(__props, { expose: __expose }) {
    __expose();
    const api = requireInventoryApi(inject(INVENTORY_API_KEY));
    const router = useRouter();
    const orderId = ref("00000000-0000-4000-8000-000000000401");
    const paymentType = ref("DEPOSIT");
    const amount = ref("1200.0000");
    const currency = ref("CNY");
    const method = ref("BANK_TRANSFER");
    const submitting = ref(false);
    const receiptId = ref("");
    const problem = ref();
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const amountPattern = /^(?=.*[1-9])(?:0|[1-9]\d{0,14})\.\d{4}$/;
    const errors = computed(() => [
      ...uuidPattern.test(orderId.value.trim()) ? [] : [{ field: "payment-order", message: "\u8BF7\u586B\u5199\u6709\u6548\u7684\u8BA2\u5355 UUID\u3002" }],
      ...amountPattern.test(amount.value) ? [] : [{ field: "payment-amount", message: "\u91D1\u989D\u5FC5\u987B\u662F\u6B63\u7684 numeric(19,4) \u56DB\u4F4D\u5C0F\u6570\u5B57\u7B26\u4E32\u3002" }],
      .../^[A-Z]{3}$/.test(currency.value.trim()) ? [] : [{ field: "payment-currency", message: "\u5E01\u79CD\u5FC5\u987B\u662F\u4E09\u4E2A\u5927\u5199\u5B57\u6BCD\u3002" }]
    ]);
    async function submit() {
      if (errors.value.length > 0 || submitting.value) return;
      submitting.value = true;
      problem.value = void 0;
      try {
        const result = await api.createPayment({ orderId: orderId.value.trim(), paymentType: paymentType.value, amount: amount.value, currency: currency.value.trim(), method: method.value });
        const resolved = await resolveV2Mutation(result);
        if (api.capabilities?.includes("payment.read") !== false) await router.push(`/payments/${resolved.data.id}`);
        else receiptId.value = resolved.data.id;
      } catch (error) {
        problem.value = toDomainApiError(error).problem;
      } finally {
        submitting.value = false;
      }
    }
    const __returned__ = { api, router, orderId, paymentType, amount, currency, method, submitting, receiptId, problem, uuidPattern, amountPattern, errors, submit, get RouterLink() {
      return RouterLink;
    }, FormErrorSummary, ProblemSummary };
    Object.defineProperty(__returned__, "__isScriptSetup", { enumerable: false, value: true });
    return __returned__;
  }
});
import { createTextVNode as _createTextVNode, withCtx as _withCtx, createVNode as _createVNode, createElementVNode as _createElementVNode, toDisplayString as _toDisplayString, openBlock as _openBlock, createElementBlock as _createElementBlock, createCommentVNode as _createCommentVNode, createBlock as _createBlock, vModelText as _vModelText, withDirectives as _withDirectives, vModelSelect as _vModelSelect, withModifiers as _withModifiers } from "/node_modules/.vite/deps/vue.js?v=4e42ef50";
const _hoisted_1 = { class: "page form-page" };
const _hoisted_2 = {
  key: 0,
  class: "success-notice",
  role: "status",
  "aria-live": "polite"
};
const _hoisted_3 = { class: "form-actions" };
const _hoisted_4 = ["disabled"];
function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
  return _openBlock(), _createElementBlock("div", _hoisted_1, [
    _createVNode($setup["RouterLink"], {
      class: "back-link",
      to: "/payments"
    }, {
      default: _withCtx(() => [..._cache[5] || (_cache[5] = [
        _createTextVNode(
          " \u2190 \u8FD4\u56DE\u6536\u6B3E ",
          -1
          /* CACHED */
        )
      ])]),
      _: 1
      /* STABLE */
    }),
    _cache[16] || (_cache[16] = _createElementVNode(
      "p",
      { class: "eyebrow" },
      " \u5E94\u6536\u4E0E\u6536\u6B3E ",
      -1
      /* CACHED */
    )),
    _cache[17] || (_cache[17] = _createElementVNode(
      "h1",
      null,
      "\u65B0\u5EFA\u6536\u6B3E",
      -1
      /* CACHED */
    )),
    _cache[18] || (_cache[18] = _createElementVNode(
      "p",
      { class: "form-intro" },
      " \u91D1\u989D\u4EE5 canonical numeric(19,4) \u5B57\u7B26\u4E32\u63D0\u4EA4\uFF0C\u4E0D\u5728\u6D4F\u89C8\u5668\u4E2D\u7ECF\u8FC7 number \u8FD0\u7B97\u3002 ",
      -1
      /* CACHED */
    )),
    $setup.receiptId ? (_openBlock(), _createElementBlock("p", _hoisted_2, [
      _cache[6] || (_cache[6] = _createTextVNode(
        " \u6536\u6B3E\u5DF2\u521B\u5EFA\u3002\u8D44\u6E90 ID\uFF1A",
        -1
        /* CACHED */
      )),
      _createElementVNode(
        "code",
        null,
        _toDisplayString($setup.receiptId),
        1
        /* TEXT */
      ),
      _cache[7] || (_cache[7] = _createTextVNode(
        "\u3002\u5F53\u524D\u8EAB\u4EFD\u6CA1\u6709\u6536\u6B3E\u8BFB\u53D6\u6743\u9650\uFF0C\u8BF7\u4FDD\u7559\u8BE5\u56DE\u6267\u5E76\u8BA9\u5177\u5907\u8BFB\u53D6\u6743\u9650\u7684\u6210\u5458\u67E5\u770B\u8BE6\u60C5\u3002 ",
        -1
        /* CACHED */
      ))
    ])) : _createCommentVNode("v-if", true),
    $setup.problem ? (_openBlock(), _createBlock($setup["ProblemSummary"], {
      key: 1,
      problem: $setup.problem
    }, null, 8, ["problem"])) : _createCommentVNode("v-if", true),
    _createVNode($setup["FormErrorSummary"], { errors: $setup.errors }, null, 8, ["errors"]),
    _createElementVNode(
      "form",
      {
        class: "domain-form",
        onSubmit: _withModifiers($setup.submit, ["prevent"])
      },
      [
        _cache[11] || (_cache[11] = _createElementVNode(
          "label",
          { for: "payment-order" },
          "\u8BA2\u5355 UUID",
          -1
          /* CACHED */
        )),
        _withDirectives(_createElementVNode(
          "input",
          {
            id: "payment-order",
            "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => $setup.orderId = $event),
            name: "orderId",
            autocomplete: "off"
          },
          null,
          512
          /* NEED_PATCH */
        ), [
          [_vModelText, $setup.orderId]
        ]),
        _cache[12] || (_cache[12] = _createElementVNode(
          "label",
          { for: "payment-type" },
          "\u6536\u6B3E\u7C7B\u578B",
          -1
          /* CACHED */
        )),
        _withDirectives(_createElementVNode(
          "select",
          {
            id: "payment-type",
            "onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => $setup.paymentType = $event)
          },
          [..._cache[8] || (_cache[8] = [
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
          ])],
          512
          /* NEED_PATCH */
        ), [
          [_vModelSelect, $setup.paymentType]
        ]),
        _cache[13] || (_cache[13] = _createElementVNode(
          "label",
          { for: "payment-amount" },
          "\u91D1\u989D",
          -1
          /* CACHED */
        )),
        _withDirectives(_createElementVNode(
          "input",
          {
            id: "payment-amount",
            "onUpdate:modelValue": _cache[2] || (_cache[2] = ($event) => $setup.amount = $event),
            name: "amount",
            autocomplete: "off",
            inputmode: "decimal"
          },
          null,
          512
          /* NEED_PATCH */
        ), [
          [_vModelText, $setup.amount]
        ]),
        _cache[14] || (_cache[14] = _createElementVNode(
          "label",
          { for: "payment-currency" },
          "\u5E01\u79CD",
          -1
          /* CACHED */
        )),
        _withDirectives(_createElementVNode(
          "input",
          {
            id: "payment-currency",
            "onUpdate:modelValue": _cache[3] || (_cache[3] = ($event) => $setup.currency = $event),
            name: "currency",
            autocomplete: "off"
          },
          null,
          512
          /* NEED_PATCH */
        ), [
          [_vModelText, $setup.currency]
        ]),
        _cache[15] || (_cache[15] = _createElementVNode(
          "label",
          { for: "payment-method" },
          "\u65B9\u5F0F",
          -1
          /* CACHED */
        )),
        _withDirectives(_createElementVNode(
          "select",
          {
            id: "payment-method",
            "onUpdate:modelValue": _cache[4] || (_cache[4] = ($event) => $setup.method = $event)
          },
          [..._cache[9] || (_cache[9] = [
            _createElementVNode(
              "option",
              { value: "BANK_TRANSFER" },
              " \u94F6\u884C\u8F6C\u8D26 ",
              -1
              /* CACHED */
            ),
            _createElementVNode(
              "option",
              { value: "CASH" },
              " \u73B0\u91D1 ",
              -1
              /* CACHED */
            ),
            _createElementVNode(
              "option",
              { value: "CARD" },
              " \u94F6\u884C\u5361 ",
              -1
              /* CACHED */
            ),
            _createElementVNode(
              "option",
              { value: "OTHER" },
              " \u5176\u4ED6 ",
              -1
              /* CACHED */
            )
          ])],
          512
          /* NEED_PATCH */
        ), [
          [_vModelSelect, $setup.method]
        ]),
        _createElementVNode("div", _hoisted_3, [
          _createElementVNode("button", {
            class: "button",
            type: "submit",
            disabled: $setup.submitting
          }, _toDisplayString($setup.submitting ? "\u63D0\u4EA4\u4E2D\u2026" : "\u4FDD\u5B58\u6536\u6B3E"), 9, _hoisted_4),
          _createVNode($setup["RouterLink"], {
            class: "button button--quiet",
            to: "/payments"
          }, {
            default: _withCtx(() => [..._cache[10] || (_cache[10] = [
              _createTextVNode(
                " \u53D6\u6D88 ",
                -1
                /* CACHED */
              )
            ])]),
            _: 1
            /* STABLE */
          })
        ])
      ],
      32
      /* NEED_HYDRATION */
    )
  ]);
}
_sfc_main.__hmrId = "448058af";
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
export default /* @__PURE__ */ _export_sfc(_sfc_main, [["render", _sfc_render], ["__file", "/home/dongli911/multica_workspaces/joyho-1a39017bf06f/joyho-35-d68c98f7a405/worktree/apps/web/src/pages/PaymentFormPage.vue"]]);

//# sourceMappingURL=data:application/json;base64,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dXJjZXMiOlsiUGF5bWVudEZvcm1QYWdlLnZ1ZSJdLCJzb3VyY2VzQ29udGVudCI6WyI8c2NyaXB0IHNldHVwIGxhbmc9XCJ0c1wiPlxuaW1wb3J0IHsgY29tcHV0ZWQsIGluamVjdCwgcmVmIH0gZnJvbSAndnVlJztcbmltcG9ydCB7IFJvdXRlckxpbmssIHVzZVJvdXRlciB9IGZyb20gJ3Z1ZS1yb3V0ZXInO1xuXG5pbXBvcnQgeyBJTlZFTlRPUllfQVBJX0tFWSwgcmVxdWlyZUludmVudG9yeUFwaSwgcmVzb2x2ZVYyTXV0YXRpb24sIHR5cGUgUGF5bWVudENyZWF0ZVJlcXVlc3QgfSBmcm9tICcuLi9jb3JlL2ludmVudG9yeS1hcGknO1xuaW1wb3J0IHsgdG9Eb21haW5BcGlFcnJvciB9IGZyb20gJy4uL2NvcmUvZG9tYWluLWFwaSc7XG5pbXBvcnQgRm9ybUVycm9yU3VtbWFyeSBmcm9tICcuLi91aS9Gb3JtRXJyb3JTdW1tYXJ5LnZ1ZSc7XG5pbXBvcnQgUHJvYmxlbVN1bW1hcnkgZnJvbSAnLi4vdWkvUHJvYmxlbVN1bW1hcnkudnVlJztcblxuY29uc3QgYXBpID0gcmVxdWlyZUludmVudG9yeUFwaShpbmplY3QoSU5WRU5UT1JZX0FQSV9LRVkpKTtcbmNvbnN0IHJvdXRlciA9IHVzZVJvdXRlcigpO1xuY29uc3Qgb3JkZXJJZCA9IHJlZignMDAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwNDAxJyk7XG5jb25zdCBwYXltZW50VHlwZSA9IHJlZjxQYXltZW50Q3JlYXRlUmVxdWVzdFsncGF5bWVudFR5cGUnXT4oJ0RFUE9TSVQnKTtcbmNvbnN0IGFtb3VudCA9IHJlZignMTIwMC4wMDAwJyk7XG5jb25zdCBjdXJyZW5jeSA9IHJlZignQ05ZJyk7XG5jb25zdCBtZXRob2QgPSByZWY8UGF5bWVudENyZWF0ZVJlcXVlc3RbJ21ldGhvZCddPignQkFOS19UUkFOU0ZFUicpO1xuY29uc3Qgc3VibWl0dGluZyA9IHJlZihmYWxzZSk7XG5jb25zdCByZWNlaXB0SWQgPSByZWYoJycpO1xuY29uc3QgcHJvYmxlbSA9IHJlZjxSZXR1cm5UeXBlPHR5cGVvZiB0b0RvbWFpbkFwaUVycm9yPlsncHJvYmxlbSddPigpO1xuY29uc3QgdXVpZFBhdHRlcm4gPSAvXlswLTlhLWZdezh9LVswLTlhLWZdezR9LVsxLTVdWzAtOWEtZl17M30tWzg5YWJdWzAtOWEtZl17M30tWzAtOWEtZl17MTJ9JC9pO1xuY29uc3QgYW1vdW50UGF0dGVybiA9IC9eKD89LipbMS05XSkoPzowfFsxLTldXFxkezAsMTR9KVxcLlxcZHs0fSQvO1xuY29uc3QgZXJyb3JzID0gY29tcHV0ZWQoKCkgPT4gW1xuICAuLi4odXVpZFBhdHRlcm4udGVzdChvcmRlcklkLnZhbHVlLnRyaW0oKSkgPyBbXSA6IFt7IGZpZWxkOiAncGF5bWVudC1vcmRlcicsIG1lc3NhZ2U6ICfor7floavlhpnmnInmlYjnmoTorqLljZUgVVVJROOAgicgfV0pLFxuICAuLi4oYW1vdW50UGF0dGVybi50ZXN0KGFtb3VudC52YWx1ZSkgPyBbXSA6IFt7IGZpZWxkOiAncGF5bWVudC1hbW91bnQnLCBtZXNzYWdlOiAn6YeR6aKd5b+F6aG75piv5q2j55qEIG51bWVyaWMoMTksNCkg5Zub5L2N5bCP5pWw5a2X56ym5Liy44CCJyB9XSksXG4gIC4uLigvXltBLVpdezN9JC8udGVzdChjdXJyZW5jeS52YWx1ZS50cmltKCkpID8gW10gOiBbeyBmaWVsZDogJ3BheW1lbnQtY3VycmVuY3knLCBtZXNzYWdlOiAn5biB56eN5b+F6aG75piv5LiJ5Liq5aSn5YaZ5a2X5q+N44CCJyB9XSksXG5dKTtcbmFzeW5jIGZ1bmN0aW9uIHN1Ym1pdCgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgaWYgKGVycm9ycy52YWx1ZS5sZW5ndGggPiAwIHx8IHN1Ym1pdHRpbmcudmFsdWUpIHJldHVybjtcbiAgc3VibWl0dGluZy52YWx1ZSA9IHRydWU7IHByb2JsZW0udmFsdWUgPSB1bmRlZmluZWQ7XG4gIHRyeSB7XG4gICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgYXBpLmNyZWF0ZVBheW1lbnQoeyBvcmRlcklkOiBvcmRlcklkLnZhbHVlLnRyaW0oKSwgcGF5bWVudFR5cGU6IHBheW1lbnRUeXBlLnZhbHVlLCBhbW91bnQ6IGFtb3VudC52YWx1ZSwgY3VycmVuY3k6IGN1cnJlbmN5LnZhbHVlLnRyaW0oKSwgbWV0aG9kOiBtZXRob2QudmFsdWUgfSk7XG4gICAgY29uc3QgcmVzb2x2ZWQgPSBhd2FpdCByZXNvbHZlVjJNdXRhdGlvbihyZXN1bHQpO1xuICAgIGlmIChhcGkuY2FwYWJpbGl0aWVzPy5pbmNsdWRlcygncGF5bWVudC5yZWFkJykgIT09IGZhbHNlKSBhd2FpdCByb3V0ZXIucHVzaChgL3BheW1lbnRzLyR7cmVzb2x2ZWQuZGF0YS5pZH1gKTtcbiAgICBlbHNlIHJlY2VpcHRJZC52YWx1ZSA9IHJlc29sdmVkLmRhdGEuaWQ7XG4gIH0gY2F0Y2ggKGVycm9yKSB7IHByb2JsZW0udmFsdWUgPSB0b0RvbWFpbkFwaUVycm9yKGVycm9yKS5wcm9ibGVtOyB9IGZpbmFsbHkgeyBzdWJtaXR0aW5nLnZhbHVlID0gZmFsc2U7IH1cbn1cbjwvc2NyaXB0PlxuXG48dGVtcGxhdGU+XG4gIDxkaXYgY2xhc3M9XCJwYWdlIGZvcm0tcGFnZVwiPlxuICAgIDxSb3V0ZXJMaW5rXG4gICAgICBjbGFzcz1cImJhY2stbGlua1wiXG4gICAgICB0bz1cIi9wYXltZW50c1wiXG4gICAgPlxuICAgICAg4oaQIOi/lOWbnuaUtuasvlxuICAgIDwvUm91dGVyTGluaz48cCBjbGFzcz1cImV5ZWJyb3dcIj5cbiAgICAgIOW6lOaUtuS4juaUtuasvlxuICAgIDwvcD48aDE+5paw5bu65pS25qy+PC9oMT48cCBjbGFzcz1cImZvcm0taW50cm9cIj5cbiAgICAgIOmHkemineS7pSBjYW5vbmljYWwgbnVtZXJpYygxOSw0KSDlrZfnrKbkuLLmj5DkuqTvvIzkuI3lnKjmtY/op4jlmajkuK3nu4/ov4cgbnVtYmVyIOi/kOeul+OAglxuICAgIDwvcD48cFxuICAgICAgdi1pZj1cInJlY2VpcHRJZFwiXG4gICAgICBjbGFzcz1cInN1Y2Nlc3Mtbm90aWNlXCJcbiAgICAgIHJvbGU9XCJzdGF0dXNcIlxuICAgICAgYXJpYS1saXZlPVwicG9saXRlXCJcbiAgICA+XG4gICAgICDmlLbmrL7lt7LliJvlu7rjgILotYTmupAgSUTvvJo8Y29kZT57eyByZWNlaXB0SWQgfX08L2NvZGU+44CC5b2T5YmN6Lqr5Lu95rKh5pyJ5pS25qy+6K+75Y+W5p2D6ZmQ77yM6K+35L+d55WZ6K+l5Zue5omn5bm26K6p5YW35aSH6K+75Y+W5p2D6ZmQ55qE5oiQ5ZGY5p+l55yL6K+m5oOF44CCXG4gICAgPC9wPjxQcm9ibGVtU3VtbWFyeVxuICAgICAgdi1pZj1cInByb2JsZW1cIlxuICAgICAgOnByb2JsZW09XCJwcm9ibGVtXCJcbiAgICAvPjxGb3JtRXJyb3JTdW1tYXJ5IDplcnJvcnM9XCJlcnJvcnNcIiAvPjxmb3JtXG4gICAgICBjbGFzcz1cImRvbWFpbi1mb3JtXCJcbiAgICAgIEBzdWJtaXQucHJldmVudD1cInN1Ym1pdFwiXG4gICAgPlxuICAgICAgPGxhYmVsIGZvcj1cInBheW1lbnQtb3JkZXJcIj7orqLljZUgVVVJRDwvbGFiZWw+PGlucHV0XG4gICAgICAgIGlkPVwicGF5bWVudC1vcmRlclwiXG4gICAgICAgIHYtbW9kZWw9XCJvcmRlcklkXCJcbiAgICAgICAgbmFtZT1cIm9yZGVySWRcIlxuICAgICAgICBhdXRvY29tcGxldGU9XCJvZmZcIlxuICAgICAgPjxsYWJlbCBmb3I9XCJwYXltZW50LXR5cGVcIj7mlLbmrL7nsbvlnos8L2xhYmVsPjxzZWxlY3RcbiAgICAgICAgaWQ9XCJwYXltZW50LXR5cGVcIlxuICAgICAgICB2LW1vZGVsPVwicGF5bWVudFR5cGVcIlxuICAgICAgPlxuICAgICAgICA8b3B0aW9uIHZhbHVlPVwiREVQT1NJVFwiPlxuICAgICAgICAgIOWumumHkVxuICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwiQkFMQU5DRVwiPlxuICAgICAgICAgIOWwvuasvlxuICAgICAgICA8L29wdGlvbj48b3B0aW9uIHZhbHVlPVwiUkVGVU5EXCI+XG4gICAgICAgICAg6YCA5qy+XG4gICAgICAgIDwvb3B0aW9uPlxuICAgICAgPC9zZWxlY3Q+PGxhYmVsIGZvcj1cInBheW1lbnQtYW1vdW50XCI+6YeR6aKdPC9sYWJlbD48aW5wdXRcbiAgICAgICAgaWQ9XCJwYXltZW50LWFtb3VudFwiXG4gICAgICAgIHYtbW9kZWw9XCJhbW91bnRcIlxuICAgICAgICBuYW1lPVwiYW1vdW50XCJcbiAgICAgICAgYXV0b2NvbXBsZXRlPVwib2ZmXCJcbiAgICAgICAgaW5wdXRtb2RlPVwiZGVjaW1hbFwiXG4gICAgICA+PGxhYmVsIGZvcj1cInBheW1lbnQtY3VycmVuY3lcIj7luIHnp408L2xhYmVsPjxpbnB1dFxuICAgICAgICBpZD1cInBheW1lbnQtY3VycmVuY3lcIlxuICAgICAgICB2LW1vZGVsPVwiY3VycmVuY3lcIlxuICAgICAgICBuYW1lPVwiY3VycmVuY3lcIlxuICAgICAgICBhdXRvY29tcGxldGU9XCJvZmZcIlxuICAgICAgPjxsYWJlbCBmb3I9XCJwYXltZW50LW1ldGhvZFwiPuaWueW8jzwvbGFiZWw+PHNlbGVjdFxuICAgICAgICBpZD1cInBheW1lbnQtbWV0aG9kXCJcbiAgICAgICAgdi1tb2RlbD1cIm1ldGhvZFwiXG4gICAgICA+XG4gICAgICAgIDxvcHRpb24gdmFsdWU9XCJCQU5LX1RSQU5TRkVSXCI+XG4gICAgICAgICAg6ZO26KGM6L2s6LSmXG4gICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCJDQVNIXCI+XG4gICAgICAgICAg546w6YeRXG4gICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCJDQVJEXCI+XG4gICAgICAgICAg6ZO26KGM5Y2hXG4gICAgICAgIDwvb3B0aW9uPjxvcHRpb24gdmFsdWU9XCJPVEhFUlwiPlxuICAgICAgICAgIOWFtuS7llxuICAgICAgICA8L29wdGlvbj5cbiAgICAgIDwvc2VsZWN0PjxkaXYgY2xhc3M9XCJmb3JtLWFjdGlvbnNcIj5cbiAgICAgICAgPGJ1dHRvblxuICAgICAgICAgIGNsYXNzPVwiYnV0dG9uXCJcbiAgICAgICAgICB0eXBlPVwic3VibWl0XCJcbiAgICAgICAgICA6ZGlzYWJsZWQ9XCJzdWJtaXR0aW5nXCJcbiAgICAgICAgPlxuICAgICAgICAgIHt7IHN1Ym1pdHRpbmcgPyAn5o+Q5Lqk5Lit4oCmJyA6ICfkv53lrZjmlLbmrL4nIH19XG4gICAgICAgIDwvYnV0dG9uPjxSb3V0ZXJMaW5rXG4gICAgICAgICAgY2xhc3M9XCJidXR0b24gYnV0dG9uLS1xdWlldFwiXG4gICAgICAgICAgdG89XCIvcGF5bWVudHNcIlxuICAgICAgICA+XG4gICAgICAgICAg5Y+W5raIXG4gICAgICAgIDwvUm91dGVyTGluaz5cbiAgICAgIDwvZGl2PlxuICAgIDwvZm9ybT5cbiAgPC9kaXY+XG48L3RlbXBsYXRlPlxuIl0sImZpbGUiOiIvaG9tZS9kb25nbGk5MTEvbXVsdGljYV93b3Jrc3BhY2VzL2pveWhvLTFhMzkwMTdiZjA2Zi9qb3loby0zNS1kNjhjOThmN2E0MDUvd29ya3RyZWUvYXBwcy93ZWIvc3JjL3BhZ2VzL1BheW1lbnRGb3JtUGFnZS52dWUifQ==