<script setup lang="ts">
import { inject, onUnmounted, provide, shallowRef } from 'vue';
import { RouterLink, RouterView } from 'vue-router';

import { DOMAIN_API_KEY, type DomainApi } from '../core/domain-api';
import { createFixtureInventoryApi, type InventoryFixtureScenario } from '../core/inventory-fixtures';
import { createProductionInventoryApi, INVENTORY_API_KEY, type InventoryReceivablesApi } from '../core/inventory-api';
import type { SessionRuntime } from '../core/session-runtime';
import { resolveFixtureCapabilities } from './fixture-capabilities';

const api = inject<DomainApi>(DOMAIN_API_KEY);
const sessionRuntime = inject<SessionRuntime>('session-runtime');
const sessionSnapshot = shallowRef(sessionRuntime?.snapshot);
const unsubscribeSession = sessionRuntime?.subscribe((snapshot) => {
  sessionSnapshot.value = snapshot;
});
onUnmounted(() => unsubscribeSession?.());
const fixtureActor = inventoryFixtureActor();
const fixtureCapabilities = import.meta.env.MODE === 'production' ? undefined : resolveFixtureCapabilities(globalThis.location.search);
const includeStage9Navigation = import.meta.env.DEV
  && (import.meta.env.VITE_STAGE9_MODE === 'fixture' || import.meta.env.VITE_STAGE9_MODE === 'api');
const includeStage9DocumentsNavigation = import.meta.env.DEV && import.meta.env.VITE_STAGE9_MODE === 'api';
const inventoryApi = import.meta.env.MODE === 'production'
  ? createProductionInventoryApi(requireSessionRuntime(sessionRuntime))
  : createFixtureInventoryApi({
    scenario: inventoryFixtureScenario(),
    ...(fixtureActor === undefined ? {} : { actor: fixtureActor }),
    ...(fixtureCapabilities === undefined ? {} : { capabilities: fixtureCapabilities }),
  });
provide<InventoryReceivablesApi>(INVENTORY_API_KEY, inventoryApi);
function canNavigate(capability: string): boolean {
  if (sessionRuntime !== undefined) {
    return sessionSnapshot.value?.status === 'authenticated'
      && sessionSnapshot.value.identity?.capabilities.includes(capability) === true;
  }
  return api?.capabilities === undefined || api.capabilities.includes(capability);
}

function canNavigateV2(capability: string): boolean {
  if (sessionRuntime !== undefined) {
    return sessionSnapshot.value?.status === 'authenticated'
      && sessionSnapshot.value.identity?.capabilities.includes(capability) === true;
  }
  return inventoryApi?.capabilities === undefined || inventoryApi.capabilities.includes(capability);
}

function requireSessionRuntime(runtime: SessionRuntime | undefined): SessionRuntime {
  if (runtime === undefined) throw new Error('Session runtime provider is missing.');
  return runtime;
}

function inventoryFixtureScenario(): InventoryFixtureScenario {
  const value = new globalThis.URLSearchParams(globalThis.location.search).get('fixture');
  return ['ready', 'empty', 'empty-group', 'forbidden', 'offline', 'error', 'conflict', 'precondition', 'missing-etag'].includes(value ?? '')
    ? value as InventoryFixtureScenario
    : 'ready';
}

function inventoryFixtureActor(): 'submitter' | undefined {
  return new globalThis.URLSearchParams(globalThis.location.search).get('actor') === 'submitter'
    ? 'submitter'
    : undefined;
}
</script>

<template>
  <a
    class="skip-link"
    href="#main-content"
  >跳到主要内容</a>
  <div class="app-shell">
    <aside class="sidebar">
      <div class="brand-lockup">
        <span
          class="brand-mark"
          aria-hidden="true"
        >A</span>
        <div>
          <strong>Autoflow</strong>
          <span>出口业务工作台</span>
        </div>
      </div>
      <nav aria-label="主导航">
        <p class="nav-label">
          工作区
        </p>
        <div class="nav-links">
          <RouterLink to="/workspace">
            工作台
          </RouterLink>
          <RouterLink
            v-if="canNavigate('customer.read')"
            to="/customers"
          >
            客户
          </RouterLink>
          <RouterLink
            v-if="canNavigate('product.read')"
            to="/catalog"
          >
            商品目录
          </RouterLink>
          <RouterLink
            v-if="canNavigate('order.read')"
            to="/orders"
          >
            订单
          </RouterLink>
          <RouterLink
            v-if="canNavigateV2('inventory.read')"
            to="/inventory?tab=balances"
          >
            库存
          </RouterLink>
          <RouterLink
            v-if="canNavigateV2('payment.read')"
            to="/payments"
          >
            收款
          </RouterLink>
          <RouterLink
            v-if="canNavigate('audit.read')"
            to="/admin/audit"
          >
            审计
          </RouterLink>
          <template v-if="includeStage9Navigation">
            <RouterLink
              v-if="includeStage9DocumentsNavigation && canNavigateV2('document.read')"
              to="/documents"
            >
              文档
            </RouterLink>
            <RouterLink
              v-if="canNavigateV2('delivery.read')"
              to="/deliveries"
            >
              交付
            </RouterLink>
            <RouterLink
              v-if="canNavigateV2('task.read')"
              to="/tasks"
            >
              任务
            </RouterLink>
            <RouterLink
              v-if="canNavigateV2('organization.tree.read')"
              to="/admin/organization"
            >
              组织结构
            </RouterLink>
            <RouterLink
              v-if="canNavigateV2('user.list')"
              to="/admin/users"
            >
              用户管理
            </RouterLink>
          </template>
          <RouterLink to="/empty">
            待办中心
          </RouterLink>
          <RouterLink to="/loading">
            同步状态
          </RouterLink>
        </div>
      </nav>
      <div class="sidebar-footnote">
        <span
          class="status-dot status-dot--pending"
          aria-hidden="true"
        />
        <span>契约接入准备中</span>
      </div>
    </aside>

    <div class="shell-content">
      <header class="topbar">
        <div>
          <p class="eyebrow">
            Autoflow CRM · Stage 2
          </p>
          <p class="topbar-title">
            把每一次跟进，留在同一条业务线上
          </p>
        </div>
        <div
          class="identity-chip"
          aria-label="当前身份"
        >
          <span class="identity-chip__avatar">试</span>
          <span>演示工作区</span>
        </div>
      </header>
      <main
        id="main-content"
        tabindex="-1"
      >
        <RouterView />
      </main>
    </div>
  </div>
</template>
